
"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  initializeStudentWallet,
  isStudentWalletInitialized,
} from "@/lib/student/wallet";
import {
  getStudentCredentials,
  getPendingRequests,
  getStudentHistory,
  saveStudentCredential,
} from "@/lib/student/storage";
import { checkCredential, studentApi } from "@/lib/student/api-adapter";
import type { PendingRequest, PrivacyReceipt, StoredCredential } from "@/lib/student/models";
import { parseCredential } from "@/lib/api";
import { itemLabel } from "@/lib/claims";
import QrScanner from "@/lib/student/components/QrScanner";
import "./student.css";

type Tab = "overview" | "credentials" | "requests" | "history";

type CredentialView = {
  id: string;
  title: string;
  issuer: string;
  degree: string;
  issued: string;
  status: "Active" | "Revoked" | "Unknown";
  reference: string;
};

type Request = {
  id: string;
  company: string;
  recruiter: string;
  role: string;
  date: string;
  claims: string[];
  status: "Pending" | "Approved" | "Declined" | "Expired";
  expiresAt: number;
};

const claimOptions = [
  { key: "degree_cs", label: "Computer Science degree", sensitive: false },
  { key: "gpa_gte_7", label: "GPA ≥ 7.0", sensitive: false },
  { key: "gpa_gte_8", label: "GPA ≥ 8.0", sensitive: false },
  { key: "active_student", label: "Active student", sensitive: false },
  { key: "grad_year_2025_2026", label: "Graduation year 2025–2026", sensitive: false },
  { key: "exact_gpa", label: "Exact GPA", sensitive: true },
  { key: "full_transcript", label: "Full academic transcript", sensitive: true },
  { key: "date_of_birth", label: "Date of birth", sensitive: true },
  { key: "home_address", label: "Home address", sensitive: true },
];

/** Requests reach the student as a link, so only the ones opened in this browser are listed. */
function pendingToRequest(pending: PendingRequest): Request {
  return {
    id: pending.id,
    company: pending.companyName,
    recruiter: "Verified",
    role: pending.jobTitle,
    date: formatDay(pending.openedAt),
    claims: pending.requested,
    status: "Pending",
    expiresAt: pending.expiresAt,
  };
}

const formatDay = (ms: number) =>
  new Date(ms).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });

/** Turns a Privacy History receipt into a row of the request lists. */
function receiptToRequest(receipt: PrivacyReceipt): Request {
  return {
    id: receipt.requestId,
    company: receipt.companyName,
    recruiter: "Verified recruiter",
    role: receipt.jobTitle,
    date: formatDay(receipt.sharedAt),
    claims: receipt.sharedClaims,
    status: receipt.sharedClaims.length > 0 ? "Approved" : "Declined",
    expiresAt: receipt.sharedAt,
  };
}

const describeClaims = (stored: StoredCredential) =>
  stored.credential.claims
    .filter((claim) => claim.value)
    .map((claim) => itemLabel(claim.key))
    .join(", ") || "Academic credential";

export default function StudentPage() {
  const router = useRouter();

  const [activeTab, setActiveTab] = useState<Tab>("overview");

  const [credentials, setCredentials] = useState<CredentialView[]>([]);
  const [credentialsLoading, setCredentialsLoading] = useState(true);
  const [credentialError, setCredentialError] = useState("");
  const [history, setHistory] = useState<Request[]>([]);
  const [requests, setRequests] = useState<Request[]>([]);
  const [search, setSearch] = useState("");
  const [toast, setToast] = useState("");

  const [walletReady, setWalletReady] = useState<boolean | null>(null);
  const [walletCreating, setWalletCreating] = useState(false);
  const [walletError, setWalletError] = useState("");

  const [showImportDialog, setShowImportDialog] = useState(false);
  const [importLink, setImportLink] = useState("");
  const [importError, setImportError] = useState("");
  const [showQrScanner, setShowQrScanner] = useState(false);

  useEffect(() => {
    let mounted = true;

    async function checkWallet() {
      try {
        const initialized = await isStudentWalletInitialized();

        if (mounted) {
          setWalletReady(initialized);
        }
      } catch {
        if (mounted) {
          setWalletError("Unable to access your local wallet.");
          setWalletReady(false);
        }
      }
    }

    void checkWallet();

    return () => {
      mounted = false;
    };
  }, []);

  const handleGetStarted = async () => {
    setWalletCreating(true);
    setWalletError("");

    try {
      await initializeStudentWallet();
      setWalletReady(true);
    } catch (error) {
      setWalletError(
        error instanceof Error
          ? error.message
          : "Wallet initialization failed."
      );
    } finally {
      setWalletCreating(false);
    }
  };

  const openImportDialog = () => {
    setImportError("");
    setImportLink("");
    setShowImportDialog(true);
  };

  const handleQrScan = useCallback(
    (url: string) => {
      setShowQrScanner(false);
      setShowImportDialog(false);
      router.push(url);
    },
    [router]
  );

  const openQrScanner = () => {
    setImportError("");
    setShowImportDialog(false);
    setShowQrScanner(true);
  };

  const closeQrScanner = () => {
    setShowQrScanner(false);
  };

  const handlePasteLink = () => {
    setImportError("");

    try {
      const parsedUrl = new URL(importLink.trim());
      if (
        parsedUrl.origin === window.location.origin &&
        /^\/student\/request\/[^/]+$/.test(parsedUrl.pathname)
      ) {
        setShowImportDialog(false);
        router.push(parsedUrl.pathname);
        return;
      }

      if (parsedUrl.origin !== window.location.origin) {
        setImportError("Please enter a valid ProofPair import link.");
        return;
      }

      const match = parsedUrl.pathname.match(
        /^\/student\/import\/([^/]+)$/
      );

      if (!match) {
        setImportError("This link is not a valid credential import link.");
        return;
      }

      setShowImportDialog(false);
      router.push(match[0]);
    } catch {
      setImportError("Enter a valid credential import URL.");
    }
  };

  const handleCredentialFile = async (
    event: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = event.target.files?.[0];

    if (!file) return;

    setImportError("");

    try {
      if (!file.name.toLowerCase().endsWith(".json")) {
        throw new Error("Please select a JSON file.");
      }

      if (file.size > 1024 * 1024) {
        throw new Error("Credential file must be smaller than 1 MB.");
      }

      const parsed = parseCredential(JSON.parse(await file.text()));
      await saveStudentCredential(await checkCredential(parsed));
      await loadCredentials();

      setShowImportDialog(false);
      notify("Credential saved.");
    } catch (error) {
      setImportError(
        error instanceof Error
          ? error.message
          : "Unable to import credential."
      );
    } finally {
      event.target.value = "";
    }
  };

  const loadCredentials = useCallback(async () => {
    setCredentialsLoading(true);
    setCredentialError("");
    try {
      const storedCredentials = await getStudentCredentials();
      setCredentials(
        await Promise.all(
          storedCredentials.map(async (stored: StoredCredential) => {
            let status: CredentialView["status"] = "Unknown";
            try {
              status = (await studentApi.isRevoked(stored)) ? "Revoked" : "Active";
            } catch {
              // The chain could not be read; show it as unknown rather than valid.
            }
            return {
              id: stored.id,
              title: "Academic Credential",
              issuer: stored.universityName,
              degree: describeClaims(stored),
              issued: new Date(stored.issuedAt).toLocaleDateString(),
              status,
              reference: stored.credential.statusId,
            };
          })
        )
      );
      setHistory((await getStudentHistory()).map(receiptToRequest));
      setRequests((await getPendingRequests()).map(pendingToRequest));
    } catch {
      setCredentialError("Unable to load credentials from your local wallet.");
    } finally {
      setCredentialsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadCredentials();
  }, [loadCredentials]);

  const isRequestExpired = (request: Request) =>
    request.status === "Pending" && Date.now() >= request.expiresAt;

  const activeCredentials = credentials.filter(
    (credential) => credential.status === "Active"
  ).length;

  const pendingRequests = requests.filter(
    (request) =>
      request.status === "Pending" && !isRequestExpired(request)
  ).length;

  const approvedShares = history.filter(
    (request) => request.status === "Approved"
  ).length;

  const getClaim = (key: string) =>
    claimOptions.find((claim) => claim.key === key);

  const getClaimLabel = (key: string) =>
    getClaim(key)?.label ?? key;

  const isSensitive = (key: string) =>
    getClaim(key)?.sensitive ?? true;

  const filteredCredentials = useMemo(
    () =>
      credentials.filter((credential) =>
        `${credential.title} ${credential.issuer} ${credential.id}`
          .toLowerCase()
          .includes(search.toLowerCase())
      ),
    [credentials, search]
  );

  const filteredRequests = useMemo(
    () =>
      requests.filter((request) =>
        `${request.id} ${request.company} ${request.role}`
          .toLowerCase()
          .includes(search.toLowerCase())
      ),
    [requests, search]
  );

  const filteredHistory = useMemo(
    () =>
      history.filter((request) =>
        `${request.id} ${request.company} ${request.role}`
          .toLowerCase()
          .includes(search.toLowerCase())
      ),
    [history, search]
  );

  const notify = (message: string) => {
    setToast(message);
    window.setTimeout(() => setToast(""), 3000);
  };

  const statusClass = (status: string) => {
    switch (status) {
      case "Active":
      case "Approved":
        return "student-status-active";
      case "Pending":
      case "Unknown":
        return "student-status-pending";
      case "Expired":
        return "student-status-declined";
      case "Declined":
      case "Revoked":
        return "student-status-declined";
      default:
        return "";
    }
  };

  const requestCount = (request: Request) =>
    request.claims.length;

  return (
    <main className="student-dashboard">

      {/* SIDEBAR */}
      <aside className="student-sidebar">
        <Link href="/" className="student-brand">
          <span className="student-brand-icon">◇</span>
          ProofPair
        </Link>

        <div className="student-side-label">STUDENT WORKSPACE</div>

        {[
          { id: "overview", icon: "◫", label: "Overview" },
          { id: "credentials", icon: "▤", label: "My Credentials" },
          { id: "requests", icon: "⇄", label: "Verification Requests" },
          { id: "history", icon: "◷", label: "Sharing History" },
        ].map((item) => (
          <button
            key={item.id}
            className={`student-side-link ${
              activeTab === item.id ? "selected" : ""
            }`}
            onClick={() => {
              setActiveTab(item.id as Tab);
              setSearch("");
            }}
          >
            <span>{item.icon}</span>
            {item.label}

            {item.id === "requests" && pendingRequests > 0 && (
              <span className="student-nav-count">
                {pendingRequests}
              </span>
            )}
          </button>
        ))}

        <div className="student-sidebar-bottom">
          <div className="student-privacy-card">
            <span className="student-privacy-icon">♧</span>
            <strong>Your data. Your control.</strong>
            <p>
              No academic information is shared without your explicit
              consent.
            </p>
            <span className="student-security-status">
              ● Privacy firewall enabled
            </span>
          </div>

          <div className="student-profile">
            <div className="student-avatar">OP</div>
            <div>
              <strong>Student Account</strong>
              <p>Stored in this browser</p>
            </div>
            <span className="student-profile-menu">•••</span>
          </div>
        </div>
      </aside>

      {/* MAIN */}
      <div className="student-main">

        {/* TOP BAR */}
        <header className="student-topbar">
          <div className="student-breadcrumb">
            <span>Workspace</span>
            <span>/</span>
            <strong>Student Wallet</strong>
          </div>

          <div className="student-top-actions">
            <span className="student-testnet">
              <span /> Testnet demo · Base Sepolia
            </span>

            <div className="student-wallet">
              <span /> Local wallet · No account needed
            </div>
          </div>
        </header>

        <div className="student-content">

          {/* PAGE HEADING */}
          <section className="student-heading">
            <div>
              <div className="student-overline">PERSONAL CREDENTIAL WALLET</div>
              <h1>Student Dashboard</h1>
              <p>
                Manage your academic credentials and control what recruiters
                can verify.
              </p>
            </div>

            <div className="student-privacy-badge">
              <span />
              Privacy Firewall
              <strong>Enabled</strong>
            </div>
          </section>

          {walletReady === false && (
            <section className="student-panel" style={{ marginBottom: 24 }}>
              <div className="student-panel-heading">
                <div>
                  <h3>Set up your private student wallet</h3>
                  <p>
                    Your wallet lives only in this browser. Clearing browser
                    data deletes it.
                  </p>
                </div>
                <span className="student-privacy-badge">
                  Local storage
                </span>
              </div>

              {walletError && (
                <p role="alert" className="student-demo-note">
                  {walletError}
                </p>
              )}

              <button
                className="student-approve-button"
                onClick={handleGetStarted}
                disabled={walletCreating}
              >
                {walletCreating ? "Creating wallet..." : "Get started →"}
              </button>
            </section>
          )}

          {/* STATS */}
          <section className="student-stats">

            <div className="student-stat-card">
              <div className="student-stat-top">
                <span>Total credentials</span>
                <span className="student-stat-icon purple">▤</span>
              </div>
              <strong>{credentials.length}</strong>
              <p>Stored in this browser</p>
            </div>

            <div className="student-stat-card">
              <div className="student-stat-top">
                <span>Active credentials</span>
                <span className="student-stat-icon green">✓</span>
              </div>
              <strong>{activeCredentials}</strong>
              <p>Not revoked by the university</p>
            </div>

            <div className="student-stat-card">
              <div className="student-stat-top">
                <span>Pending requests</span>
                <span className="student-stat-icon amber">◷</span>
              </div>
              <strong>{pendingRequests}</strong>
              <p>Awaiting your consent</p>
            </div>

            <div className="student-stat-card">
              <div className="student-stat-top">
                <span>Approved shares</span>
                <span className="student-stat-icon blue">⇄</span>
              </div>
              <strong>{approvedShares}</strong>
              <p>Previously approved requests</p>
            </div>
          </section>

          {/* QUICK PRIVACY CARD */}
          <section className="student-privacy-banner">
            <div className="student-banner-icon">♧</div>
            <div className="student-banner-content">
              <strong>Your academic data stays private.</strong>
              <p>
                Recruiters can request eligibility proofs, but you decide
                whether to share them. Your exact GPA, transcripts and personal
                details remain protected unless explicitly authorized.
              </p>
            </div>
            <span className="student-banner-status">PROTECTED</span>
          </section>

          {/* ACTION HEADER */}
          <section className="student-section-header">
            <div>
              <h2>
                {activeTab === "overview"
                  ? "Your wallet overview"
                  : activeTab === "credentials"
                    ? "My credentials"
                    : activeTab === "requests"
                      ? "Verification requests"
                      : "Sharing history"}
              </h2>

              <p>
                {activeTab === "overview"
                  ? "Your credentials and verification activity."
                  : activeTab === "credentials"
                    ? "Academic credentials issued by your university."
                    : activeTab === "requests"
                      ? "Review recruiter requests before sharing any information."
                      : "Review your previous consent decisions."}
              </p>
            </div>

            {activeTab !== "overview" && (
              <div className="student-search">
                <span>⌕</span>
                <input
                  placeholder="Search..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              </div>
            )}
          </section>

          {/* OVERVIEW */}
          {activeTab === "overview" && (
            <section className="student-overview-grid">

              <div className="student-panel">
                <div className="student-panel-heading">
                  <div>
                    <h3>My credentials</h3>
                    <p>Your latest academic credentials.</p>
                  </div>

                  <button onClick={() => setActiveTab("credentials")}>
                    View all →
                  </button>
                </div>

                {credentials.slice(0, 3).map((credential) => (
                  <div
                    className="student-mini-credential"
                    key={credential.id}
                  >
                    <div className="student-credential-icon">▤</div>

                    <div className="student-mini-info">
                      <strong>{credential.title}</strong>
                      <p>{credential.issuer}</p>
                    </div>

                    <span className={`student-status ${statusClass(credential.status)}`}>
                      {credential.status}
                    </span>
                  </div>
                ))}
              </div>

              <div className="student-panel">
                <div className="student-panel-heading">
                  <div>
                    <h3>Incoming requests</h3>
                    <p>Recruiters requesting your proofs.</p>
                  </div>

                  <button onClick={() => setActiveTab("requests")}>
                    View all →
                  </button>
                </div>

                {requests.slice(0, 3).map((request) => (
                  <div className="student-mini-request" key={request.id}>
                    <div className="student-company-avatar">
                      {request.company.charAt(0)}
                    </div>

                    <div className="student-mini-info">
                      <strong>{request.company}</strong>
                      <p>{request.role}</p>
                    </div>

                    <span
                      className={`student-status ${statusClass(
                        isRequestExpired(request) ? "Expired" : request.status
                      )}`}
                    >
                      {isRequestExpired(request) ? "Expired" : request.status}
                    </span>
                  </div>
                ))}

                {requests.length === 0 && (
                  <div className="student-empty-small">
                    No pending verification requests.
                  </div>
                )}
              </div>

              <div className="student-panel student-firewall-panel">
                <div className="student-panel-heading">
                  <div>
                    <h3>Privacy Firewall</h3>
                    <p>Control your academic information.</p>
                  </div>
                  <span className="student-firewall-live">● ACTIVE</span>
                </div>

                <div className="student-firewall-item">
                  <span>✓</span>
                  <div>
                    <strong>Eligibility proofs</strong>
                    <p>Share only after your consent.</p>
                  </div>
                  <span className="student-allowed">Allowed</span>
                </div>

                <div className="student-firewall-item">
                  <span>✓</span>
                  <div>
                    <strong>Exact academic values</strong>
                    <p>Protected by default.</p>
                  </div>
                  <span className="student-blocked">Protected</span>
                </div>

                <div className="student-firewall-item">
                  <span>✓</span>
                  <div>
                    <strong>Full transcripts</strong>
                    <p>Never shared automatically.</p>
                  </div>
                  <span className="student-blocked">Protected</span>
                </div>
              </div>

              <div className="student-panel student-activity-panel">
                <div className="student-panel-heading">
                  <div>
                    <h3>Recent activity</h3>
                    <p>Your recent sharing decisions.</p>
                  </div>

                  <button onClick={() => router.push("/student/history")}>
                    History →
                  </button>
                </div>

                {history.slice(0, 3).map((item) => (
                  <div className="student-activity-item" key={item.id}>
                    <span
                      className={
                        item.status === "Approved"
                          ? "student-activity-check"
                          : "student-activity-cross"
                      }
                    >
                      {item.status === "Approved" ? "✓" : "×"}
                    </span>
                    <div>
                      <strong>{item.company}</strong>
                      <p>
                        {item.status} · {item.date}
                      </p>
                    </div>
                  </div>
                ))}

                {history.length === 0 && (
                  <div className="student-empty-small">
                    No sharing activity yet.
                  </div>
                )}
              </div>
            </section>
          )}

          {/* CREDENTIALS */}
          {activeTab === "credentials" && (
            <section className="student-list-panel">

              <div className="student-list-heading">
                <div>
                  <h3>Academic credential vault</h3>
                  <p>
                    Your university-issued credentials and their validity.
                  </p>
                </div>

                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 10,
                  }}
                >
                  <span className="student-vault-badge">
                    ♧ Private vault
                  </span>
                  <button
                    type="button"
                    className="student-approve-button"
                    onClick={openImportDialog}
                  >
                    + Import credential
                  </button>
                </div>
              </div>

              {credentialsLoading && (
                <div className="student-empty">
                  Loading your local credentials...
                </div>
              )}

              {credentialError && (
                <div className="student-empty" role="alert">
                  {credentialError}
                </div>
              )}

              {!credentialsLoading && credentials.length === 0 && (
                <div className="student-empty">
                  <span>▤</span>
                  <h3>No credentials yet</h3>
                  <p>Ask your university for one.</p>
                </div>
              )}

              <div
                className="student-credential-grid"
                style={{
                  display:
                    credentialsLoading || credentials.length === 0
                      ? "none"
                      : undefined,
                }}
              >
                {filteredCredentials.map((credential) => (
                  <article
                    className="student-credential-card"
                    key={credential.id}
                  >
                    <div className="student-card-top">
                      <div className="student-credential-icon large">▤</div>

                      <span className={`student-status ${statusClass(credential.status)}`}>
                        {credential.status}
                      </span>
                    </div>

                    <div className="student-card-label">
                      ACADEMIC CREDENTIAL
                    </div>

                    <h3>{credential.title}</h3>
                    <p>{credential.issuer}</p>

                    <div className="student-credential-details">
                      <div>
                        <span>Degree / Type</span>
                        <strong>{credential.degree}</strong>
                      </div>
                      <div>
                        <span>Issued on</span>
                        <strong>{credential.issued}</strong>
                      </div>
                      <div>
                        <span>Credential ID</span>
                        <strong>{credential.id}</strong>
                      </div>
                    </div>

                    <div className="student-card-footer">
                      <span>Reference: {credential.reference}</span>
                      <button
                        onClick={() =>
                          notify(`Credential ${credential.reference.slice(0, 10)}… · ${credential.degree}`)
                        }
                      >
                        Details →
                      </button>
                    </div>
                  </article>
                ))}
              </div>

              {filteredCredentials.length === 0 && (
                <div className="student-empty">
                  <span>▤</span>
                  <h3>No credentials found</h3>
                  <p>Try changing your search.</p>
                </div>
              )}
            </section>
          )}

          {/* REQUESTS */}
          {activeTab === "requests" && (
            <section className="student-list-panel">
              <div className="student-list-heading">
                <div>
                  <h3>Incoming verification requests</h3>
                  <p>
                    Check the recruiter and requested information before
                    approving.
                  </p>
                </div>
                <span className="student-request-count">
                  {pendingRequests} pending
                </span>
              </div>

              <div className="student-request-list">
                {filteredRequests.map((request) => (
                  <article className="student-request-card" key={request.id}>
                    <div className="student-request-top">
                      <div className="student-company-avatar large">
                        {request.company.charAt(0)}
                      </div>

                      <div className="student-request-company">
                        <h3>{request.company}</h3>
                        <p>{request.recruiter} · Recruiter</p>
                      </div>

                      <span
                        className={`student-status ${statusClass(
                          isRequestExpired(request)
                            ? "Expired"
                            : request.status
                        )}`}
                      >
                        {isRequestExpired(request)
                          ? "Expired"
                          : request.status}
                      </span>
                    </div>

                    <div className="student-request-meta">
                      <div>
                        <span>JOB POSITION</span>
                        <strong>{request.role}</strong>
                      </div>
                      <div>
                        <span>REQUEST ID</span>
                        <strong>{request.id}</strong>
                      </div>
                      <div>
                        <span>OPENED ON</span>
                        <strong>{request.date}</strong>
                      </div>
                    </div>

                    <div className="student-request-divider" />

                    <div className="student-request-claims-heading">
                      <strong>Information requested</strong>
                      <span>{requestCount(request)} claims</span>
                    </div>

                    <div className="student-request-claims">
                      {request.claims.map((claim) => (
                        <span
                          key={claim}
                          className={
                            isSensitive(claim)
                              ? "student-sensitive-claim"
                              : "student-normal-claim"
                          }
                        >
                          {isSensitive(claim) ? "⚠" : "✓"} {getClaimLabel(claim)}
                        </span>
                      ))}
                    </div>

                    <div className="student-request-footer">
                      <span>
                        <span className="student-security-dot" />
                        {isRequestExpired(request)
                          ? "This request has expired"
                          : "Your approval is required"}
                      </span>

                      <div>
                        <button
                          className="student-review-button"
                          onClick={() => router.push(`/student/request/${request.id}`)}
                        >
                          Review details
                        </button>

                        <button
                          className="student-approve-button"
                          disabled={isRequestExpired(request)}
                          onClick={() => router.push(`/student/request/${request.id}`)}
                        >
                          {isRequestExpired(request)
                            ? "Request expired"
                            : "Review & consent →"}
                        </button>
                      </div>
                    </div>
                  </article>
                ))}

                {filteredRequests.length === 0 && (
                  <div className="student-empty">
                    <span>✓</span>
                    <h3>You&apos;re all caught up</h3>
                    <p>
                      Requests arrive as a link or QR code from the recruiter.
                      Open it, or paste it under &quot;Import credential&quot;.
                    </p>
                  </div>
                )}
              </div>
            </section>
          )}

          {/* HISTORY */}
          {activeTab === "history" && (
            <section className="student-list-panel">
              <div className="student-list-heading">
                <div>
                  <h3>Sharing history</h3>
                  <p>
                    A record of the requests you approved or declined.
                  </p>
                </div>

                <span className="student-vault-badge">
                  Private activity log
                </span>
              </div>

              <div className="student-table-wrap">
                <table className="student-table">
                  <thead>
                    <tr>
                      <th>REQUEST ID</th>
                      <th>COMPANY</th>
                      <th>JOB ROLE</th>
                      <th>CLAIMS</th>
                      <th>DATE</th>
                      <th>DECISION</th>
                    </tr>
                  </thead>

                  <tbody>
                    {filteredHistory.map((item) => (
                      <tr key={item.id}>
                        <td><code>{item.id}</code></td>
                        <td><strong>{item.company}</strong></td>
                        <td>{item.role}</td>
                        <td>{item.claims.length} items</td>
                        <td>{item.date}</td>
                        <td>
                          <span className={`student-status ${statusClass(item.status)}`}>
                            {item.status}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {filteredHistory.length === 0 && (
                <div className="student-empty">
                  <span>◷</span>
                  <h3>No sharing history</h3>
                  <p>Your decisions will appear here.</p>
                </div>
              )}
            </section>
          )}

          <button
            type="button"
            onClick={openQrScanner}
            style={{
              position: "sticky",
              bottom: 16,
              zIndex: 10,
              width: "100%",
              minHeight: 54,
              marginTop: 24,
              border: "none",
              borderRadius: 12,
              background: "#16a36a",
              color: "#ffffff",
              fontSize: 15,
              fontWeight: 700,
              cursor: "pointer",
              boxShadow: "0 8px 24px rgba(0,0,0,0.25)",
            }}
          >
            Scan recruiter request →
          </button>

          <footer className="student-footer">
            <span>ProofPair · Student Wallet</span>
            <span>Your credentials. Your privacy. Your choice.</span>
          </footer>
        </div>
      </div>

      {showImportDialog && (
        <div
          className="student-modal-overlay"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) {
              setShowImportDialog(false);
            }
          }}
        >
          <div
            className="student-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="import-dialog-title"
          >
            <div className="student-modal-heading">
              <div>
                <span className="student-modal-overline">
                  STUDENT WALLET
                </span>

                <h2 id="import-dialog-title">
                  Import credential
                </h2>

                <p>
                  Choose how you want to receive your university credential.
                </p>
              </div>

              <button
                className="student-close"
                onClick={() => setShowImportDialog(false)}
                aria-label="Close import dialog"
              >
                ×
              </button>
            </div>

            <div className="student-review-section">
              <button
                className="student-review-button"
                onClick={openQrScanner}
              >
                Scan QR code →
              </button>

              <div style={{ marginTop: 16 }}>
                <label htmlFor="credential-import-link">
                  Paste credential link
                </label>

                <input
                  id="credential-import-link"
                  type="url"
                  value={importLink}
                  onChange={(event) => {
                    setImportLink(event.target.value);
                    setImportError("");
                  }}
                  placeholder="https://your-proofpair-domain/student/import/..."
                />

                <button
                  className="student-approve-button"
                  onClick={handlePasteLink}
                  disabled={!importLink.trim()}
                >
                  Continue with link
                </button>
              </div>

              <div style={{ marginTop: 20 }}>
                <label htmlFor="credential-json">
                  Upload credential JSON
                </label>

                <input
                  id="credential-json"
                  type="file"
                  accept=".json,application/json"
                  onChange={handleCredentialFile}
                />
              </div>

              {importError && (
                <p role="alert" className="student-demo-note">
                  {importError}
                </p>
              )}
            </div>

            <p className="student-demo-note">
              Only save credentials issued by a trusted university.
            </p>
          </div>
        </div>
      )}

      {showQrScanner && (
        <QrScanner
          onScan={handleQrScan}
          onClose={closeQrScanner}
        />
      )}

      {/* TOAST */}
      {toast && (
        <div className="student-toast">
          <span>✓</span>
          {toast}
        </div>
      )}
    </main>
  );
}
