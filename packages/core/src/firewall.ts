// Owner: Batuhan. Privacy Firewall: compares a request with the locked job policy.
import type { FirewallDecision, JobPolicyView, VerificationRequest } from "./types";

export function evaluateRequest(_request: VerificationRequest, _policy: JobPolicyView): FirewallDecision {
  throw new Error("TODO: allow policy claims, block extra items, suggest a smaller proof where possible");
}
