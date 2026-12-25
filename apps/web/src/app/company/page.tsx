
"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useConnect, useConnection, useConnectors, useDisconnect, useSwitchChain } from "wagmi";
import { QRCodeSVG } from "qrcode.react";
import { CHAIN_ID, type ClaimKey, type RequestedItem } from "@proofpair/core";
import type { Hex } from "viem";
import {
  chain,
  createJob as createJobOnchain,
  getAnswer,
  shareRequest,
  signRequest,
  toWire,
  type Answer,
  type WireRequest,
} from "@/lib/api";
import { errorMessage, formatDate, nowSeconds, shorten } from "@/lib/format";
import { useAction, useIssuer, useStoredList } from "@/lib/hooks";
import { getAvailableDashboardTabs, type CompanyDashboardIdentity } from "@/lib/company/types";
import type { Job, VerificationRequest } from "@/lib/company/models";
import { JobModal } from "./job-modal";
import { ResultModal } from "./result-modal";
import { useJobs } from "./use-company";
import "./company.css";

type Tab = "overview" | "jobs" | "requests";

/** A request this recruiter sent, kept in this browser. `id` is the relay id in the link. */
type SentRequest = {
  id: string;
  jobTitle: string;
  createdAt: number;
  request: WireRequest;
  answer?: Answer;
};

/** How long the relay keeps an answer. */
const ANSWER_TTL = 24 * 60 * 60;

const EXPIRY_SECONDS = {
  "15m": 15 * 60,
  "1h": 60 * 60,
  // A minute of slack, so signing does not push it over the relay's 24 hour limit.
  "24h": 24 * 60 * 60 - 60,
};

function requestStatus({ answer, request }: SentRequest): VerificationRequest["status"] {
  if (answer) return "declined" in answer ? "Declined" : "Proof received";
  return request.expiresAt > nowSeconds() ? "Waiting" : "Expired";
}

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
  const { address, chainId } = useConnection();
  const connectors = useConnectors();
  const connectWallet = useConnect();
  const disconnectWallet = useDisconnect();
  const switchChain = useSwitchChain();
  const injectedConnector = connectors[0];
  const connect = ({ connector }: { connector: (typeof connectors)[number] }) =>
    connectWallet.mutate({ connector, chainId: CHAIN_ID });
  const disconnect = () => disconnectWallet.mutate();
  const isConnected = !!address;
  const isConnecting = connectWallet.isPending;
  const connectionError = connectWallet.error ?? switchChain.error;
  const isCorrectNetwork = chainId === CHAIN_ID;
  const walletLabel = address ? shorten(address) : "Not connected";

  const queryClient = useQueryClient();
  const issuer = useIssuer(address);
  const isCompany = issuer.data?.registered === true && issuer.data.kind === "company";
  const jobsQuery = useJobs(address);
  const chainJobs = useMemo(() => jobsQuery.data ?? [], [jobsQuery.data]);
  const authorizedJobs = chainJobs.filter((job) => job.authorized);

  const roles: CompanyDashboardIdentity["roles"] = [
    ...(isCompany ? (["company_admin"] as const) : []),
    ...(authorizedJobs.length > 0 ? (["recruiter"] as const) : []),
  ];
  const isLoadingData = !!address && (issuer.isPending || jobsQuery.isPending);
  const loadError = issuer.error ?? jobsQuery.error;
  const canViewDashboard = roles.length > 0;
  const availableTabs = getAvailableDashboardTabs(roles);
  const companyName = isCompany && issuer.data?.registered ? issuer.data.name : "Recruiter";
  const statusLabel = isCompany
    ? "Registered company ✓"
    : `Authorized recruiter for ${authorizedJobs.length} jobs`;

  const [activeTab, setActiveTab] = useState<Tab>("overview");
  const [sent, updateSent] = useStoredList<SentRequest>(`pp.company.requests.${address}`);
  const [descriptions, updateDescriptions] = useStoredList<{ title: string; text: string }>(
    `pp.company.descriptions.${address}`
  );
  const descriptionOf = (title: string) => descriptions.find((d) => d.title === title)?.text ?? "";

  const jobs: Job[] = chainJobs.map((job) => ({
    id: Number(job.jobId),
    title: job.title,
    description: descriptionOf(job.title),
    version: job.version,
    locked: true,
    recruiters: job.recruiters.filter((r) => r.active).length,
    claims: job.allowedClaims,
  }));
  const requestJobs = jobs.filter((job) => authorizedJobs.some((a) => Number(a.jobId) === job.id));

  const requests: VerificationRequest[] = sent.map((item) => ({
    id: item.id,
    candidate: "Candidate",
    job: item.jobTitle,
    requested: item.request.requested,
    status: requestStatus(item),
    created: formatDate(item.createdAt),
    expiresAt: new Date(item.request.expiresAt * 1000).toISOString(),
  }));

  const [showCreateJob, setShowCreateJob] = useState(false);
  const [showNewRequest, setShowNewRequest] = useState(false);
  const [selectedRequest, setSelectedRequest] =
    useState<VerificationRequest | null>(null);
  const [sharingRequest, setSharingRequest] =
    useState<VerificationRequest | null>(null);
  const [openJobId, setOpenJobId] = useState<number | null>(null);

  const [jobTitle, setJobTitle] = useState("");
  const [jobDescription, setJobDescription] = useState("");
  const [selectedClaims, setSelectedClaims] =
    useState<ClaimKey[]>(["degree_cs", "gpa_gte_7"]);

  const [chosenJob, setSelectedJob] = useState("");
  const selectedJob = chosenJob || String(requestJobs[0]?.id ?? "");
  const [requestedClaims, setRequestedClaims] =
    useState<RequestedItem[]>(["degree_cs", "gpa_gte_7"]);
  const [requestExpiry, setRequestExpiry] = useState<
    "15m" | "1h" | "24h"
  >("1h");

  const [search, setSearch] = useState("");
  const { busy, error, setError, run } = useAction();
  const [toast, setToast] = useState("");

  // Ask the relay for answers while a request is open.
  const unanswered = sent.filter((r) => !r.answer && r.request.expiresAt + ANSWER_TTL > nowSeconds());
  const waitingCount = sent.filter((r) => requestStatus(r) === "Waiting").length;
  useQuery({
    queryKey: ["answers", unanswered.map((r) => r.id)],
    enabled: unanswered.length > 0,
    refetchInterval: waitingCount > 0 ? 5000 : false,
    queryFn: async () => {
      const answers = await Promise.all(unanswered.map((r) => getAnswer(r.id)));
      const byId = new Map(unanswered.map((r, i) => [r.id, answers[i]]));
      if (answers.some(Boolean)) {
        updateSent((saved) => saved.map((r) => ({ ...r, answer: r.answer ?? byId.get(r.id) ?? undefined })));
      }
      return answers;
    },
  });

  const totalRecruiters = new Set(
    chainJobs.flatMap((job) => job.recruiters.filter((r) => r.active).map((r) => r.address))
  ).size;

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

  const notify = (message: string, hash?: Hex) => {
    setToast(hash ? `${message} Transaction ${shorten(hash)}` : message);
    window.setTimeout(() => setToast(""), 8000);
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

  const createJob = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const title = jobTitle.trim();
    if (!title) return setError("Please enter a job title.");
    if (title.length > 80) return setError("Job title must be 80 characters or fewer.");
    if (selectedClaims.length === 0) return setError("Select at least one job requirement.");

    run("Confirm in wallet…", async (setLabel) => {
      let hash: Hex | undefined;
      await createJobOnchain(title, selectedClaims, (sentHash) => {
        hash = sentHash;
        setLabel("Waiting for confirmation…");
      });
      const text = jobDescription.trim();
      if (text) updateDescriptions((saved) => [{ title, text }, ...saved]);
      setShowCreateJob(false);
      setJobTitle("");
      setJobDescription("");
      setSelectedClaims(["degree_cs", "gpa_gte_7"]);
      setActiveTab("jobs");
      notify("Job policy locked and published.", hash);
      await queryClient.invalidateQueries({ queryKey: ["jobs"] });
    });
  };

  const createRequest = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (requestedClaims.length === 0) return setError("Select at least one requested item.");
    const job = authorizedJobs.find((item) => Number(item.jobId) === Number(selectedJob));
    if (!address || !job) return setError("Please select a valid job.");

    run("Confirm in wallet…", async () => {
      // Students reject requests signed under an old policy version.
      const latest = await chain().getPolicy(job.jobId);
      if (latest?.version !== job.version) {
        await queryClient.invalidateQueries({ queryKey: ["jobs"] });
        throw new Error("The job policy has changed. Review the new version and try again.");
      }
      const request = await signRequest(address, {
        jobId: job.jobId,
        policyVersion: job.version,
        requested: requestedClaims,
        expiresAt: nowSeconds() + EXPIRY_SECONDS[requestExpiry],
      });
      const id = await shareRequest(request);
      const item: SentRequest = { id, jobTitle: job.title, createdAt: nowSeconds(), request: toWire(request) };
      updateSent((saved) => [item, ...saved]);
      setShowNewRequest(false);
      setRequestedClaims(["degree_cs", "gpa_gte_7"]);
      setActiveTab("requests");
      setSharingRequest({
        id,
        candidate: "Candidate",
        job: job.title,
        requested: request.requested,
        status: "Waiting",
        created: formatDate(item.createdAt),
        expiresAt: new Date(request.expiresAt * 1000).toISOString(),
      });
    });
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
            {!isConnected
              ? "Connect your wallet"
              : isLoadingData
                ? "Checking permissions…"
                : loadError
                  ? "Could not read the registry"
                  : "Not authorized"}
          </h2>

          <p>
            {!isConnected
              ? "Connect your wallet to check your company or recruiter permissions."
              : isLoadingData
                ? "Reading the registry on Base Sepolia…"
                : loadError
                  ? errorMessage(loadError)
                  : "This wallet is not a registered company or an authorized recruiter."}
          </p>

          {!isConnected && (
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
            <div className="company-error">{errorMessage(connectionError)}</div>
          )}

          {isConnected && !isLoadingData && (
            <button type="button" onClick={disconnect} className="company-wallet-action">
              Disconnect
            </button>
          )}
        </div>
      ) : (
        <>
          {/* SIDEBAR */}
          <aside className="company-sidebar">
        <Link href="/" className="company-brand">
          <span className="company-brand-icon">◇</span>
          ProofPair
        </Link>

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
                  {canViewDashboard
                    ? companyName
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
                Please switch your wallet to Base Sepolia.{" "}
                <button type="button" onClick={() => switchChain.mutate({ chainId: CHAIN_ID })}>
                  Switch network
                </button>
              </div>
            )}
            {connectionError && (
              <div className="company-error">{errorMessage(connectionError)}</div>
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
              {companyName}
              <strong>{statusLabel}</strong>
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
              {isCompany && activeTab !== "requests" && (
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
                        onClick={() => setOpenJobId(job.id)}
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
          <div className="company-modal" role="dialog" aria-modal="true">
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
                    You can only publish a new version. Unanswered requests
                    then stop working and must be sent again.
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
                <button type="submit" className="company-confirm" disabled={!!busy}>
                  {busy || "♧ Lock policy & publish"}
                </button>
              </div>

              <p className="company-demo-note">
                This sends a transaction from the company wallet. A locked
                policy can only change by publishing a new version.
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
          <div className="company-modal" role="dialog" aria-modal="true">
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
                  {requestJobs.map((job) => (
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
                <button type="submit" className="company-confirm" disabled={!!busy}>
                  {busy || "Sign & create request →"}
                </button>
              </div>

              <p className="company-demo-note">
                Signing is free. The candidate checks your authorization
                onchain before seeing the request.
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

            <code>{`${window.location.origin}/student/request/${sharingRequest.id}`}</code>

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
      {(() => {
        const result = sent.find((item) => item.id === selectedRequest?.id);
        return (
          result?.answer &&
          !("declined" in result.answer) && (
            <ResultModal
              key={result.id}
              proof={result.answer}
              request={result.request}
              onClose={() => setSelectedRequest(null)}
            />
          )
        );
      })()}

      {(() => {
        const job = chainJobs.find((item) => Number(item.jobId) === openJobId);
        return (
          job && (
            <JobModal
              key={job.version}
              job={job}
              onClose={() => setOpenJobId(null)}
              onChanged={async (message, hash) => {
                notify(message, hash);
                await queryClient.invalidateQueries({ queryKey: ["jobs"] });
              }}
            />
          )
        );
      })()}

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
