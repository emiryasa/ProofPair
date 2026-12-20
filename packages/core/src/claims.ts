// Owner: Batuhan. Turns academic facts into yes/no claims, and claims into the onchain bitmask.
import type { ClaimKey } from "./types";

/** Array index = bit position. Must match the Solidity side, so only ever append. */
export const CLAIM_KEYS = [
  "degree_cs",
  "gpa_gte_7",
  "gpa_gte_8",
  "grad_year_2025_2026",
  "active_student",
] as const satisfies readonly ClaimKey[];

export function deriveClaims(input: {
  degree: string;
  gpa: number;
  gradYear: number;
  activeStudent: boolean;
}): Record<ClaimKey, boolean> {
  // Written this way round so NaN is rejected too.
  if (!(input.gpa >= 0 && input.gpa <= 10)) throw new Error("GPA must be between 0 and 10");
  return {
    degree_cs: input.degree === "Computer Science",
    gpa_gte_7: input.gpa >= 7,
    gpa_gte_8: input.gpa >= 8,
    grad_year_2025_2026: input.gradYear === 2025 || input.gradYear === 2026,
    active_student: input.activeStudent,
  };
}

export function claimsToMask(claims: ClaimKey[]): number {
  return claims.reduce((mask, key) => mask | (1 << CLAIM_KEYS.indexOf(key)), 0);
}

export function maskToClaims(mask: number): ClaimKey[] {
  return CLAIM_KEYS.filter((_, bit) => mask & (1 << bit));
}
