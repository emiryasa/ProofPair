// Owner: Batuhan. Onchain reads (eth_call). Nothing here needs a wallet.
import type { Address, Hex, PublicClient } from "viem";
import { credentialRegistryAbi, issuerRegistryAbi, jobPolicyAbi } from "./abi";
import { maskToClaims } from "./claims";
import { nowSeconds } from "./util";
import type { JobPolicyView } from "./types";

export type IssuerStatus =
  | { registered: false }
  | { registered: true; kind: "university" | "company"; name: string };

export interface Recruiter {
  address: Address;
  /** 0 means revoked. */
  expiresAt: number;
  active: boolean;
}

export type ChainReader = ReturnType<typeof createChainReader>;

export function createChainReader(
  client: Pick<PublicClient, "readContract">,
  contracts: Record<"issuerRegistry" | "jobPolicy" | "credentialRegistry", Address>,
) {
  const issuerRegistry = { address: contracts.issuerRegistry, abi: issuerRegistryAbi } as const;
  const jobPolicy = { address: contracts.jobPolicy, abi: jobPolicyAbi } as const;

  const issuerIdOf = (address: Address) =>
    client.readContract({ ...issuerRegistry, functionName: "issuerIdOf", args: [address] });
  const getIssuer = (id: bigint) => client.readContract({ ...issuerRegistry, functionName: "getIssuer", args: [id] });
  const getJob = (jobId: bigint) => client.readContract({ ...jobPolicy, functionName: "getJob", args: [jobId] });

  async function getIssuerStatus(address: Address): Promise<IssuerStatus> {
    const issuer = await getIssuer(await issuerIdOf(address));
    if (!issuer.active) return { registered: false };
    return { registered: true, kind: issuer.kind === 0 ? "university" : "company", name: issuer.name };
  }

  async function isRevoked(statusId: Hex, issuer: Address): Promise<boolean> {
    return client.readContract({
      address: contracts.credentialRegistry,
      abi: credentialRegistryAbi,
      functionName: "isRevoked",
      args: [statusId, issuer],
    });
  }

  /** Latest version by default. Null if the job or the version does not exist. */
  async function getPolicy(jobId: bigint, version?: number): Promise<JobPolicyView | null> {
    const job = await getJob(jobId);
    const v = version ?? job.latestVersion;
    if (v < 1 || v > job.latestVersion) return null;
    const [policy, company] = await Promise.all([
      client.readContract({ ...jobPolicy, functionName: "getPolicy", args: [jobId, v] }),
      getIssuer(job.companyId),
    ]);
    return {
      jobId,
      version: v,
      company: company.signer,
      title: job.title,
      allowedClaims: maskToClaims(policy.claimsMask),
      policyHash: policy.policyHash,
      lockedAt: Number(policy.lockedAt),
    };
  }

  /** Every version, oldest first. */
  async function getPolicyVersions(jobId: bigint): Promise<JobPolicyView[]> {
    const { latestVersion } = await getJob(jobId);
    const versions = await Promise.all(Array.from({ length: latestVersion }, (_, i) => getPolicy(jobId, i + 1)));
    return versions.filter((v) => v !== null);
  }

  async function isRecruiterAuthorized(jobId: bigint, recruiter: Address): Promise<boolean> {
    return client.readContract({ ...jobPolicy, functionName: "isRecruiterAuthorized", args: [jobId, recruiter] });
  }

  async function listRecruiters(jobId: bigint): Promise<Recruiter[]> {
    const [addresses, expiries] = await client.readContract({
      ...jobPolicy,
      functionName: "getRecruiters",
      args: [jobId],
    });
    const now = nowSeconds();
    return addresses.map((address, i) => {
      const expiresAt = Number(expiries[i]);
      return { address, expiresAt, active: expiresAt > now };
    });
  }

  // shortcut: reads every job on the contract, switch to an indexer past a few hundred jobs.
  async function jobsWhere(keep: (jobId: bigint) => Promise<boolean>): Promise<JobPolicyView[]> {
    const count = await client.readContract({ ...jobPolicy, functionName: "jobCount" });
    const ids = Array.from({ length: Number(count) }, (_, i) => BigInt(i + 1));
    const jobs = await Promise.all(ids.map(async (id) => ((await keep(id)) ? getPolicy(id) : null)));
    return jobs.filter((job) => job !== null);
  }

  async function listJobs(company: Address): Promise<JobPolicyView[]> {
    const companyId = await issuerIdOf(company);
    if (companyId === 0n) return [];
    return jobsWhere(async (id) => (await getJob(id)).companyId === companyId);
  }

  async function listAuthorizedJobs(recruiter: Address): Promise<JobPolicyView[]> {
    return jobsWhere((id) => isRecruiterAuthorized(id, recruiter));
  }

  return {
    getIssuerStatus,
    isRevoked,
    getPolicy,
    getPolicyVersions,
    isRecruiterAuthorized,
    listRecruiters,
    listJobs,
    listAuthorizedJobs,
  };
}
