import type { Address } from "viem";
import type { CompanyRole } from "./role-adapter";

export interface CompanyAccessResponse {
  status: "authorized" | "unauthorized";
  walletAddress: Address;
  companyName: string | null;
  roles: CompanyRole[];
  recruiterJobCount: number;
}
