import type {
  CompanyRepository,
  CreateJobInput,
  CreateRequestInput,
} from "./repository";

import type { Job, VerificationRequest } from "./models";

import { initialJobs, initialRequests } from "./demo-data";

class DemoCompanyRepository implements CompanyRepository {
  private jobs: Job[] = [...initialJobs];

  private requests: VerificationRequest[] = [...initialRequests];

  async getJobs(): Promise<Job[]> {
    return this.jobs.map((job) => ({
      ...job,
      claims: [...job.claims],
    }));
  }

  async getRequests(): Promise<VerificationRequest[]> {
    return this.requests.map((request) => ({
      ...request,
      requested: [...request.requested],
    }));
  }

  async createJob(input: CreateJobInput): Promise<Job> {
    const job: Job = {
      ...input,
      id: Date.now(),
    };

    this.jobs = [job, ...this.jobs];

    return job;
  }

  async createRequest(
    input: CreateRequestInput
  ): Promise<VerificationRequest> {
    const request: VerificationRequest = {
      ...input,
      id: `REQ-${Date.now().toString().slice(-8)}`,
    };

    this.requests = [request, ...this.requests];

    return request;
  }
}

export const demoCompanyRepository = new DemoCompanyRepository();
