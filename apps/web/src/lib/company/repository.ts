import type { Job, VerificationRequest } from "./models";

export type CreateJobInput = Omit<Job, "id">;

export type CreateRequestInput = Omit<VerificationRequest, "id">;

export interface CompanyRepository {
  getJobs(): Promise<Job[]>;

  getRequests(): Promise<VerificationRequest[]>;

  createJob(input: CreateJobInput): Promise<Job>;

  createRequest(input: CreateRequestInput): Promise<VerificationRequest>;
}
