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
  const records = history.filter((r) => isAddressEqual(r.company, company));
  const shared = new Set(records.flatMap((r) => r.claims));
  const notProven = new Set(records.flatMap((r) => r.notProven ?? []));
  const previouslyShared = [...shared];
  // GPA >= 8 implies GPA >= 7, and failing GPA >= 7 implies failing GPA >= 8.
  if (shared.has("gpa_gte_8")) shared.add("gpa_gte_7");
  if (notProven.has("gpa_gte_7")) notProven.add("gpa_gte_8");

  const added = newClaims.filter((claim) => !shared.has(claim) && !notProven.has(claim));
  if (records.every((r) => r.claims.length === 0) || added.length === 0) return null;

  const narrowsFromBelow = added.includes("gpa_gte_8") && shared.has("gpa_gte_7");
  const narrowsFromAbove = added.includes("gpa_gte_7") && notProven.has("gpa_gte_8");
  if (narrowsFromBelow || narrowsFromAbove) {
    const known = narrowsFromBelow ? "You already shared GPA ≥ 7.0 with" : "You already left GPA ≥ 8.0 unproven for";
    return {
      kind: "narrows_range",
      message: `${known} this company. Combining answers may reveal a narrower range of your GPA.`,
      previouslyShared,
    };
  }
  return {
    kind: "new_claim_same_company",
    message: "You already shared other facts with this company. This request adds to what it knows about you.",
    previouslyShared,
  };
}
