import type { JobPolicyView, Recruiter } from "@proofpair/core";
import { useQuery } from "@tanstack/react-query";
import type { Address } from "viem";
import { chain } from "@/lib/api";

export interface CompanyJob extends JobPolicyView {
  recruiters: Recruiter[];
  /** This wallet is the company's signer, so it can manage the job. */
  owned: boolean;
  /** This wallet may send verification requests for the job. */
  authorized: boolean;
}

export function useJobs(address: Address | undefined) {
  return useQuery({
    queryKey: ["jobs", address],
    enabled: !!address,
    queryFn: async (): Promise<CompanyJob[]> => {
      const [owned, authorized] = await Promise.all([
        chain().listJobs(address!),
        chain().listAuthorizedJobs(address!),
      ]);
      const ownedIds = new Set(owned.map((job) => job.jobId));
      const authorizedIds = new Set(authorized.map((job) => job.jobId));
      const jobs = [...owned, ...authorized.filter((job) => !ownedIds.has(job.jobId))];
      return Promise.all(
        jobs.map(async (job) => ({
          ...job,
          recruiters: await chain().listRecruiters(job.jobId),
          owned: ownedIds.has(job.jobId),
          authorized: authorizedIds.has(job.jobId),
        })),
      );
    },
  });
}
