import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";
import { describe, expect, it } from "vitest";
import { checkRecruiter, createVerificationRequest, type JobPolicyView, type VerificationRequest } from "../index";

const recruiter = privateKeyToAccount(generatePrivateKey());
const policy: JobPolicyView = {
  jobId: 1n,
  version: 1,
  company: "0x0000000000000000000000000000000000000001",
  title: "Frontend",
  allowedClaims: ["degree_cs"],
  policyHash: "0x00",
  lockedAt: 1,
};
type Chain = Parameters<typeof checkRecruiter>[1];
const chain: Chain = {
  getPolicy: async () => policy,
  getIssuerStatus: async () => ({ registered: true, kind: "company", name: "Nova" }),
  isRecruiterAuthorized: async (_, address) => address === recruiter.address,
};
const inOneHour = () => Math.floor(Date.now() / 1000) + 3600;
const create = (signer = recruiter, expiresAt = inOneHour()) =>
  createVerificationRequest({ jobId: 1n, policyVersion: 1, requested: ["degree_cs"], expiresAt }, signer);
const reason = async (request: VerificationRequest, c = chain) => {
  const result = await checkRecruiter(request, c);
  return result.status === "unverified" ? result.reason : result.status;
};

describe("verification request", () => {
  it("verifies an authorized recruiter", async () => {
    expect(await checkRecruiter(await create(), chain)).toEqual({ status: "verified", companyName: "Nova", policy });
  });

  it("uses a fresh nonce every time", async () => {
    expect((await create()).nonce).not.toBe((await create()).nonce);
  });

  it("detects any change to the signed fields", async () => {
    const request = await create();
    const changes: Partial<VerificationRequest>[] = [
      { jobId: 2n },
      { policyVersion: 2 },
      { requested: ["degree_cs", "home_address"] },
      { expiresAt: request.expiresAt + 1 },
      { nonce: `0x${"00".repeat(32)}` },
      { recruiter: policy.company },
      { signature: "0x12" },
      { expiresAt: "soon" as unknown as number },
    ];
    for (const change of changes) expect(await reason({ ...request, ...change })).toBe("bad_signature");
  });

  it("rejects a request signed under an older policy version", async () => {
    const versioned = { ...chain, getPolicy: async (_: bigint, version = 2) => ({ ...policy, version }) };
    expect(await reason(await create(), versioned)).toBe("outdated_policy");
  });

  it("explains why a recruiter is unverified", async () => {
    expect(await reason(await create(recruiter, 1))).toBe("expired");
    expect(await reason(await create(privateKeyToAccount(generatePrivateKey())))).toBe("not_authorized");
    expect(await reason(await create(), { ...chain, getPolicy: async () => null })).toBe("unknown_job");
    expect(await reason(await create(), { ...chain, getIssuerStatus: async () => ({ registered: false }) })).toBe(
      "unknown_company",
    );
  });
});
