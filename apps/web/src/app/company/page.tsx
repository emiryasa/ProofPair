
"use client";

import { CLAIM_KEYS, type ClaimKey, type RequestedItem } from "@proofpair/core";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useState } from "react";
import type { Hex } from "viem";
import { useConnection } from "wagmi";
import { ConnectWallet } from "@/components/connect-wallet";
import { QrShare } from "@/components/qr-share";
import { useToast } from "@/components/toast";
import {
  createJob as createJobOnchain,
  getAnswer,
  shareRequest,
  signRequest,
  toWire,
  type Answer,
  type WireRequest,
} from "@/lib/api";
import { REQUESTED_ITEMS, itemLabel } from "@/lib/claims";
import { errorMessage, formatDate, nowSeconds } from "@/lib/format";
import { useAction, useIssuer, useStoredList } from "@/lib/hooks";
import { ClaimCheckboxes } from "./claim-checkboxes";
import { JobModal } from "./job-modal";
import { Modal } from "./modal";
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

const DEFAULT_CLAIMS: ClaimKey[] = ["degree_cs", "gpa_gte_7"];
/** How long the relay keeps an answer. */
const ANSWER_TTL = 24 * 60 * 60;

const EXPIRY_OPTIONS = [
  { seconds: 15 * 60, label: "15 minutes" },
  { seconds: 60 * 60, label: "1 hour" },
  // A minute of slack, so signing does not push it over the relay's 24 hour limit.
  { seconds: 24 * 60 * 60 - 60, label: "24 hours" },
];

function requestStatus({ answer, request }: SentRequest) {
  if (answer) return "declined" in answer ? "Declined" : "Proof received";
  return request.expiresAt > nowSeconds() ? "Waiting" : "Expired";
}

export default function CompanyPage() {
  const { address } = useConnection();
  const queryClient = useQueryClient();
  const issuer = useIssuer(address);
  const isCompany = issuer.data?.registered === true && issuer.data.kind === "company";
  const jobsQuery = useJobs(address);
  const jobs = jobsQuery.data ?? [];
  const authorizedJobs = jobs.filter((job) => job.authorized);

  const [activeTab, setActiveTab] = useState<Tab>("overview");
  const [requests, updateRequests] = useStoredList<SentRequest>(`pp.company.requests.${address}`);
  const [descriptions, updateDescriptions] = useStoredList<{ title: string; text: string }>(
    `pp.company.descriptions.${address}`
  );

  const [showCreateJob, setShowCreateJob] = useState(false);
  const [showNewRequest, setShowNewRequest] = useState(false);
  const [createdRequestId, setCreatedRequestId] = useState("");
  const [openResultId, setOpenResultId] = useState("");
  const [openJobId, setOpenJobId] = useState<bigint | null>(null);

  const [jobTitle, setJobTitle] = useState("");
  const [jobDescription, setJobDescription] = useState("");
  const [selectedClaims, setSelectedClaims] = useState<ClaimKey[]>(DEFAULT_CLAIMS);

  const [selectedJob, setSelectedJob] = useState("");
  const [requestedItems, setRequestedItems] = useState<RequestedItem[]>(DEFAULT_CLAIMS);
  const [expiresIn, setExpiresIn] = useState(EXPIRY_OPTIONS[1].seconds);

  const [search, setSearch] = useState("");
  const { busy, error, setError, run } = useAction();
  const { toast, notify } = useToast();

  // Ask the relay for answers while a request is open.
  const unanswered = requests.filter((r) => !r.answer && r.request.expiresAt + ANSWER_TTL > nowSeconds());
  const waitingCount = requests.filter((r) => requestStatus(r) === "Waiting").length;
  useQuery({
    queryKey: ["answers", unanswered.map((r) => r.id)],
    enabled: unanswered.length > 0,
    refetchInterval: waitingCount > 0 ? 5000 : false,
    queryFn: async () => {
      const answers = await Promise.all(unanswered.map((r) => getAnswer(r.id)));
      const byId = new Map(unanswered.map((r, i) => [r.id, answers[i]]));
      if (answers.some(Boolean)) {
        updateRequests((saved) => saved.map((r) => ({ ...r, answer: r.answer ?? byId.get(r.id) ?? undefined })));
      }
      return answers;
    },
  });

  const totalRecruiters = new Set(
    jobs.flatMap((job) => job.recruiters.filter((r) => r.active).map((r) => r.address))
  ).size;
  const descriptionOf = (title: string) => descriptions.find((d) => d.title === title)?.text ?? "";
  const activeRecruiters = (job: (typeof jobs)[number]) => job.recruiters.filter((r) => r.active).length;

  const matches = (text: string) => text.toLowerCase().includes(search.toLowerCase());
  const filteredJobs = jobs.filter((job) => matches(`${job.title} ${descriptionOf(job.title)}`));
  const filteredRequests = requests.filter((r) => matches(`${r.id} ${r.jobTitle}`));

  const requestJob = authorizedJobs.find((job) => job.jobId.toString() === selectedJob) ?? authorizedJobs[0];
  const openJob = jobs.find((job) => job.jobId === openJobId);
  const openResult = requests.find((r) => r.id === openResultId);

  const createJob = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const title = jobTitle.trim();
    if (!title) return setError("Please enter a job title.");
    if (selectedClaims.length === 0) return setError("Select at least one job requirement.");

    run("Confirm in wallet…", async (setLabel) => {
      let hash: Hex | undefined;
      await createJobOnchain(title, selectedClaims, (sent) => {
        hash = sent;
        setLabel("Waiting for confirmation…");
      });
      const text = jobDescription.trim();
      if (text) updateDescriptions((saved) => [{ title, text }, ...saved]);
      setShowCreateJob(false);
      setJobTitle("");
      setJobDescription("");
      setSelectedClaims(DEFAULT_CLAIMS);
      setActiveTab("jobs");
      notify("Job policy locked and published.", hash);
      await queryClient.invalidateQueries({ queryKey: ["jobs"] });
    });
  };

  const createRequest = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!address || !requestJob) return;
    if (requestedItems.length === 0) return setError("Select at least one requested item.");

    run("Confirm in wallet…", async () => {
      const request = await signRequest(address, {
        jobId: requestJob.jobId,
        policyVersion: requestJob.version,
        requested: requestedItems,
        expiresAt: nowSeconds() + expiresIn,
      });
      const id = await shareRequest(request);
      updateRequests((saved) => [
        { id, jobTitle: requestJob.title, createdAt: nowSeconds(), request: toWire(request) },
        ...saved,
      ]);
      setCreatedRequestId(id);
      setRequestedItems(DEFAULT_CLAIMS);
      setActiveTab("requests");
    });
  };

  const closeNewRequest = () => {
    setShowNewRequest(false);
    setCreatedRequestId("");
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

  const companyName = issuer.data?.registered ? issuer.data.name : "Company / Recruiter";
  const statusLabel = !address
    ? "Wallet not connected"
    : issuer.isError
      ? "Could not read the registry"
      : issuer.isPending || jobsQuery.isPending
        ? "Checking…"
        : isCompany
          ? "Registered company ✓"
          : authorizedJobs.length > 0
            ? `Authorized recruiter for ${authorizedJobs.length} jobs`
            : "Not registered";

  // Covers a missing wallet, loading, read errors and wallets without any role.
  const blocker = !address
    ? "Connect a company or recruiter wallet to continue"
    : issuer.error || jobsQuery.error
      ? errorMessage(issuer.error ?? jobsQuery.error)
      : issuer.isPending || jobsQuery.isPending
        ? "Reading the registry…"
        : !isCompany && jobs.length === 0
          ? "This wallet is not a registered company or an authorized recruiter."
          : "";

  return (
    <main className="company-dashboard">
      {/* SIDEBAR */}
      <aside className="company-sidebar">
        <Link href="/" className="company-brand">
          <span className="company-brand-icon">◇</span>
          ProofPair
        </Link>

        <div className="company-side-label">WORKSPACE</div>

        {[
          { id: "overview", icon: "◫", label: "Overview" },
          { id: "jobs", icon: "▤", label: "Job policies" },
          { id: "requests", icon: "⇄", label: "Verification requests" },
        ].map((item) => (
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
                {waitingCount}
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
            <div className="company-avatar">{companyName.charAt(0)}</div>
            <div>
              <strong>{companyName}</strong>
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
            <ConnectWallet />
          </div>
        </header>

        <div className="company-content">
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
              Company status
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
                <span>Locked versions</span>
                <span className="company-stat-icon green">♧</span>
              </div>
              <strong>{jobs.reduce((total, job) => total + job.version, 0)}</strong>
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
                {waitingCount}
              </strong>
              <p>Awaiting candidate response</p>
            </div>
          </section>

          {blocker ? (
            <div className="company-empty">
              <span>♧</span>
              <h3>{blocker}</h3>
            </div>
          ) : (
            <>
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
              {activeTab !== "requests" && isCompany && (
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
                  disabled={authorizedJobs.length === 0}
                  title={authorizedJobs.length === 0 ? "This wallet is not an authorized recruiter for any job" : undefined}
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
                      <div className="company-mini-job" key={job.jobId.toString()}>
                        <div className="company-job-icon">▤</div>
                        <div className="company-mini-job-info">
                          <strong>{job.title}</strong>
                          <p>
                            v{job.version} · {activeRecruiters(job)} active recruiters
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
                          {request.jobTitle.charAt(0)}
                        </div>
                        <div className="company-mini-request-info">
                          <strong>{request.jobTitle}</strong>
                          <p>{formatDate(request.createdAt)}</p>
                        </div>
                        <span
                          className={`company-status ${statusClass(requestStatus(request))}`}
                        >
                          {requestStatus(request)}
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
                  <article className="company-job-card" key={job.jobId.toString()}>
                    <div className="company-job-card-top">
                      <div className="company-job-icon large">▤</div>
                      <span className="company-locked-badge">
                        ♧ Policy locked
                      </span>
                    </div>

                    <h3>{job.title}</h3>
                    <p className="company-job-description">
                      {descriptionOf(job.title) || "No description provided."}
                    </p>

                    <div className="company-job-meta">
                      <span>Version {job.version}</span>
                      <span>{activeRecruiters(job)} active recruiters</span>
                    </div>

                    <div className="company-job-divider" />

                    <div className="company-allowed-title">
                      ALLOWED ELIGIBILITY CLAIMS
                    </div>

                    <div className="company-claim-chips">
                      {job.allowedClaims.map((claim) => (
                        <span key={claim}>
                          ✓ {itemLabel(claim)}
                        </span>
                      ))}
                    </div>

                    <div className="company-job-footer">
                      <span className="company-locked-text">
                        <span /> Immutable policy · v{job.version}
                      </span>
                      <button
                        onClick={() => setOpenJobId(job.jobId)}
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
                      <th>JOB</th>
                      <th>REQUESTED</th>
                      <th>CREATED</th>
                      <th>STATUS</th>
                      <th>ACTION</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredRequests.map((request) => (
                      <tr key={request.id}>
                        <td>
                          <code>{request.id.slice(0, 8)}</code>
                        </td>
                        <td>
                          <strong>{request.jobTitle}</strong>
                        </td>
                        <td>
                          <span
                            className="company-claim-count"
                            title={request.request.requested.map(itemLabel).join(", ")}
                          >
                            {request.request.requested.length} items
                          </span>
                        </td>
                        <td>{formatDate(request.createdAt)}</td>
                        <td>
                          <span
                            className={`company-status ${statusClass(requestStatus(request))}`}
                          >
                            {requestStatus(request)}
                          </span>
                        </td>
                        <td>
                          {requestStatus(request) === "Proof received" ? (
                            <button
                              className="company-view-button"
                              onClick={() => setOpenResultId(request.id)}
                            >
                              View result →
                            </button>
                          ) : (
                            <span className="company-waiting-action">
                              {requestStatus(request) === "Waiting"
                                ? "Awaiting proof"
                                : "Closed"}
                            </span>
                          )}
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

            </>
          )}

          <footer className="company-footer">
            <span>ProofPair · Company & Recruiter Console</span>
            <span>Privacy first. Verify with confidence.</span>
          </footer>
        </div>
      </div>

      {/* CREATE JOB MODAL */}
      {showCreateJob && (
        <Modal
          overline="JOB MANAGEMENT"
          title="Create a job policy"
          text="Define exactly what candidates need to prove for this role."
          onClose={() => setShowCreateJob(false)}
        >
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
                <small>Optional. Stored in this browser only.</small>
              </label>

              <div className="company-field">
                <div className="company-field-heading">
                  <label>Eligibility requirements *</label>
                  <span>{selectedClaims.length} selected</span>
                </div>

                <ClaimCheckboxes items={CLAIM_KEYS} selected={selectedClaims} onChange={setSelectedClaims} />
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

              {error && <div className="company-error" role="alert">{error}</div>}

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

            </form>
        </Modal>
      )}

      {/* NEW REQUEST MODAL */}
      {showNewRequest && createdRequestId && (
        <Modal
          overline="CANDIDATE VERIFICATION"
          title="Request signed"
          text="Show this code to the candidate. The answer appears in the request list."
          onClose={closeNewRequest}
        >
          <QrShare path={`/student/request/${createdRequestId}`} title="Verification request link" />
        </Modal>
      )}
      {showNewRequest && !createdRequestId && (
        <Modal
          overline="CANDIDATE VERIFICATION"
          title="New verification request"
          text="Choose a job and specify what proof to request."
          onClose={closeNewRequest}
        >
            <form onSubmit={createRequest}>
              <label className="company-field">
                Select job <span>*</span>
                <select
                  value={requestJob?.jobId.toString()}
                  onChange={(e) => setSelectedJob(e.target.value)}
                >
                  {authorizedJobs.map((job) => (
                    <option value={job.jobId.toString()} key={job.jobId.toString()}>
                      {job.title}
                    </option>
                  ))}
                </select>
              </label>

              <label className="company-field">
                Request expires in
                <select value={expiresIn} onChange={(e) => setExpiresIn(Number(e.target.value))}>
                  {EXPIRY_OPTIONS.map((option) => (
                    <option value={option.seconds} key={option.seconds}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </label>

              <div className="company-field">
                <div className="company-field-heading">
                  <label>Requested items</label>
                  <span>{requestedItems.length} selected</span>
                </div>

                <ClaimCheckboxes
                  items={REQUESTED_ITEMS}
                  selected={requestedItems}
                  onChange={setRequestedItems}
                  allowed={requestJob?.allowedClaims ?? []}
                />
              </div>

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

              {error && <div className="company-error" role="alert">{error}</div>}

              <div className="company-modal-actions">
                <button
                  type="button"
                  className="company-cancel"
                  onClick={closeNewRequest}
                >
                  Cancel
                </button>
                <button type="submit" className="company-confirm" disabled={!!busy}>
                  {busy || "Sign & create request →"}
                </button>
              </div>

            </form>
        </Modal>
      )}

      {openJob && (
        <JobModal
          key={openJob.version}
          job={openJob}
          onClose={() => setOpenJobId(null)}
          onChanged={async (message, hash) => {
            notify(message, hash);
            await queryClient.invalidateQueries({ queryKey: ["jobs"] });
          }}
        />
      )}

      {openResult?.answer && !("declined" in openResult.answer) && (
        <ResultModal
          key={openResult.id}
          proof={openResult.answer}
          request={openResult.request}
          onClose={() => setOpenResultId("")}
        />
      )}

      {toast}
    </main>
  );
}
