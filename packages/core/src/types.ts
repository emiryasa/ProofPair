/**
 * Shared types: the contract between the frontend (Omm) and the
 * crypto/blockchain side (Emir, Batuhan). Change these together, on purpose.
 * All times are Unix seconds, like block.timestamp.
 */
import type { Address, Hex } from "viem";

/** A single fact a credential can prove, e.g. "gpa_gte_7". */
export type ClaimKey =
  | "degree_cs"
  | "gpa_gte_7"
  | "gpa_gte_8"
  | "grad_year_2025_2026"
  | "active_student";

/** What a recruiter might ask for, including things the policy should block. */
export type RequestedItem = ClaimKey | "full_transcript" | "exact_gpa" | "date_of_birth" | "home_address";

/** Issued by a university, kept only on the student's device. */
export interface Credential {
  issuer: Address;
  /** Random id used for revocation in CredentialRegistry. Not linked to the student's identity. */
  statusId: Hex;
  merkleRoot: Hex;
  /** Claim values with their per-claim random salts. Never leaves the device as a whole. */
  claims: Array<{ key: ClaimKey; value: boolean; salt: Hex }>;
  /** University's EIP-712 signature over (issuer, statusId, merkleRoot). */
  signature: Hex;
  issuedAt: number;
}

/** A job's locked policy, as read from JobPolicy.sol. */
export interface JobPolicyView {
  jobId: bigint;
  version: number;
  company: Address;
  title: string;
  allowedClaims: ClaimKey[];
  policyHash: Hex;
  lockedAt: number;
}

/** Signed by the recruiter, single use. */
export interface VerificationRequest {
  jobId: bigint;
  policyVersion: number;
  recruiter: Address;
  requested: RequestedItem[];
  nonce: Hex;
  expiresAt: number;
  signature: Hex;
}

export type RecruiterCheckResult =
  | { status: "verified"; companyName: string; policy: JobPolicyView }
  | { status: "unverified"; reason: "unknown_job" | "unknown_company" | "not_authorized" | "outdated_policy" | "expired" | "bad_signature" };

export type FirewallDecision =
  | { decision: "allowed"; claims: ClaimKey[] }
  | { decision: "blocked"; blocked: RequestedItem[]; reason: string }
  | { decision: "suggest_minimal"; blocked: RequestedItem[]; suggested: ClaimKey[] };

/** One entry in the student's local Privacy History. */
export interface DisclosureRecord {
  company: Address;
  jobId: bigint;
  claims: ClaimKey[];
  /** Asked for but missing from the proof, which the company can see too. */
  notProven?: ClaimKey[];
  at: number;
}

export interface PrivacyWarning {
  kind: "narrows_range" | "new_claim_same_company";
  message: string;
  previouslyShared: ClaimKey[];
}

/** What the student sends back: only the allowed claims, with Merkle proofs. */
export interface DisclosureProof {
  credentialIssuer: Address;
  statusId: Hex;
  merkleRoot: Hex;
  credentialSignature: Hex;
  disclosed: Array<{ key: ClaimKey; value: boolean; salt: Hex; proof: Hex[] }>;
  /** Echoes the request nonce so the proof cannot be replayed for another request. */
  requestNonce: Hex;
}

export type ProofCheckResult =
  | { valid: true; claims: ClaimKey[] }
  | { valid: false; reason: "revoked" | "bad_issuer" | "bad_merkle_proof" | "bad_signature" | "nonce_mismatch" };
