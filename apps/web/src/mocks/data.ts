// Mock data so the UI can be built before the contracts and core library are ready.
// Replace calls to these with @proofpair/core functions during integration (Dec 23–24).
import type { JobPolicyView, RecruiterCheckResult } from "@proofpair/core";

export const mockJob: JobPolicyView = {
  jobId: 1n,
  version: 1,
  company: "0x0000000000000000000000000000000000000001",
  title: "Junior Frontend Developer",
  allowedClaims: ["degree_cs", "gpa_gte_7", "grad_year_2025_2026"],
  policyHash: "0x00",
};

export const mockVerifiedRecruiter: RecruiterCheckResult = {
  status: "verified",
  companyName: "Nova Technologies",
  jobTitle: "Junior Frontend Developer",
};

export const mockFakeRecruiter: RecruiterCheckResult = {
  status: "unverified",
  reason: "not_authorized",
};
