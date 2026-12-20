// Everything the pages need from the chain, the wallet and the relay.
import {
  CHAIN_ID,
  CONTRACTS,
  claimsToMask,
  createChainReader,
  createVerificationRequest,
  credentialRegistryAbi,
  deriveClaims,
  issueCredential,
  jobPolicyAbi,
  type ChainReader,
  type ClaimKey,
  type Credential,
  type DisclosureProof,
  type RequestedItem,
  type VerificationRequest,
} from "@proofpair/core";
import type { Address, Hex } from "viem";
import { getPublicClient, signTypedData, waitForTransactionReceipt, writeContract } from "wagmi/actions";
import { z } from "zod";
import { wagmiConfig } from "./wagmi";

// --- Chain ---

// Next only inlines NEXT_PUBLIC_ variables that are written out in full.
const addresses = {
  issuerRegistry: (process.env.NEXT_PUBLIC_ISSUER_REGISTRY as Address) || CONTRACTS.issuerRegistry,
  jobPolicy: (process.env.NEXT_PUBLIC_JOB_POLICY as Address) || CONTRACTS.jobPolicy,
  credentialRegistry: (process.env.NEXT_PUBLIC_CREDENTIAL_REGISTRY as Address) || CONTRACTS.credentialRegistry,
};

function contracts() {
  const { issuerRegistry, jobPolicy, credentialRegistry } = addresses;
  if (!issuerRegistry || !jobPolicy || !credentialRegistry) {
    throw new Error("Contract addresses are not configured. See apps/web/.env.example.");
  }
  return { issuerRegistry, jobPolicy, credentialRegistry };
}

let reader: ChainReader | undefined;
export function chain(): ChainReader {
  return (reader ??= createChainReader(getPublicClient(wagmiConfig), contracts()));
}

// --- Transactions: each resolves once the transaction is confirmed ---

/** Called with the hash as soon as the wallet has sent the transaction. */
export type OnSent = (hash: Hex) => void;

async function confirmed(hash: Hex, onSent: OnSent): Promise<void> {
  onSent(hash);
  // Throws if the transaction reverted.
  await waitForTransactionReceipt(wagmiConfig, { hash });
}

const jobPolicy = () => ({ chainId: CHAIN_ID, address: contracts().jobPolicy, abi: jobPolicyAbi }) as const;

export async function createJob(title: string, claims: ClaimKey[], onSent: OnSent) {
  const args = [title, claimsToMask(claims)] as const;
  await confirmed(await writeContract(wagmiConfig, { ...jobPolicy(), functionName: "createJob", args }), onSent);
}

export async function publishNewVersion(jobId: bigint, claims: ClaimKey[], onSent: OnSent) {
  const args = [jobId, claimsToMask(claims)] as const;
  await confirmed(await writeContract(wagmiConfig, { ...jobPolicy(), functionName: "publishNewVersion", args }), onSent);
}

export async function authorizeRecruiter(jobId: bigint, recruiter: Address, expiresAt: number, onSent: OnSent) {
  const args = [jobId, recruiter, BigInt(expiresAt)] as const;
  await confirmed(await writeContract(wagmiConfig, { ...jobPolicy(), functionName: "authorizeRecruiter", args }), onSent);
}

export async function revokeRecruiter(jobId: bigint, recruiter: Address, onSent: OnSent) {
  const args = [jobId, recruiter] as const;
  await confirmed(await writeContract(wagmiConfig, { ...jobPolicy(), functionName: "revokeRecruiter", args }), onSent);
}

export async function revokeCredential(statusId: Hex, onSent: OnSent) {
  const hash = await writeContract(wagmiConfig, {
    chainId: CHAIN_ID,
    address: contracts().credentialRegistry,
    abi: credentialRegistryAbi,
    functionName: "revoke",
    args: [statusId],
  });
  await confirmed(hash, onSent);
}

// --- Wallet signatures, no gas ---

export function issue(university: Address, facts: Parameters<typeof deriveClaims>[0]): Promise<Credential> {
  return issueCredential({
    claims: deriveClaims(facts),
    signer: { address: university, signTypedData: (data) => signTypedData(wagmiConfig, data) },
  });
}

export function signRequest(
  recruiter: Address,
  input: { jobId: bigint; policyVersion: number; requested: RequestedItem[]; expiresAt: number },
): Promise<VerificationRequest> {
  return createVerificationRequest(input, {
    address: recruiter,
    signTypedData: (data) => signTypedData(wagmiConfig, data),
  });
}

// --- Relay ---

/** JSON has no bigint. */
export type WireRequest = Omit<VerificationRequest, "jobId"> & { jobId: string };
export const toWire = (request: VerificationRequest): WireRequest => ({ ...request, jobId: request.jobId.toString() });
export const fromWire = (wire: WireRequest): VerificationRequest => ({ ...wire, jobId: BigInt(wire.jobId) });

export type Answer = DisclosureProof | { declined: true };

const hex = z.templateLiteral(["0x", z.string().regex(/^[0-9a-fA-F]*$/)]);
const credentialSchema: z.ZodType<Credential> = z.object({
  issuer: hex,
  statusId: hex,
  merkleRoot: hex,
  claims: z.array(
    z.object({
      key: z.enum(["degree_cs", "gpa_gte_7", "gpa_gte_8", "grad_year_2025_2026", "active_student"]),
      value: z.boolean(),
      salt: hex,
    }),
  ),
  signature: hex,
  issuedAt: z.number(),
});

/** For credentials from a file or the relay. Checks the shape only, see verifyCredential for the rest. */
export function parseCredential(data: unknown): Credential {
  const result = credentialSchema.safeParse(data);
  if (!result.success) throw new Error("This is not a ProofPair credential.");
  return result.data;
}

async function relay(url: string, init?: RequestInit) {
  const response = await fetch(url, init);
  const body = await response.json().catch(() => ({}));
  return { status: response.status, body };
}

async function relayPost(message: object): Promise<string> {
  const { status, body } = await relay("/api/relay", { method: "POST", body: JSON.stringify(message) });
  if (status !== 200) throw new Error(body.error ?? "The relay is not available.");
  return body.id;
}

async function relayGet(kind: string, id: string): Promise<unknown> {
  const { status, body } = await relay(`/api/relay?${new URLSearchParams({ kind, id })}`);
  if (status === 404) return null;
  if (status !== 200) throw new Error(body.error ?? "The relay is not available.");
  return body.payload;
}

export const shareCredential = (credential: Credential) => relayPost({ kind: "credential", payload: credential });
export const shareRequest = (request: VerificationRequest) => relayPost({ kind: "request", payload: toWire(request) });
export const sendAnswer = (requestId: string, answer: Answer) =>
  relayPost({ kind: "answer", id: requestId, payload: answer });

/** The link works once: a second call fails. */
export async function receiveCredential(id: string): Promise<Credential> {
  const payload = await relayGet("credential", id);
  if (payload === null) throw new Error("This link expired or was already used.");
  return parseCredential(payload);
}

export async function getRequest(id: string): Promise<VerificationRequest> {
  const payload = await relayGet("request", id);
  if (payload === null) throw new Error("This request expired or does not exist.");
  return fromWire(payload as WireRequest);
}

/** Null while the student has not answered. */
export const getAnswer = (requestId: string) => relayGet("answer", requestId) as Promise<Answer | null>;
