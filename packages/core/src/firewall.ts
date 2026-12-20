// Owner: Batuhan. Privacy Firewall: compares a request with the locked job policy.
import type { ClaimKey, FirewallDecision, JobPolicyView, RequestedItem, VerificationRequest } from "./types";

/** The yes/no fact from the job policy that can stand in for an exact value, if there is one. */
export function smallerProof(item: RequestedItem, policy: JobPolicyView): ClaimKey | undefined {
  if (item !== "full_transcript" && item !== "exact_gpa") return undefined;
  return (["gpa_gte_7", "gpa_gte_8"] as const).find((claim) => policy.allowedClaims.includes(claim));
}

export function evaluateRequest(request: VerificationRequest, policy: JobPolicyView): FirewallDecision {
  const isAllowed = (item: RequestedItem): item is ClaimKey => (policy.allowedClaims as RequestedItem[]).includes(item);
  const allowed = [...new Set(request.requested.filter(isAllowed))];
  const blocked = [...new Set(request.requested.filter((item) => !isAllowed(item)))];
  if (blocked.length === 0) return { decision: "allowed", claims: allowed };

  const replacements = blocked.flatMap((item) => smallerProof(item, policy) ?? []);
  const suggested = [...new Set([...allowed, ...replacements])];
  return suggested.length > 0
    ? { decision: "suggest_minimal", blocked, suggested }
    : { decision: "blocked", blocked, reason: "Nothing in this request is part of the job policy." };
}
