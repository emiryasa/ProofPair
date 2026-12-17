// Owner: Batuhan (signing) + Emir (onchain checks). Single-use signed recruiter requests.
import type { RecruiterCheckResult, VerificationRequest } from "./types";

export function createVerificationRequest(_input: Omit<VerificationRequest, "nonce" | "signature">): Promise<VerificationRequest> {
  throw new Error("TODO: add a random nonce and sign with EIP-712");
}

export function checkRecruiter(_request: VerificationRequest): Promise<RecruiterCheckResult> {
  throw new Error("TODO: verify the signature, then read IssuerRegistry and JobPolicy with eth_call");
}
