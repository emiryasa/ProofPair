// Owner: Batuhan. Credential issuing and selective disclosure (Merkle + EIP-712).
import type { Credential, DisclosureProof, ClaimKey, ProofCheckResult, VerificationRequest } from "./types";

export function issueCredential(_input: { claims: Record<ClaimKey, boolean> }): Promise<Credential> {
  throw new Error("TODO: build the Merkle tree with per-claim salts and sign the root (EIP-712)");
}

export function createDisclosureProof(_credential: Credential, _claims: ClaimKey[], _request: VerificationRequest): DisclosureProof {
  throw new Error("TODO: return only the requested leaves with their Merkle proofs");
}

export function verifyDisclosureProof(_proof: DisclosureProof, _request: VerificationRequest): Promise<ProofCheckResult> {
  throw new Error("TODO: check issuer (IssuerRegistry), revocation (CredentialRegistry), signature and proofs");
}
