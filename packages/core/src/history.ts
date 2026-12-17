// Owner: Batuhan. Privacy History: stored only on the student's device.
import type { ClaimKey, DisclosureRecord, PrivacyWarning } from "./types";
import type { Address } from "viem";

export function checkCumulativeDisclosure(
  _history: DisclosureRecord[],
  _company: Address,
  _newClaims: ClaimKey[],
): PrivacyWarning | null {
  throw new Error("TODO: warn when new answers combined with old ones narrow a value, e.g. GPA");
}
