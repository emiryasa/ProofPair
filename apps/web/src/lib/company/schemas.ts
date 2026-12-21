import { z } from "zod";

export const companyAccessResponseSchema = z.object({
  status: z.enum(["authorized", "unauthorized"]),
  walletAddress: z.string(),
  companyName: z.string().nullable(),
  roles: z.array(z.enum(["company_admin", "recruiter"])),
  recruiterJobCount: z.number().int().nonnegative(),
});
