export type CompanyDashboardTab = "jobs" | "requests";

export interface CompanyDashboardIdentity {
  companyName: string;
  roles: Array<"company_admin" | "recruiter">;
  recruiterJobCount: number;
}

export function getAvailableDashboardTabs(
  roles: CompanyDashboardIdentity["roles"]
): CompanyDashboardTab[] {
  const tabs: CompanyDashboardTab[] = [];

  if (roles.includes("company_admin")) {
    tabs.push("jobs");
  }

  if (roles.includes("recruiter")) {
    tabs.push("requests");
  }

  return tabs;
}
