import type { Address } from "viem";

export type CompanyRole = "company_admin" | "recruiter";

export type CompanyAccess =
  | {
      status: "disconnected";
      roles: [];
      companyName: null;
      recruiterJobCount: 0;
    }
  | {
      status: "wrong_network";
      roles: [];
      companyName: null;
      recruiterJobCount: 0;
    }
  | {
      status: "pending";
      roles: [];
      companyName: null;
      recruiterJobCount: 0;
    }
  | {
      status: "authorized";
      roles: CompanyRole[];
      companyName: string;
      recruiterJobCount: number;
    };

// Authorization is deliberately unavailable until the backend
// or deployed contracts expose the required role checks.
export async function resolveCompanyAccess(
  address: Address | undefined,
  isConnected: boolean,
  isCorrectNetwork: boolean
): Promise<CompanyAccess> {
  if (!isConnected || !address) {
    return {
      status: "disconnected",
      roles: [],
      companyName: null,
      recruiterJobCount: 0,
    };
  }

  if (!isCorrectNetwork) {
    return {
      status: "wrong_network",
      roles: [],
      companyName: null,
      recruiterJobCount: 0,
    };
  }

  return {
    status: "pending",
    roles: [],
    companyName: null,
    recruiterJobCount: 0,
  };
}
