import { describe, expect, it } from "vitest";
import { claimsToMask, deriveClaims, maskToClaims } from "../index";

const student = { degree: "Computer Science", gpa: 7.6, gradYear: 2026, activeStudent: false };

describe("claims", () => {
  it("derives yes/no facts", () => {
    expect(deriveClaims(student)).toEqual({
      degree_cs: true,
      gpa_gte_7: true,
      gpa_gte_8: false,
      grad_year_2025_2026: true,
      active_student: false,
    });
  });

  it("includes the thresholds themselves", () => {
    expect(deriveClaims({ ...student, gpa: 7 }).gpa_gte_7).toBe(true);
    expect(deriveClaims({ ...student, gpa: 6.99 }).gpa_gte_7).toBe(false);
    expect(deriveClaims({ ...student, gpa: 8 }).gpa_gte_8).toBe(true);
  });

  it.each([NaN, -1, 76])("rejects GPA %s", (gpa) => {
    expect(() => deriveClaims({ ...student, gpa })).toThrow();
  });

  it("uses the agreed bit order", () => {
    expect(claimsToMask(["degree_cs"])).toBe(1);
    expect(claimsToMask(["gpa_gte_7"])).toBe(2);
    expect(claimsToMask(["gpa_gte_8"])).toBe(4);
    expect(claimsToMask(["grad_year_2025_2026"])).toBe(8);
    expect(claimsToMask(["active_student"])).toBe(16);
    expect(maskToClaims(0b01011)).toEqual(["degree_cs", "gpa_gte_7", "grad_year_2025_2026"]);
  });
});
