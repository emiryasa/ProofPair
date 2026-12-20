import type { ClaimKey, RequestedItem } from "@proofpair/core";

export const ITEM_LABELS: Record<RequestedItem, string> = {
  degree_cs: "Computer Science degree",
  gpa_gte_7: "GPA ≥ 7.0",
  gpa_gte_8: "GPA ≥ 8.0",
  grad_year_2025_2026: "Graduated 2025–2026",
  active_student: "Active student",
  full_transcript: "Full academic transcript",
  exact_gpa: "Exact GPA",
  date_of_birth: "Date of birth",
  home_address: "Home address",
};

export const REQUESTED_ITEMS = Object.keys(ITEM_LABELS) as RequestedItem[];

/** Requests come from outside, so they can hold items we do not know. */
export const itemLabel = (item: string) => ITEM_LABELS[item as RequestedItem] ?? item;

export const claimLabels = (claims: ClaimKey[]) => claims.map(itemLabel).join(", ");
