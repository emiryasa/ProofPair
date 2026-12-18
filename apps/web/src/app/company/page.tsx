
"use client";

import { useMemo, useState } from "react";
import "./company.css";

type Tab = "overview" | "jobs" | "requests";

type Job = {
  id: number;
  title: string;
  description: string;
  version: number;
  locked: boolean;
  recruiters: number;
  claims: string[];
};

type VerificationRequest = {
  id: string;
  candidate: string;
  job: string;
  requested: string[];
  status: "Waiting" | "Proof received" | "Declined" | "Expired";
  created: string;
};

const claimOptions = [
  { key: "degree_cs", label: "Computer Science degree" },
  { key: "gpa_gte_7", label: "GPA ≥ 7.0" },
  { key: "gpa_gte_8", label: "GPA ≥ 8.0" },
  { key: "grad_year_2025_2026", label: "Graduated 2025–2026" },
  { key: "active_student", label: "Active student" },
  { key: "full_transcript", label: "Full academic transcript" },
  { key: "exact_gpa", label: "Exact GPA" },
  { key: "date_of_birth", label: "Date of birth" },
  { key: "home_address", label: "Home address" },
];

const initialJobs: Job[] = [
  {
    id: 1,
    title: "Junior Frontend Developer",
    description: "Build modern web applications using React and TypeScript.",
    version: 1,
    locked: true,
    recruiters: 3,
    claims: ["degree_cs", "gpa_gte_7", "grad_year_2025_2026"],
  },
  {
    id: 2,
    title: "Data Intern",
    description: "Work on data analysis, SQL and machine learning projects.",
    version: 1,
    locked: true,
    recruiters: 2,
    claims: ["degree_cs", "gpa_gte_8"],
  },
];

const initialRequests: VerificationRequest[] = [
  {
    id: "REQ-2026-001",
    candidate: "Candidate A",
    job: "Junior Frontend Developer",
    requested: ["degree_cs", "gpa_gte_7"],
    status: "Proof received",
    created: "18 Dec 2026",
  },
  {
    id: "REQ-2026-002",
    candidate: "Candidate B",
    job: "Data Intern",
    requested: ["degree_cs", "gpa_gte_8"],
    status: "Waiting",
    created: "18 Dec 2026",
  },
  {
    id: "REQ-2026-003",
    candidate: "Candidate C",
    job: "Junior Frontend Developer",
    requested: ["full_transcript", "gpa_gte_7"],
    status: "Waiting",
    created: "17 Dec 2026",
  },
];

export default function CompanyPage() {
  const [activeTab, setActiveTab] = useState<Tab>("overview");
  const [jobs, setJobs] = useState<Job[]>(initialJobs);
  const [requests, setRequests] =
    useState<VerificationRequest[]>(initialRequests);

  const [showCreateJob, setShowCreateJob] = useState(false);
  const [showNewRequest, setShowNewRequest] = useState(false);
  const [selectedRequest, setSelectedRequest] =
    useState<VerificationRequest | null>(null);

  const [jobTitle, setJobTitle] = useState("");
  const [jobDescription, setJobDescription] = useState("");
  const [selectedClaims, setSelectedClaims] = useState<string[]>([
    "degree_cs",
    "gpa_gte_7",
  ]);

  const [selectedJob, setSelectedJob] = useState("1");
  const [requestedClaims, setRequestedClaims] = useState<string[]>([
    "degree_cs",
    "gpa_gte_7",
  ]);

  const [search, setSearch] = useState("");
  const [error, setError] = useState("");
  const [toast, setToast] = useState("");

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

  const getClaimLabel = (key: string) =>
    claimOptions.find((claim) => claim.key === key)?.label ?? key;

  const notify = (message: string) => {
    setToast(message);
    window.setTimeout(() => setToast(""), 3000);
  };

  const toggleClaim = (
    key: string,
    current: string[],
    setter: (value: string[]) => void
  ) => {
    setter(
      current.includes(key)
        ? current.filter((item) => item !== key)
        : [...current, key]
    );
  };

  const createJob = (e: React.FormEvent<HTMLFormElement>) => {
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

    const job: Job = {
      id: Date.now(),
      title: jobTitle.trim(),
      description: jobDescription.trim(),
      version: 1,
      locked: true,
      recruiters: 0,
      claims: selectedClaims,
    };

    setJobs((previous) => [job, ...previous]);
    setShowCreateJob(false);
    setJobTitle("");
    setJobDescription("");
    setSelectedClaims(["degree_cs", "gpa_gte_7"]);
    setActiveTab("jobs");
    notify("Job policy preview created.");
  };

  const createRequest = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();

    if (requestedClaims.length === 0) {
      setError("Select at least one requested item.");
      return;
    }

    const job = jobs.find((item) => item.id === Number(selectedJob));

    if (!job) return;

    const request: VerificationRequest = {
      id: `REQ-${Date.now().toString().slice(-8)}`,
      candidate: "New candidate",
      job: job.title,
      requested: requestedClaims,
      status: "Waiting",
      created: new Date().toLocaleDateString("en-GB"),
    };

    setRequests((previous) => [request, ...previous]);
    setShowNewRequest(false);
    setError("");
    setRequestedClaims(["degree_cs", "gpa_gte_7"]);
    setActiveTab("requests");
    notify("Verification request preview created.");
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

  return (
    <main className="company-dashboard">
      {/* SIDEBAR */}
      <aside className="company-sidebar">
        <a href="/" className="company-brand">
          <span className="company-brand-icon">◇</span>
          ProofPair
        </a>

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
              <strong>Nova Technologies</strong>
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
              <span /> Demo preview · Wallet integration pending
            </div>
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
              <strong>Demo preview</strong>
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
                        onClick={() =>
                          notify(
                            "Job detail page will be connected during integration."
                          )
                        }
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
                  {claimOptions.slice(0, 5).map((claim) => (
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
              <label className="company-field">
                Select job <span>*</span>
                <select
                  value={selectedJob}
                  onChange={(e) => setSelectedJob(e.target.value)}
                >
                  {jobs.map((job) => (
                    <option value={job.id} key={job.id}>
                      {job.title}
                    </option>
                  ))}
                </select>
              </label>

              <div className="company-field">
                <div className="company-field-heading">
                  <label>Requested items</label>
                  <span>{requestedClaims.length} selected</span>
                </div>

                <div className="company-checkbox-list">
                  {claimOptions.map((claim) => {
                    const job = jobs.find(
                      (item) => item.id === Number(selectedJob)
                    );
                    const outside = !job?.claims.includes(claim.key);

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
    </main>
  );
}
