
"use client";

import { useEffect, useMemo, useState } from "react";
import {
  useAccount,
  useChainId,
  useConnect,
  useDisconnect,
} from "wagmi";
import { baseSepolia } from "wagmi/chains";
import { QRCodeSVG } from "qrcode.react";
import type { ClaimKey, RequestedItem } from "@proofpair/core";
import {
  resolveCompanyAccess,
  type CompanyAccess,
} from "@/lib/company/role-adapter";
import { demoCompanyRepository } from "@/lib/company/demo-repository";
import { getAvailableDashboardTabs } from "@/lib/company/types";
import type {
  Job,
  VerificationRequest,
} from "@/lib/company/models";
import {
  initialJobs,
  initialRequests,
} from "@/lib/company/demo-data";
import "./company.css";

type Tab = "overview" | "jobs" | "requests";

const policyClaimOptions: {
  key: ClaimKey;
  label: string;
}[] = [
  { key: "degree_cs", label: "Computer Science degree" },
  { key: "gpa_gte_7", label: "GPA ≥ 7.0" },
  { key: "gpa_gte_8", label: "GPA ≥ 8.0" },
  { key: "grad_year_2025_2026", label: "Graduated 2025–2026" },
  { key: "active_student", label: "Active student" },
];

const requestedItemOptions: {
  key: RequestedItem;
  label: string;
}[] = [
  ...policyClaimOptions,
  { key: "full_transcript", label: "Full academic transcript" },
  { key: "exact_gpa", label: "Exact GPA" },
  { key: "date_of_birth", label: "Date of birth" },
  { key: "home_address", label: "Home address" },
];

export default function CompanyPage() {
  const { address, isConnected } = useAccount();
  const chainId = useChainId();

  const {
    connectors,
    connect,
    isPending: isConnecting,
    error: connectionError,
  } = useConnect();

  const { disconnect } = useDisconnect();

  const injectedConnector =
    connectors.find((connector) => connector.id === "injected") ??
    connectors[0];

  const isCorrectNetwork = chainId === baseSepolia.id;

  const walletLabel = address
    ? `${address.slice(0, 6)}...${address.slice(-4)}`
    : "Not connected";

  const [companyAccess, setCompanyAccess] = useState<CompanyAccess>({
    status: "disconnected",
    roles: [],
    companyName: null,
    recruiterJobCount: 0,
  });

  useEffect(() => {
    let cancelled = false;

    resolveCompanyAccess(address, isConnected, isCorrectNetwork).then(
      (result) => {
        if (!cancelled) {
          setCompanyAccess(result);
        }
      }
    );

    return () => {
      cancelled = true;
    };
  }, [address, isConnected, isCorrectNetwork]);

  const isDemoPreview = process.env.NODE_ENV === "development";

  const canViewDashboard =
    companyAccess.status === "authorized" || isDemoPreview;

  const availableTabs =
    companyAccess.status === "authorized"
      ? getAvailableDashboardTabs(companyAccess.roles)
      : isDemoPreview
        ? (["jobs", "requests"] as const)
        : [];

  const [activeTab, setActiveTab] = useState<Tab>("overview");
  const [jobs, setJobs] = useState<Job[]>(initialJobs);
  const [requests, setRequests] =
    useState<VerificationRequest[]>(initialRequests);
  const [isLoadingData, setIsLoadingData] = useState(true);

  const [showCreateJob, setShowCreateJob] = useState(false);
  const [showNewRequest, setShowNewRequest] = useState(false);
  const [selectedRequest, setSelectedRequest] =
    useState<VerificationRequest | null>(null);
  const [sharingRequest, setSharingRequest] =
    useState<VerificationRequest | null>(null);

  const [jobTitle, setJobTitle] = useState("");
  const [jobDescription, setJobDescription] = useState("");
  const [selectedClaims, setSelectedClaims] =
    useState<ClaimKey[]>(["degree_cs", "gpa_gte_7"]);

  const [selectedJob, setSelectedJob] = useState("1");
  const [requestedClaims, setRequestedClaims] =
    useState<RequestedItem[]>(["degree_cs", "gpa_gte_7"]);
  const [requestExpiry, setRequestExpiry] = useState<
    "15m" | "1h" | "24h"
  >("1h");

  const [search, setSearch] = useState("");
  const [error, setError] = useState("");
  const [toast, setToast] = useState("");

  useEffect(() => {
    let cancelled = false;

    async function loadDashboardData() {
      setIsLoadingData(true);

      try {
        const [loadedJobs, loadedRequests] = await Promise.all([
          demoCompanyRepository.getJobs(),
          demoCompanyRepository.getRequests(),
        ]);

        if (!cancelled) {
          setJobs(loadedJobs);
          setRequests(loadedRequests);
        }
      } catch (error) {
        console.error("Failed to load company dashboard data:", error);
        if (!cancelled) {
          setError("Unable to load dashboard data.");
        }
      } finally {
        if (!cancelled) {
          setIsLoadingData(false);
        }
      }
    }

    void loadDashboardData();

    return () => {
      cancelled = true;
    };
  }, []);

  const totalRecruiters = jobs.reduce(
    (total, job) => total + job.recruiters,
    0
  );

  const filteredJobs = useMemo(
    () =>
      jobs.filter((job) =>
        `${job.title} ${job.description}`
          .toLowerCase()
          .includes(search.toLowerCase())
      ),
    [jobs, search]
  );

  const filteredRequests = useMemo(
    () =>
      requests.filter((request) =>
        `${request.id} ${request.candidate} ${request.job}`
          .toLowerCase()
          .includes(search.toLowerCase())
      ),
    [requests, search]
  );

  const getClaimLabel = (key: RequestedItem) =>
    requestedItemOptions.find((claim) => claim.key === key)?.label ?? key;

  const notify = (message: string) => {
    setToast(message);
    window.setTimeout(() => setToast(""), 3000);
  };

  const toggleClaim = <T extends string>(
    key: T,
    current: T[],
    setter: (value: T[]) => void
  ) => {
    setter(
      current.includes(key)
        ? current.filter((item) => item !== key)
        : [...current, key]
    );
  };

  const navigationItems = [
    ...(availableTabs.includes("jobs")
      ? [{ id: "jobs", icon: "▤", label: "Job policies" }]
      : []),
    ...(availableTabs.includes("requests")
      ? [{ id: "requests", icon: "⇄", label: "Verification requests" }]
      : []),
  ];

  const createJob = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError("");

    if (!jobTitle.trim()) {
      setError("Please enter a job title.");
      return;
    }

    if (jobTitle.trim().length > 80) {
      setError("Job title must be 80 characters or fewer.");
      return;
    }

    if (selectedClaims.length === 0) {
      setError("Select at least one job requirement.");
      return;
    }

    try {
      const job = await demoCompanyRepository.createJob({
        title: jobTitle.trim(),
        description: jobDescription.trim(),
        version: 1,
        locked: true,
        recruiters: 0,
        claims: selectedClaims,
      });

      setJobs((previous) => [job, ...previous]);
      setShowCreateJob(false);
      setJobTitle("");
      setJobDescription("");
      setSelectedClaims(["degree_cs", "gpa_gte_7"]);
      setActiveTab("jobs");

      notify("Job policy preview created.");
    } catch (error) {
      console.error("Failed to create job:", error);
      setError("Unable to create job.");
    }
  };

  const createRequest = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError("");

    if (requestedClaims.length === 0) {
      setError("Select at least one requested item.");
      return;
    }

    const job = jobs.find((item) => item.id === Number(selectedJob));

    if (!job) {
      setError("Please select a valid job.");
      return;
    }

    const expiryDurations = {
      "15m": 15 * 60 * 1000,
      "1h": 60 * 60 * 1000,
      "24h": 24 * 60 * 60 * 1000,
    };

    const expiresAt = new Date(
      Date.now() + expiryDurations[requestExpiry]
    ).toISOString();

    try {
      const request = await demoCompanyRepository.createRequest({
        candidate: "New candidate",
        job: job.title,
        requested: requestedClaims,
        status: "Waiting",
        created: new Date().toLocaleDateString("en-GB"),
        expiresAt,
      });

      setRequests((previous) => [request, ...previous]);
      setShowNewRequest(false);
      setError("");

      notify("Verification request preview created.");
    } catch (error) {
      console.error("Failed to create request:", error);
      setError("Unable to create verification request.");
    }
  };

  const statusClass = (status: string) => {
    switch (status) {
      case "Proof received":
        return "received";
      case "Waiting":
        return "waiting";
      case "Declined":
        return "declined";
      default:
        return "expired";
    }
  };

  const selectedRequestJob = jobs.find(
    (job) => job.id === Number(selectedJob)
  );

  const outOfPolicyClaims = requestedClaims.filter(
    (claim) =>
      !selectedRequestJob?.claims.includes(
        claim as ClaimKey
      )
  );

  return (
    <main className="company-dashboard">
      {!canViewDashboard ? (
        <div className="company-access-pending">
          <div className="company-access-icon">🔒</div>

          <h2>
            {companyAccess.status === "disconnected"
              ? "Connect your wallet"
              : companyAccess.status === "wrong_network"
                ? "Unsupported network"
                : "Authorization pending"}
          </h2>

          <p>
            {companyAccess.status === "disconnected"
              ? "Connect your wallet to check your company or recruiter permissions."
              : companyAccess.status === "wrong_network"
                ? "Switch to Base Sepolia to continue."
                : "Your wallet is connected, but company or recruiter permissions have not yet been verified."}
          </p>

          {companyAccess.status === "disconnected" && (
            <button
              type="button"
              disabled={isConnecting || !injectedConnector}
              onClick={() => {
                if (injectedConnector) {
                  connect({ connector: injectedConnector });
                }
              }}
              className="company-wallet-action"
            >
              {isConnecting ? "Connecting..." : "Connect wallet"}
            </button>
          )}

          {connectionError && (
            <div className="company-error">{connectionError.message}</div>
          )}

          {companyAccess.status === "pending" && (
            <span>
              Role verification will be available when the backend integration
              is ready.
            </span>
          )}
        </div>
      ) : (
        <>
          {/* SIDEBAR */}
          <aside className="company-sidebar">
        <a href="/" className="company-brand">
          <span className="company-brand-icon">◇</span>
          ProofPair
        </a>

        <div className="company-side-label">WORKSPACE</div>

        {navigationItems.map((item) => (
          <button
            key={item.id}
            className={`company-side-link ${
              activeTab === item.id ? "selected" : ""
            }`}
            onClick={() => {
              setActiveTab(item.id as Tab);
              setSearch("");
            }}
          >
            <span>{item.icon}</span>
            {item.label}
            {item.id === "requests" && (
              <span className="company-nav-count">
                {requests.filter((r) => r.status === "Waiting").length}
              </span>
            )}
          </button>
        ))}

        <div className="company-sidebar-bottom">
          <div className="company-privacy-card">
            <span className="company-privacy-icon">♧</span>
            <strong>Privacy Firewall</strong>
            <p>
              Candidates only share the facts permitted by your locked job
              policies.
            </p>
            <span className="company-security-status">
              ● Protection enabled
            </span>
          </div>

            <div className="company-profile">
              <div className="company-avatar">N</div>
              <div>
                <strong>
                  {companyAccess.status === "authorized"
                    ? companyAccess.companyName
                    : "Unverified workspace"}
                </strong>
                <p>Company workspace</p>
              </div>
              <span className="company-menu">•••</span>
            </div>
          </div>
          </aside>

      {/* MAIN */}
      <div className="company-main">
        <header className="company-topbar">
          <div className="company-breadcrumb">
            <span>Workspace</span>
            <span>/</span>
            <strong>Company / Recruiter</strong>
          </div>

          <div className="company-top-actions">
            <span className="company-testnet">
              <span /> Testnet demo · Base Sepolia
            </span>
            <div className="company-wallet">
              {isConnected ? (
                <>
                  <span className="company-wallet-indicator" />
                  <span>{walletLabel}</span>

                  <button
                    type="button"
                    onClick={() => disconnect()}
                    className="company-wallet-action"
                  >
                    Disconnect
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  disabled={isConnecting || !injectedConnector}
                  onClick={() => {
                    if (injectedConnector) {
                      connect({ connector: injectedConnector });
                    }
                  }}
                  className="company-wallet-action"
                >
                  {isConnecting ? "Connecting..." : "Connect wallet"}
                </button>
              )}
            </div>
            {isConnected && !isCorrectNetwork && (
              <div className="company-error">
                Please switch your wallet to Base Sepolia.
              </div>
            )}
            {connectionError && (
              <div className="company-error">{connectionError.message}</div>
            )}
          </div>
        </header>

        <div className="company-content" aria-busy={isLoadingData}>
          {/* PAGE HEADING */}
          <section className="company-heading">
            <div>
              <div className="company-overline">COMPANY MANAGEMENT</div>
              <h1>Company Dashboard</h1>
              <p>
                Manage job policies, authorize recruiters, and verify
                candidate eligibility.
              </p>
            </div>

            <div className="company-issuer-badge">
              <span />
              {companyAccess.status === "authorized" ? (
                <>
                  {companyAccess.companyName}
                  <strong>Authorized</strong>
                </>
              ) : isDemoPreview ? (
                <>
                  Demo workspace
                  <strong>Preview mode — not authorized</strong>
                </>
              ) : companyAccess.status === "pending" ? (
                <>
                  Wallet authorization
                  <strong>Verification pending</strong>
                </>
              ) : companyAccess.status === "wrong_network" ? (
                <>
                  Network status
                  <strong>Wrong network</strong>
                </>
              ) : (
                <>
                  Wallet status
                  <strong>Not connected</strong>
                </>
              )}
            </div>
          </section>

          {/* STATS */}
          <section className="company-stats">
            <div className="company-stat">
              <div className="company-stat-top">
                <span>Total job policies</span>
                <span className="company-stat-icon purple">▤</span>
              </div>
              <strong>{jobs.length}</strong>
              <p>Published job policies</p>
            </div>

            <div className="company-stat">
              <div className="company-stat-top">
                <span>Locked policies</span>
                <span className="company-stat-icon green">♧</span>
              </div>
              <strong>{jobs.filter((job) => job.locked).length}</strong>
              <p>Policies secured onchain</p>
            </div>

            <div className="company-stat">
              <div className="company-stat-top">
                <span>Authorized recruiters</span>
                <span className="company-stat-icon blue">♙</span>
              </div>
              <strong>{totalRecruiters}</strong>
              <p>Across all job policies</p>
            </div>

            <div className="company-stat">
              <div className="company-stat-top">
                <span>Pending requests</span>
                <span className="company-stat-icon amber">◷</span>
              </div>
              <strong>
                {requests.filter((r) => r.status === "Waiting").length}
              </strong>
              <p>Awaiting candidate response</p>
            </div>
          </section>

          {/* ACTION BAR */}
          <section className="company-action-bar">
            <div>
              <h2>
                {activeTab === "overview"
                  ? "Workspace overview"
                  : activeTab === "jobs"
                    ? "Job policies"
                    : "Verification requests"}
              </h2>
              <p>
                {activeTab === "overview"
                  ? "Your hiring verification activity at a glance."
                  : activeTab === "jobs"
                    ? "Define and manage the eligibility rules for each role."
                    : "Track candidate proof requests and their results."}
              </p>
            </div>

            <div className="company-actions">
              {activeTab !== "requests" && (
                <button
                  className="company-primary-button"
                  onClick={() => {
                    setError("");
                    setShowCreateJob(true);
                  }}
                >
                  ＋ Create job
                </button>
              )}

              {activeTab !== "jobs" && (
                <button
                  className="company-secondary-button"
                  onClick={() => {
                    setError("");
                    setShowNewRequest(true);
                  }}
                  disabled={jobs.length === 0}
                >
                  ＋ New request
                </button>
              )}
            </div>
          </section>

          {/* OVERVIEW */}
          {activeTab === "overview" && (
            <>
              <section className="company-overview-grid">
                <div className="company-panel company-job-overview">
                  <div className="company-panel-heading">
                    <div>
                      <h3>Recent job policies</h3>
                      <p>Your published hiring requirements.</p>
                    </div>
                    <button onClick={() => setActiveTab("jobs")}>
                      View all →
                    </button>
                  </div>

                  <div className="company-mini-job-list">
                    {jobs.slice(0, 3).map((job) => (
                      <div className="company-mini-job" key={job.id}>
                        <div className="company-job-icon">▤</div>
                        <div className="company-mini-job-info">
                          <strong>{job.title}</strong>
                          <p>
                            v{job.version} · {job.recruiters} recruiters
                          </p>
                        </div>
                        <span className="company-locked-badge">
                          ♧ Locked
                        </span>
                      </div>
                    ))}
                    {jobs.length === 0 && (
                      <div className="company-empty-small">
                        No jobs created yet.
                      </div>
                    )}
                  </div>
                </div>

                <div className="company-panel company-request-overview">
                  <div className="company-panel-heading">
                    <div>
                      <h3>Recent verification requests</h3>
                      <p>Latest candidate activity.</p>
                    </div>
                    <button onClick={() => setActiveTab("requests")}>
                      View all →
                    </button>
                  </div>

                  <div className="company-mini-request-list">
                    {requests.slice(0, 4).map((request) => (
                      <div className="company-mini-request" key={request.id}>
                        <div className="company-request-avatar">
                          {request.candidate.charAt(0)}
                        </div>
                        <div className="company-mini-request-info">
                          <strong>{request.candidate}</strong>
                          <p>{request.job}</p>
                        </div>
                        <span
                          className={`company-status ${statusClass(
                            request.status
                          )}`}
                        >
                          {request.status}
                        </span>
                      </div>
                    ))}
                    {requests.length === 0 && (
                      <div className="company-empty-small">
                        No verification requests yet.
                      </div>
                    )}
                  </div>
                </div>
              </section>

              <section className="company-security-banner">
                <div className="company-banner-icon">♧</div>
                <div>
                  <strong>Your job policies are protected</strong>
                  <p>
                    Candidates can only share eligibility facts allowed by
                    the requirements locked for each job.
                  </p>
                </div>
                <span>Privacy Firewall</span>
              </section>
            </>
          )}

          {/* JOBS */}
          {activeTab === "jobs" && (
            <section className="company-list-panel">
              <div className="company-list-heading">
                <div>
                  <h3>Published job policies</h3>
                  <p>Requirements are locked for each published version.</p>
                </div>
                <div className="company-search">
                  <span>⌕</span>
                  <input
                    placeholder="Search jobs..."
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                  />
                </div>
              </div>

              <div className="company-job-grid">
                {filteredJobs.map((job) => (
                  <article className="company-job-card" key={job.id}>
                    <div className="company-job-card-top">
                      <div className="company-job-icon large">▤</div>
                      <span className="company-locked-badge">
                        ♧ Policy locked
                      </span>
                    </div>

                    <h3>{job.title}</h3>
                    <p className="company-job-description">
                      {job.description || "No description provided."}
                    </p>

                    <div className="company-job-meta">
                      <span>Version {job.version}</span>
                      <span>{job.recruiters} recruiters</span>
                    </div>

                    <div className="company-job-divider" />

                    <div className="company-allowed-title">
                      ALLOWED ELIGIBILITY CLAIMS
                    </div>

                    <div className="company-claim-chips">
                      {job.claims.map((claim) => (
                        <span key={claim}>
                          ✓ {getClaimLabel(claim)}
                        </span>
                      ))}
                    </div>

                    <div className="company-job-footer">
                      <span className="company-locked-text">
                        <span /> Immutable policy · v{job.version}
                      </span>
                      <button
                        onClick={() => {
                          window.location.href = `/company/jobs/${job.id}`;
                        }}
                      >
                        Open job →
                      </button>
                    </div>
                  </article>
                ))}
              </div>

              {filteredJobs.length === 0 && (
                <div className="company-empty">
                  <span>▤</span>
                  <h3>No job policies found</h3>
                  <p>Create a new job or change your search.</p>
                </div>
              )}
            </section>
          )}

          {/* REQUESTS */}
          {activeTab === "requests" && (
            <section className="company-list-panel">
              <div className="company-list-heading">
                <div>
                  <h3>Verification requests</h3>
                  <p>Monitor candidate responses and proof status.</p>
                </div>
                <div className="company-search">
                  <span>⌕</span>
                  <input
                    placeholder="Search requests..."
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                  />
                </div>
              </div>

              <div className="company-table-wrap">
                <table className="company-table">
                  <thead>
                    <tr>
                      <th>REQUEST ID</th>
                      <th>CANDIDATE</th>
                      <th>JOB</th>
                      <th>REQUESTED CLAIMS</th>
                      <th>CREATED</th>
                      <th>EXPIRES</th>
                      <th>STATUS</th>
                      <th>ACTION</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredRequests.map((request) => (
                      <tr key={request.id}>
                        <td>
                          <code>{request.id}</code>
                        </td>
                        <td>
                          <strong>{request.candidate}</strong>
                        </td>
                        <td>{request.job}</td>
                        <td>
                          <span className="company-claim-count">
                            {request.requested.length} items
                          </span>
                        </td>
                        <td>{request.created}</td>
                        <td>
                          <p>
                            Expires:{" "}
                            {new Date(request.expiresAt).toLocaleString()}
                          </p>
                        </td>
                        <td>
                          <span
                            className={`company-status ${statusClass(
                              request.status
                            )}`}
                          >
                            {request.status}
                          </span>
                        </td>
                        <td>
                          {request.status === "Proof received" ? (
                            <button
                              className="company-view-button"
                              onClick={() => setSelectedRequest(request)}
                            >
                              View result →
                            </button>
                          ) : (
                            <span className="company-waiting-action">
                              {request.status === "Waiting"
                                ? "Awaiting proof"
                                : "Closed"}
                            </span>
                          )}
                          <button
                            type="button"
                            onClick={() => setSharingRequest(request)}
                          >
                            Share request
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {filteredRequests.length === 0 && (
                <div className="company-empty">
                  <span>⇄</span>
                  <h3>No verification requests</h3>
                  <p>Create a request to start verifying candidates.</p>
                </div>
              )}
            </section>
          )}

          <footer className="company-footer">
            <span>ProofPair · Company & Recruiter Console</span>
            <span>Privacy first. Verify with confidence.</span>
          </footer>
        </div>
      </div>

      {/* CREATE JOB MODAL */}
      {showCreateJob && (
        <div
          className="company-modal-overlay"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setShowCreateJob(false);
          }}
        >
          <div className="company-modal">
            <div className="company-modal-heading">
              <div>
                <span className="company-modal-overline">JOB MANAGEMENT</span>
                <h2>Create a job policy</h2>
                <p>
                  Define exactly what candidates need to prove for this role.
                </p>
              </div>
              <button
                className="company-close"
                onClick={() => setShowCreateJob(false)}
              >
                ×
              </button>
            </div>

            <form onSubmit={createJob}>
              <label className="company-field">
                Job title <span>*</span>
                <input
                  value={jobTitle}
                  onChange={(e) => setJobTitle(e.target.value)}
                  placeholder="e.g. Software Engineer Intern"
                  maxLength={80}
                  required
                />
              </label>

              <label className="company-field">
                Job description
                <textarea
                  value={jobDescription}
                  onChange={(e) => setJobDescription(e.target.value)}
                  placeholder="Describe the role and responsibilities..."
                  rows={3}
                />
                <small>Optional. Stored offchain only.</small>
              </label>

              <div className="company-field">
                <div className="company-field-heading">
                  <label>Eligibility requirements *</label>
                  <span>{selectedClaims.length} selected</span>
                </div>

                <div className="company-checkbox-list">
                  {policyClaimOptions.map((claim) => (
                    <label className="company-checkbox" key={claim.key}>
                      <input
                        type="checkbox"
                        checked={selectedClaims.includes(claim.key)}
                        onChange={() =>
                          toggleClaim(
                            claim.key,
                            selectedClaims,
                            setSelectedClaims
                          )
                        }
                      />
                      <span>{claim.label}</span>
                    </label>
                  ))}
                </div>
              </div>

              <div className="company-warning">
                <span>!</span>
                <div>
                  <strong>Policy locking is permanent</strong>
                  <p>
                    Once published, these requirements cannot be edited.
                    You can only publish a new version. Earlier applications
                    remain tied to their original policy.
                  </p>
                </div>
              </div>

              {error && <div className="company-error">{error}</div>}

              <div className="company-modal-actions">
                <button
                  type="button"
                  className="company-cancel"
                  onClick={() => setShowCreateJob(false)}
                >
                  Cancel
                </button>
                <button type="submit" className="company-confirm">
                  ♧ Lock policy & publish
                </button>
              </div>

              <p className="company-demo-note">
                UI preview only. Real policy locking requires wallet
                authorization and an onchain transaction.
              </p>
            </form>
          </div>
        </div>
      )}

      {/* NEW REQUEST MODAL */}
      {showNewRequest && (
        <div
          className="company-modal-overlay"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setShowNewRequest(false);
          }}
        >
          <div className="company-modal">
            <div className="company-modal-heading">
              <div>
                <span className="company-modal-overline">
                  CANDIDATE VERIFICATION
                </span>
                <h2>New verification request</h2>
                <p>Choose a job and specify what proof to request.</p>
              </div>
              <button
                className="company-close"
                onClick={() => setShowNewRequest(false)}
              >
                ×
              </button>
            </div>

            <form onSubmit={createRequest}>
              <label className="company-form-label company-field">
                Select job
                <select
                  value={selectedJob}
                  onChange={(e) => setSelectedJob(e.target.value)}
                  required
                >
                  {jobs.map((job) => (
                    <option key={job.id} value={String(job.id)}>
                      {job.title}
                    </option>
                  ))}
                </select>
              </label>

              <label className="company-form-label company-field">
                Request expiry
                <select
                  value={requestExpiry}
                  onChange={(event) =>
                    setRequestExpiry(
                      event.target.value as "15m" | "1h" | "24h"
                    )
                  }
                >
                  <option value="15m">15 minutes</option>
                  <option value="1h">1 hour</option>
                  <option value="24h">24 hours</option>
                </select>
              </label>

              <div className="company-field">
                <div className="company-field-heading">
                  <label>Requested items</label>
                  <span>{requestedClaims.length} selected</span>
                </div>

                <div className="company-checkbox-list">
                  {requestedItemOptions.map((claim) => {
                    const job = jobs.find(
                      (item) => item.id === Number(selectedJob)
                    );
                    const outside =
                      !job ||
                      !policyClaimOptions.some(
                        (policyClaim) =>
                          policyClaim.key === claim.key &&
                          job.claims.includes(policyClaim.key)
                      );

                    return (
                      <label
                        className="company-checkbox request-checkbox"
                        key={claim.key}
                      >
                        <input
                          type="checkbox"
                          checked={requestedClaims.includes(claim.key)}
                          onChange={() =>
                            toggleClaim(
                              claim.key,
                              requestedClaims,
                              setRequestedClaims
                            )
                          }
                        />
                        <span>{claim.label}</span>
                        {outside && (
                          <span className="company-outside">
                            Outside job policy
                          </span>
                        )}
                      </label>
                    );
                  })}
                </div>
              </div>

              {outOfPolicyClaims.length > 0 && (
                <div className="company-policy-warning" role="alert">
                  <strong>Outside job policy</strong>

                  <p>
                    The following requested items are not included in this
                    job&apos;s allowed claims:
                  </p>

                  <ul>
                    {outOfPolicyClaims.map((claim) => (
                      <li key={claim}>{getClaimLabel(claim)}</li>
                    ))}
                  </ul>

                  <p>
                    These items may be blocked by the policy firewall.
                  </p>
                </div>
              )}

              <div className="company-warning">
                <span>!</span>
                <div>
                  <strong>Privacy Firewall active</strong>
                  <p>
                    Items outside the locked job policy will be flagged.
                    Students can share only eligible facts and will see
                    the policy decision before consenting.
                  </p>
                </div>
              </div>

              {error && <div className="company-error">{error}</div>}

              <div className="company-modal-actions">
                <button
                  type="button"
                  className="company-cancel"
                  onClick={() => setShowNewRequest(false)}
                >
                  Cancel
                </button>
                <button type="submit" className="company-confirm">
                  Sign & create request →
                </button>
              </div>

              <p className="company-demo-note">
                UI preview only. Real requests require an authorized recruiter
                wallet signature.
              </p>
            </form>
          </div>
        </div>
      )}

      {sharingRequest && (
        <div className="company-modal-overlay company-modal-backdrop">
          <div
            className="company-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="share-request-title"
          >
            <h2 id="share-request-title">Share verification request</h2>

            <p>{sharingRequest.id}</p>

            <QRCodeSVG
              value={`${window.location.origin}/student/request/${sharingRequest.id}`}
              size={220}
              level="H"
              includeMargin
            />

            <p>Candidate can scan this QR code to open the request.</p>

            <button
              type="button"
              onClick={() => setSharingRequest(null)}
            >
              Close
            </button>
          </div>
        </div>
      )}

      {/* PROOF RESULT */}
      {selectedRequest && (
        <div className="company-modal-overlay">
          <div className="company-modal">
            <div className="company-modal-heading">
              <div>
                <span className="company-modal-overline">
                  VERIFICATION RESULT
                </span>
                <h2>Candidate proof received</h2>
                <p>{selectedRequest.id}</p>
              </div>
              <button
                className="company-close"
                onClick={() => setSelectedRequest(null)}
              >
                ×
              </button>
            </div>

            <div className="company-proof-success">
              <span>✓</span>
              <div>
                <strong>Proof received</strong>
                <p>Demo result. Cryptographic verification is not performed.</p>
              </div>
            </div>

            <h3 className="company-check-title">Verification checklist</h3>

            {[
              "Issuer is a registered university",
              "Credential is not revoked",
              "University signature is valid",
              "Merkle proofs are valid",
              "Proof matches this request",
            ].map((item) => (
              <div className="company-check-row" key={item}>
                <span>✓</span>
                {item}
              </div>
            ))}

            <h3 className="company-check-title">Requested facts</h3>
            <div className="company-claim-chips">
              {selectedRequest.requested.map((claim) => (
                <span key={claim}>✓ {getClaimLabel(claim)}</span>
              ))}
            </div>

            <p className="company-proof-footer">
              No documents or exact academic values are displayed in this
              preview.
            </p>

            <button
              className="company-confirm company-full-button"
              onClick={() => {
                setSelectedRequest(null);
                notify("Demo result closed.");
              }}
            >
              Close result
            </button>
          </div>
        </div>
      )}

      {/* TOAST */}
      {toast && (
        <div className="company-toast">
          <span>✓</span> {toast}
        </div>
      )}
        </>
      )}
    </main>
  );
}
