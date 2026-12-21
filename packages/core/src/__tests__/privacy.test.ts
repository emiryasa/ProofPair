import { describe, expect, it } from "vitest";
import {
  checkCumulativeDisclosure,
  evaluateRequest,
  type ClaimKey,
  type JobPolicyView,
  type RequestedItem,
  type VerificationRequest,
} from "../index";

const nova = "0x00000000000000000000000000000000000000aA";
const other = "0x00000000000000000000000000000000000000bB";

describe("privacy firewall", () => {
  const policy = { allowedClaims: ["degree_cs", "gpa_gte_7"] } as JobPolicyView;
  const evaluate = (requested: RequestedItem[], p = policy) =>
    evaluateRequest({ requested } as VerificationRequest, p);

  it("allows claims from the policy", () => {
    expect(evaluate(["degree_cs", "gpa_gte_7"])).toEqual({ decision: "allowed", claims: ["degree_cs", "gpa_gte_7"] });
  });

  it("replaces the transcript with a GPA threshold", () => {
    expect(evaluate(["full_transcript"])).toEqual({
      decision: "suggest_minimal",
      blocked: ["full_transcript"],
      suggested: ["gpa_gte_7"],
    });
  });

  it("has no replacement if the policy has no GPA claim", () => {
    const decision = evaluate(["full_transcript"], { ...policy, allowedClaims: ["degree_cs"] });
    expect(decision.decision).toBe("blocked");
  });

  it("drops a threshold outside the locked policy and keeps the rest", () => {
    expect(evaluate(["gpa_gte_8"]).decision).toBe("blocked");
    expect(evaluate(["degree_cs", "gpa_gte_8"])).toEqual({
      decision: "suggest_minimal",
      blocked: ["gpa_gte_8"],
      suggested: ["degree_cs"],
    });
  });

  it("blocks items it does not know", () => {
    expect(evaluate(["passport" as RequestedItem]).decision).toBe("blocked");
  });
});

describe("privacy history", () => {
  const shared = (claims: ClaimKey[]) => [{ company: nova, jobId: 1n, claims, at: 1 }] as const;
  const kind = (before: ClaimKey[], now: ClaimKey[], company: `0x${string}` = nova) =>
    checkCumulativeDisclosure([...shared(before)], company, now)?.kind;

  it("warns when a second threshold narrows the GPA", () => {
    expect(kind(["gpa_gte_7"], ["gpa_gte_8"])).toBe("narrows_range");
    expect(kind(["gpa_gte_7"], ["gpa_gte_8"], nova.toLowerCase() as `0x${string}`)).toBe("narrows_range");
  });

  it("warns about new facts for the same company only", () => {
    expect(kind(["gpa_gte_7"], ["active_student"])).toBe("new_claim_same_company");
    expect(kind(["gpa_gte_7"], ["gpa_gte_8"], other)).toBeUndefined();
  });

  it("remembers what the student could not prove", () => {
    const history = [{ company: nova, jobId: 1n, claims: ["degree_cs"], notProven: ["gpa_gte_8"], at: 1 }] as const;
    const check = (now: ClaimKey[]) =>
      checkCumulativeDisclosure(history.map((r) => ({ ...r, claims: [...r.claims], notProven: [...r.notProven] })), nova, now);
    expect(check(["gpa_gte_7"])?.kind).toBe("narrows_range");
    expect(check(["gpa_gte_7"])?.message).toContain("GPA ≥ 8.0");
    expect(check(["gpa_gte_8"])).toBeNull();
  });

  it("stays quiet when the company learns nothing new", () => {
    expect(kind(["degree_cs", "gpa_gte_7"], ["gpa_gte_7"])).toBeUndefined();
    expect(kind(["gpa_gte_8"], ["gpa_gte_7"])).toBeUndefined();
    expect(checkCumulativeDisclosure([], nova, ["degree_cs"])).toBeNull();
  });
});
