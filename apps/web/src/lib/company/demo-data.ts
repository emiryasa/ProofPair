import type { Job, VerificationRequest } from "./models";

export const initialJobs: Job[] = [
  {
    id: 1,
    title: "Junior Frontend Developer",
    description: "Build modern web applications using React and TypeScript.",
    version: 1,
    locked: true,
    recruiters: 3,
    claims: ["degree_cs", "gpa_gte_7", "grad_year_2025_2026"],
  },
  {
    id: 2,
    title: "Data Intern",
    description: "Work on data analysis, SQL and machine learning projects.",
    version: 1,
    locked: true,
    recruiters: 2,
    claims: ["degree_cs", "gpa_gte_8"],
  },
];

export const initialRequests: VerificationRequest[] = [
  {
    id: "REQ-2026-001",
    candidate: "Candidate A",
    job: "Junior Frontend Developer",
    requested: ["degree_cs", "gpa_gte_7"],
    status: "Proof received",
    created: "18 Dec 2026",
    expiresAt: "2027-01-01T00:00:00.000Z",
  },
  {
    id: "REQ-2026-002",
    candidate: "Candidate B",
    job: "Data Intern",
    requested: ["degree_cs", "gpa_gte_8"],
    status: "Waiting",
    created: "18 Dec 2026",
    expiresAt: "2027-01-01T00:00:00.000Z",
  },
  {
    id: "REQ-2026-003",
    candidate: "Candidate C",
    job: "Junior Frontend Developer",
    requested: ["full_transcript", "gpa_gte_7"],
    status: "Waiting",
    created: "17 Dec 2026",
    expiresAt: "2027-01-01T00:00:00.000Z",
  },
];
