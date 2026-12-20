// Owner: Batuhan. Privacy History: stored only on the student's device.
import type { ClaimKey, DisclosureRecord, PrivacyWarning } from "./types";
import { isAddressEqual, type Address } from "viem";

/**
 * Pass the claims the company asks for, not only the ones the student can prove: failing to prove
 * GPA >= 8 after proving GPA >= 7 also tells the company the range.
 */
export function checkCumulativeDisclosure(
  history: DisclosureRecord[],
  company: Address,
  newClaims: ClaimKey[],
): PrivacyWarning | null {
  const shared = new Set(history.filter((r) => isAddressEqual(r.company, company)).flatMap((r) => r.claims));
  const previouslyShared = [...shared];
  // GPA >= 8 already implies GPA >= 7.
  if (shared.has("gpa_gte_8")) shared.add("gpa_gte_7");

  const added = newClaims.filter((claim) => !shared.has(claim));
  if (previouslyShared.length === 0 || added.length === 0) return null;

  if (added.includes("gpa_gte_8") && shared.has("gpa_gte_7")) {
    return {
      kind: "narrows_range",
      message:
        "You already shared GPA ≥ 7.0 with this company. Combining answers may reveal a narrower range of your GPA.",
      previouslyShared,
    };
  }
  return {
    kind: "new_claim_same_company",
    message: "You already shared other facts with this company. This request adds to what it knows about you.",
    previouslyShared,
  };
}
