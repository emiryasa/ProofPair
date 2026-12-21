import type { ClaimKey, RequestedItem } from "@proofpair/core";

export type Job = {
  id: number;
  title: string;
  description: string;
  version: number;
  locked: boolean;
  recruiters: number;
  claims: ClaimKey[];
};

export type VerificationRequest = {
  id: string;
  candidate: string;
  job: string;
  requested: RequestedItem[];
  status: "Waiting" | "Proof received" | "Declined" | "Expired";
  created: string;
  expiresAt: string;
};
