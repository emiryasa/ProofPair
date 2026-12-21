
"use client";

import { useEffect, useMemo, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import "./university.css";
//import "./university-wallet-ui.css";

type Tab = "issue" | "credentials";

type Credential = {
  id: string;
  studentRef: string;
  degree: string;
  graduationYear: string;
  issuedAt: string;
  status: "Active" | "Revoked";
};

type TransactionState = "idle" | "loading" | "success" | "error";

const initialCredentials: Credential[] = [
  {
    id: "0x82a91f4c7e31",
    studentRef: "STU-2026-001",
    degree: "Computer Science",
    graduationYear: "2026",
    issuedAt: "18 Dec 2026",
    status: "Active",
  },
  {
    id: "0x31b72d9a8f20",
    studentRef: "STU-2026-002",
    degree: "Mathematics",
    graduationYear: "2025",
    issuedAt: "17 Dec 2026",
    status: "Active",
  },
  {
    id: "0x94c18e2f6a73",
    studentRef: "STU-2025-003",
    degree: "Electrical Engineering",
    graduationYear: "2025",
    issuedAt: "15 Dec 2026",
    status: "Revoked",
  },
];

type CredentialQRProps = {
  importUrl: string;
  studentRef: string;
};

function CredentialQR({
  importUrl,
  studentRef,
}: CredentialQRProps) {
  const [copied, setCopied] = useState(false);
  const [copyError, setCopyError] = useState("");

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(importUrl);
      setCopyError("");
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
      setCopyError("Unable to copy. Please copy the link manually.");
    }
  };

  return (
    <section className="uni-qr-card">
      <div className="uni-qr-heading">
        <div>
          <span className="uni-qr-eyebrow">CREDENTIAL DELIVERY</span>
          <h3>Share with student</h3>
          <p>Scan the QR code to open the credential import page.</p>
        </div>

        <span className="uni-qr-icon">⌗</span>
      </div>

      <div className="uni-qr-content">
        <div className="uni-qr-image">
          <QRCodeSVG
            value={importUrl}
            size={190}
            level="H"
            includeMargin
            bgColor="#ffffff"
            fgColor="#111827"
          />
        </div>

        <div className="uni-qr-information">
          <span className="uni-qr-label">STUDENT REFERENCE</span>
          <strong>{studentRef}</strong>

          <span className="uni-qr-label">IMPORT LINK</span>

          <div className="uni-qr-link">
            <code>{importUrl}</code>
          </div>

          <button
            type="button"
            className="uni-qr-copy"
            onClick={handleCopy}
          >
            {copied ? "✓ Link copied" : "Copy import link"}
          </button>
          <span className="uni-qr-copy-error" role="status" aria-live="polite">
            {copyError}
          </span>

          <p className="uni-qr-expiry">
            <span /> Link expires in 10 minutes (preview only).
          </p>
        </div>
      </div>

      <div className="uni-qr-footer">
        <span>◇</span>
        <p>ProofPair · Secure credential sharing preview</p>
      </div>
    </section>
  );
}

type TransactionStatusProps = {
  state: TransactionState;
  step: string;
  error: string;
  hash: string;
  onRetry: () => void;
  onClose: () => void;
};

function TransactionStatus({
  state,
  step,
  error,
  hash,
  onRetry,
  onClose,
}: TransactionStatusProps) {
  const [copyError, setCopyError] = useState("");

  if (state === "idle") return null;

  const handleCopyHash = async () => {
    try {
      await navigator.clipboard.writeText(hash);
      setCopyError("");
    } catch {
      setCopyError("Unable to copy the transaction hash.");
    }
  };

  return (
    <div className="uni-transaction-overlay">
      <section
        className="uni-transaction-modal"
        role="dialog"
        aria-modal="true"
        aria-live="polite"
      >
        {state === "loading" && (
          <>
            <div className="uni-transaction-spinner" />
            <h2>Transaction in progress</h2>
            <p>{step}</p>
            <div className="uni-transaction-progress">
              <span />
            </div>
            <small>
              Please keep this window open while the transaction is processed.
            </small>
          </>
        )}

        {state === "success" && (
          <>
            <div className="uni-transaction-success-icon">✓</div>
            <h2>Transaction demo complete</h2>
            <p>
              This demo simulated the confirmation flow; no blockchain
              transaction was submitted.
            </p>

            {hash && (
              <div className="uni-transaction-hash">
                <span>Transaction hash</span>
                <code>{hash}</code>
                <button type="button" onClick={handleCopyHash}>
                  Copy hash
                </button>
                {copyError && <small role="status">{copyError}</small>}
                <a
                  href={`https://sepolia.basescan.org/tx/${hash}`}
                  target="_blank"
                  rel="noreferrer"
                >
                  View on BaseScan ↗
                </a>
              </div>
            )}

            {!hash && (
              <small>
                Demo success state. No blockchain transaction was submitted.
              </small>
            )}

            <button
              type="button"
              className="uni-transaction-primary"
              onClick={onClose}
            >
              Continue
            </button>
          </>
        )}

        {state === "error" && (
          <>
            <div className="uni-transaction-error-icon">!</div>
            <h2>Transaction failed</h2>
            <p>{error}</p>
            <div className="uni-transaction-error-actions">
              <button type="button" onClick={onRetry}>
                Try again
              </button>
              <button
                type="button"
                className="uni-transaction-secondary"
                onClick={onClose}
              >
                Close
              </button>
            </div>
          </>
        )}
      </section>
    </div>
  );
}

type EmptyStateProps = {
  icon: string;
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
};

function UniversityEmptyState({
  icon,
  title,
  description,
  actionLabel,
  onAction,
}: EmptyStateProps) {
  return (
    <section
      className="uni-empty-state"
      role="status"
      aria-live="polite"
    >
      <div className="uni-empty-icon" aria-hidden="true">
        {icon}
      </div>

      <h3>{title}</h3>

      <p>{description}</p>

      {actionLabel && onAction && (
        <button type="button" onClick={onAction}>
          {actionLabel}
        </button>
      )}
    </section>
  );
}

export default function UniversityPage() {
  type CredentialSuccess = {
    statusId: string;
    studentRef: string;
    degree: string;
    graduationYear: string;
    issuedAt: string;
    claims: { label: string; allowed: boolean }[];
    importToken: string;
    expiresAt: number;
  };

  const [activeTab, setActiveTab] = useState<Tab>("issue");
  const [credentials, setCredentials] =
  useState<Credential[]>(initialCredentials);

const [storageReady, setStorageReady] = useState(false);

// Load saved credentials
useEffect(() => {
  try {
    const saved = localStorage.getItem("pp.university.issued");

    if (saved) {
      const parsed = JSON.parse(saved);

      if (Array.isArray(parsed)) {
        setCredentials(parsed);
      }
    }
  } catch (error) {
    console.error("Could not load credentials:", error);
  } finally {
    setStorageReady(true);
  }
}, []);

// Save whenever credentials change
useEffect(() => {
  if (!storageReady) return;

  localStorage.setItem(
    "pp.university.issued",
    JSON.stringify(credentials)
  );
}, [credentials, storageReady]);

  const [studentRef, setStudentRef] = useState("");
  const [degree, setDegree] = useState("Computer Science");
  const [gpa, setGpa] = useState("7.60");
  const [gradYear, setGradYear] = useState("2027");
  const [activeStudent, setActiveStudent] = useState(true);

  const [issued, setIssued] = useState(false);
  const [successDetails, setSuccessDetails] =
    useState<CredentialSuccess | null>(null);
  const [transactionState, setTransactionState] =
    useState<TransactionState>("idle");
  const [transactionHash, setTransactionHash] = useState("");
  const [transactionError, setTransactionError] = useState("");
  const [transactionStep, setTransactionStep] =
    useState("Preparing transaction");
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [showConfirm, setShowConfirm] = useState<string | null>(null);
  // Frontend-only wallet preview. Replace these handlers with your wallet provider hook later.
  const [walletAddress, setWalletAddress] = useState<string | null>(null);
  type IssuerRegistrationState = "registered" | "unregistered";
  const [issuerRegistration, setIssuerRegistration] =
    useState<IssuerRegistrationState>("registered");

  const handleDemoConnect = (registration: IssuerRegistrationState = "registered") => {
    setWalletAddress("0x71C7...9A2F");
    setIssuerRegistration(registration);
  };

  const handleDisconnect = () => setWalletAddress(null);

  const numericGpa = Number(gpa);

  const claims = useMemo(
    () => [
      {
        label: "Computer Science degree",
        allowed: degree === "Computer Science",
      },
      {
        label: "GPA ≥ 7.0",
        allowed: Number.isFinite(numericGpa) && numericGpa >= 7,
      },
      {
        label: "GPA ≥ 8.0",
        allowed: Number.isFinite(numericGpa) && numericGpa >= 8,
      },
      {
        label: "Active student",
        allowed: activeStudent,
      },
      {
        label: "Graduation year 2025–2026",
        allowed: ["2025", "2026"].includes(gradYear),
      },
    ],
    [degree, numericGpa, activeStudent, gradYear]
  );

  const filteredCredentials = credentials.filter((item) =>
    `${item.studentRef} ${item.id} ${item.degree}`
      .toLowerCase()
      .includes(search.toLowerCase())
  );

  const handleIssue = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError("");
    setIssued(false);

    if (!studentRef.trim()) {
      setError("Please enter a student reference.");
      return;
    }

    if (studentRef.trim().length > 60) {
      setError("Student reference must be 60 characters or fewer.");
      return;
    }

    if (!Number.isFinite(numericGpa) || numericGpa < 0 || numericGpa > 10) {
      setError("GPA must be between 0.00 and 10.00.");
      return;
    }

    // UI preview only. Replace with api.issueCredential() integration.
    const newCredential: Credential = {
      id: `0x${Math.random().toString(16).slice(2, 14)}`,
      studentRef: studentRef.trim(),
      degree,
      graduationYear: gradYear,
      issuedAt: new Date().toLocaleDateString("en-GB", {
        day: "2-digit",
        month: "short",
        year: "numeric",
      }),
      status: "Active",
    };

    const importToken = crypto.randomUUID();

    const successData: CredentialSuccess = {
      statusId: newCredential.id,
      studentRef: newCredential.studentRef,
      degree: newCredential.degree,
      graduationYear: newCredential.graduationYear,
      issuedAt: new Date().toISOString(),
      claims: claims.map((claim) => ({
        label: claim.label,
        allowed: claim.allowed,
      })),
      importToken,
      expiresAt: Date.now() + 10 * 60 * 1000,
    };

    setCredentials((previous) => [newCredential, ...previous]);
    setSuccessDetails(successData);
    setIssued(true);
  };

  const getImportLink = () => {
    if (!successDetails) return "";

    return `${window.location.origin}/student/import/${successDetails.importToken}`;
  };

  const handleCopy = async (value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setError("");
    } catch {
      setError("Unable to copy. Please copy the value manually.");
    }
  };

  const handleDownloadCredential = () => {
    if (!successDetails) return;

    const credential = {
      schema: "ProofPairCredentialPreview",
      statusId: successDetails.statusId,
      studentRef: successDetails.studentRef,
      degree: successDetails.degree,
      graduationYear: successDetails.graduationYear,
      issuedAt: successDetails.issuedAt,
      claims: successDetails.claims,
      merkleRoot: null,
      verificationStatus: "PREVIEW_ONLY",
    };

    const blob = new Blob(
      [JSON.stringify(credential, null, 2)],
      { type: "application/json" }
    );

    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");

    link.href = url;
    link.download = `proofpair-${successDetails.statusId}.json`;
    link.click();

    URL.revokeObjectURL(url);
  };

  const handleSendToStudent = async () => {
    if (!successDetails) return;

    const link = getImportLink();

    if (navigator.share) {
      try {
        await navigator.share({
          title: "Your ProofPair credential",
          text: "Open this link to import your credential.",
          url: link,
        });
      } catch (error) {
        if ((error as Error).name !== "AbortError") {
          await handleCopy(link);
        }
      }
    } else {
      await handleCopy(link);
    }
  };

  const handleTransaction = async () => {
    setTransactionState("loading");
    setTransactionError("");
    setTransactionHash("");
    setTransactionStep("Preparing transaction");

    try {
      // Frontend demo only; replace with a wallet and contract call.
      await new Promise((resolve) => setTimeout(resolve, 1500));

      setTransactionStep("Waiting for wallet confirmation");
      await new Promise((resolve) => setTimeout(resolve, 1500));

      setTransactionStep("Confirming transaction");
      await new Promise((resolve) => setTimeout(resolve, 1500));

      setTransactionHash("");
      setTransactionState("success");
    } catch (error) {
      setTransactionError(
        error instanceof Error
          ? error.message
          : "Transaction failed. Please try again."
      );
      setTransactionState("error");
    }
  };

  const handleRevoke = (id: string) => {
    setCredentials((previous) =>
      previous.map((credential) =>
        credential.id === id
          ? { ...credential, status: "Revoked" }
          : credential
      )
    );
    setShowConfirm(null);
  };

  const activeCount = credentials.filter(
    (item) => item.status === "Active"
  ).length;

  const revokedCount = credentials.filter(
    (item) => item.status === "Revoked"
  ).length;

  // Disconnected state: keep the university workspace hidden until a wallet is connected.
  if (!walletAddress) {
    return (
      <main className="uni-wallet-gate">
        <section
          className="uni-wallet-card"
          aria-labelledby="uni-wallet-title"
        >
          <div className="uni-wallet-mark">◇</div>
          <span className="uni-wallet-eyebrow">PROOFPAIR · UNIVERSITY</span>
          <h1 id="uni-wallet-title">
            Connect your university wallet
          </h1>
          <p>
            Connect the wallet registered with ProofPair to issue and manage
            academic credentials.
          </p>
          <div className="uni-wallet-benefits">
            <div><span>✓</span> Verify university issuer access</div>
            <div><span>✓</span> Sign academic credentials</div>
            <div><span>✓</span> Manage credential revocations</div>
          </div>
          <button
            type="button"
            className="uni-connect-wallet-button"
            onClick={() => handleDemoConnect("registered")}
            aria-label="Connect university wallet"
          >
            <span className="uni-connect-wallet-icon">◈</span>
            Connect university wallet
            <span aria-hidden="true">→</span>
          </button>
          <div className="uni-wallet-demo-note">
            <span className="uni-demo-dot" /> Frontend preview · Demo connection only
          </div>
          <button
            type="button"
            className="uni-wallet-preview-link"
            onClick={() => handleDemoConnect("unregistered")}
          >
            Preview unregistered issuer state
          </button>
          <a className="uni-wallet-back-link" href="/">← Back to ProofPair</a>
        </section>
      </main>
    );
  }

  // Connected but not registered: show a locked state instead of the console.
  if (issuerRegistration === "unregistered") {
    return (
      <main className="uni-wallet-gate">
        <section className="uni-wallet-card uni-wallet-card-locked">
          <div className="uni-wallet-mark uni-wallet-mark-warning">!</div>
          <span className="uni-wallet-eyebrow">ISSUER REGISTRATION</span>
          <div className="uni-registration-state uni-registration-state-warning">
            <span className="uni-registration-state-dot" /> NOT REGISTERED
          </div>
          <h1>University not registered</h1>
          <p>This wallet is not a registered university.</p>
          <div className="uni-registration-explanation">
            <strong>Issuer access is restricted</strong>
            <span>This wallet cannot issue credentials or manage existing credentials until it is registered with ProofPair.</span>
          </div>
          <div className="uni-connected-address">
            <span className="uni-demo-dot" /> Connected wallet <strong>{walletAddress}</strong>
          </div>
          <button className="uni-connect-wallet-button uni-connect-wallet-secondary" onClick={handleDisconnect}>
            Disconnect wallet
          </button>
          <button
            type="button"
            className="uni-wallet-preview-link"
            onClick={() => setIssuerRegistration("registered")}
          >
            Preview registered issuer state
          </button>
          <a className="uni-wallet-back-link" href="/">← Back to ProofPair</a>
        </section>
      </main>
    );
  }

  return (
    <main className="uni-dashboard uni-university">
      {/* Sidebar */}
      <aside className="uni-sidebar">
        <a href="/" className="uni-brand">
          <span className="uni-brand-icon">◇</span>
          ProofPair
        </a>

        <div className="uni-side-label">WORKSPACE</div>

        <button
          className={`uni-side-link ${activeTab === "issue" ? "selected" : ""}`}
          onClick={() => setActiveTab("issue")}
        >
          <span>＋</span> Issue Credential
        </button>

        <button
          className={`uni-side-link ${activeTab === "credentials" ? "selected" : ""}`}
          onClick={() => setActiveTab("credentials")}
        >
          <span>▤</span> Issued Credentials
        </button>

        <div className="uni-sidebar-bottom">
          <div className="uni-security-card">
            <span className="uni-security-icon">♧</span>
            <strong>Privacy Protected</strong>
            <p>Student identity and exact GPA remain private.</p>
            <span className="uni-secure-status">● System secured</span>
          </div>

          <div className="uni-profile">
            <div className="uni-avatar">U</div>
            <div>
              <strong>University Admin</strong>
              <p>Issuer workspace</p>
            </div>
            <span className="uni-profile-menu">•••</span>
          </div>
        </div>
      </aside>

      {/* Main area */}
      <div className="uni-main">
        <header className="uni-topbar">
          <div className="uni-breadcrumb">
            <span>Workspace</span>
            <span>/</span>
            <strong>University</strong>
          </div>

          <div className="uni-top-actions">
            <span className="uni-testnet">
              <span /> Testnet demo · Base Sepolia
            </span>
            <div className="uni-wallet-connected-pill">
              <span className="uni-wallet-dot" />
              <span>{walletAddress}</span>
              <span className="uni-wallet-demo-label">DEMO</span>
              <button type="button" onClick={handleDisconnect} aria-label="Disconnect wallet">
                Disconnect
              </button>
            </div>
          </div>
        </header>

        <div className="uni-content">
          {/* Page heading */}
          <section className="uni-heading">
            <div>
              <div className="uni-overline">UNIVERSITY MANAGEMENT</div>
              <h1>University Console</h1>
              <p>
                Issue, manage, and verify academic credentials securely.
              </p>
            </div>

            <div className="uni-issuer-status uni-issuer-status-registered">
              <span className="uni-status-dot" />
              Issuer status
              <strong>Registered · Demo</strong>
            </div>
          </section>

          <section className="uni-registration-banner" aria-label="Issuer registration status">
            <div className="uni-registration-banner-icon">✓</div>
            <div className="uni-registration-banner-copy">
              <strong>Registered University</strong>
              <span>This wallet is authorized to access the university issuer console.</span>
            </div>
            <span className="uni-registration-state uni-registration-state-success">
              <span className="uni-registration-state-dot" /> REGISTERED
            </span>
          </section>

          {/* Stats */}
          <section className="uni-stats">
            <div className="uni-stat-card">
              <div className="uni-stat-top">
                <span>Total credentials</span>
                <span className="uni-stat-icon purple">▤</span>
              </div>
              <strong>{credentials.length}</strong>
              <p>Credentials in this preview</p>
            </div>

            <div className="uni-stat-card">
              <div className="uni-stat-top">
                <span>Active credentials</span>
                <span className="uni-stat-icon green">✓</span>
              </div>
              <strong>{activeCount}</strong>
              <p>Currently marked active</p>
            </div>

            <div className="uni-stat-card">
              <div className="uni-stat-top">
                <span>Revoked credentials</span>
                <span className="uni-stat-icon red">⊘</span>
              </div>
              <strong>{revokedCount}</strong>
              <p>Marked as revoked</p>
            </div>

            <div className="uni-stat-card">
              <div className="uni-stat-top">
                <span>Credential privacy</span>
                <span className="uni-stat-icon green">♧</span>
              </div>
              <strong>Protected</strong>
              <p>Only yes/no claims are provable</p>
            </div>
          </section>

          {/* Tabs */}
          <section className="uni-workspace">
            <div className="uni-tabs-header">
              <div
                className="uni-tabs"
                role="tablist"
                aria-label="University workspace"
              >
  <button
    type="button"
    role="tab"
    aria-selected={activeTab === "issue"}
    aria-controls="university-issue-panel"
    id="university-issue-tab"
    className={activeTab === "issue" ? "active" : ""}
    onClick={() => {
      setActiveTab("issue");
      setIssued(false);
    }}
  >
    <span>＋</span> Issue Credential
  </button>

  <button
    type="button"
    role="tab"
    aria-selected={activeTab === "credentials"}
    aria-controls="university-credentials-panel"
    id="university-credentials-tab"
    className={activeTab === "credentials" ? "active" : ""}
    onClick={() => setActiveTab("credentials")}
  >
    <span>▤</span> Issued Credentials
    <span className="uni-tab-count">{credentials.length}</span>
  </button>
</div>

              <span className="uni-live-indicator">
                <span /> Preview mode
              </span>
            </div>

            {activeTab === "issue" ? (
              <>
                <div
                  role="tabpanel"
                  id="university-credentials-panel"
                  aria-labelledby="university-credentials-tab"
                  tabIndex={0}
                  hidden
                />
              <div
                className="uni-issue-layout"
                role="tabpanel"
                id="university-issue-panel"
                aria-labelledby="university-issue-tab"
                tabIndex={0}
              >
                <div className="uni-form-panel">
                  <div className="uni-panel-heading">
                    <div className="uni-panel-icon">✧</div>
                    <div>
                      <h2>Issue a new credential</h2>
                      <p>
                        Enter academic details to create a privacy-preserving
                        credential.
                      </p>
                    </div>
                  </div>

                  {issued && successDetails ? (
                    <div className="uni-success-panel">
                      <div className="uni-success-header">
                        <div className="uni-success-icon">✓</div>
                        <h2>Credential created successfully</h2>
                        <p>
                          Your credential has been added to the local preview.
                          No blockchain transaction has been submitted.
                        </p>
                      </div>

                      {error && <div className="uni-form-error">{error}</div>}

                      <div className="uni-success-details">
                        <div className="uni-success-detail">
                          <span>Student reference</span>
                          <strong>{successDetails.studentRef}</strong>
                        </div>

                        <div className="uni-success-detail">
                          <span>Degree</span>
                          <strong>{successDetails.degree}</strong>
                        </div>

                        <div className="uni-success-detail">
                          <span>Graduation year</span>
                          <strong>{successDetails.graduationYear}</strong>
                        </div>

                        <div className="uni-success-detail">
                          <span>Status ID</span>
                          <div className="uni-copy-row">
                            <code>{successDetails.statusId}</code>
                            <button
                              type="button"
                              onClick={() => handleCopy(successDetails.statusId)}
                            >
                              Copy
                            </button>
                          </div>
                        </div>

                        <div className="uni-success-detail">
                          <span>Merkle root</span>
                          <strong className="uni-pending-value">
                            Pending blockchain integration
                          </strong>
                        </div>
                      </div>

                      <div className="uni-success-claims">
                        <h3>Provable credential claims</h3>
                        {successDetails.claims.map((claim) => (
                          <div key={claim.label} className="uni-success-claim">
                            <span>{claim.label}</span>
                            <strong className={claim.allowed ? "claim-pass" : "claim-fail"}>
                              {claim.allowed ? "PASS" : "FAIL"}
                            </strong>
                          </div>
                        ))}
                      </div>

                      <div className="uni-import-section">
                        <h3>Student import link</h3>
                        <p>
                          Share this link with the student. It is a frontend preview;
                          actual one-time redemption requires backend integration.
                        </p>
                        <div className="uni-import-link">
                          <code>{getImportLink()}</code>
                          <button
                            type="button"
                            onClick={() => handleCopy(getImportLink())}
                          >
                            Copy link
                          </button>
                        </div>
                        <small>
                          Preview expiry:{" "}
                          {new Date(successDetails.expiresAt).toLocaleTimeString()}
                          {" · "}10 minutes
                        </small>
                      </div>

                      {successDetails && (
                        <CredentialQR
                          importUrl={getImportLink()}
                          studentRef={successDetails.studentRef}
                        />
                      )}

                      <div className="uni-blockchain-action">
                        <div>
                          <h3>Blockchain verification</h3>
                          <p>
                            Preview the transaction flow. No blockchain
                            transaction will be submitted.
                          </p>
                        </div>
                        <button
                          type="button"
                          disabled={transactionState === "loading"}
                          onClick={handleTransaction}
                        >
                          {transactionState === "loading"
                            ? "Processing..."
                            : "Run transaction demo"}
                        </button>
                      </div>

                      <div className="uni-success-actions">
                        <button
                          type="button"
                          onClick={handleDownloadCredential}
                        >
                          Download credential JSON
                        </button>
                        <button
                          type="button"
                          onClick={handleSendToStudent}
                        >
                          Send to student
                        </button>
                        <button
                          type="button"
                          className="uni-secondary-action"
                          onClick={() => setActiveTab("credentials")}
                        >
                          View credentials
                        </button>
                        <button
                          type="button"
                          className="uni-secondary-action"
                          onClick={() => {
                            setIssued(false);
                            setSuccessDetails(null);
                            setStudentRef("");
                            setError("");
                          }}
                        >
                          Issue another credential
                        </button>
                      </div>
                    </div>
                  ) : (
                    <form onSubmit={handleIssue}>
                      <div className="uni-field">
                        <label htmlFor="studentRef">
                          Student reference <span>*</span>
                        </label>
                        <input
                          id="studentRef"
                          placeholder="e.g. STU-2026-001"
                          value={studentRef}
                          onChange={(e) => setStudentRef(e.target.value)}
                          maxLength={60}
                          required
                        />
                        <small>
                          Stored only in this browser, never onchain.
                        </small>
                      </div>

                      <div className="uni-form-row">
                        <div className="uni-field">
                          <label htmlFor="degree">
                            Degree <span>*</span>
                          </label>
                          <select
                            id="degree"
                            value={degree}
                            onChange={(e) => setDegree(e.target.value)}
                          >
                            <option>Computer Science</option>
                            <option>Electrical Engineering</option>
                            <option>Mathematics</option>
                            <option>Other</option>
                          </select>
                        </div>

                        <div className="uni-field">
                          <label htmlFor="gradYear">
                            Graduation year <span>*</span>
                          </label>
                          <select
                            id="gradYear"
                            value={gradYear}
                            onChange={(e) => setGradYear(e.target.value)}
                          >
                            <option>2024</option>
                            <option>2025</option>
                            <option>2026</option>
                            <option>2027</option>
                          </select>
                        </div>
                      </div>

                      <div className="uni-field">
                        <label htmlFor="gpa">
                          GPA <span>*</span>
                        </label>
                        <div className="uni-gpa-input">
                          <input
                            id="gpa"
                            type="number"
                            min="0"
                            max="10"
                            step="0.01"
                            value={gpa}
                            onChange={(e) => setGpa(e.target.value)}
                            required
                          />
                          <span>/ 10.00</span>
                        </div>
                        <small>
                          Used to derive eligibility claims. Exact GPA is
                          not included in the issued credential.
                        </small>
                      </div>

                      <div className="uni-active-toggle">
                        <div>
                          <strong>Active student</strong>
                          <p>Student currently enrolled at the university.</p>
                        </div>
                        <button
                          type="button"
                          role="switch"
                          aria-checked={activeStudent}
                          className={`uni-switch ${activeStudent ? "on" : ""}`}
                          onClick={() => setActiveStudent(!activeStudent)}
                        >
                          <span />
                        </button>
                      </div>

                      {error && (
                        <div className="uni-form-error">{error}</div>
                      )}

                      <button type="submit" className="uni-issue-button">
                        <span>✧</span> Create credential preview
                        <span>→</span>
                      </button>

                      <p className="uni-form-footnote">
                        <span>♧</span> This is a UI preview. Connect your
                        university wallet to issue a real signed credential.
                      </p>
                    </form>
                  )}
                </div>

                {/* Live claims preview */}
                <aside className="uni-preview-panel">
                  <div className="uni-preview-header">
                    <div>
                      <span className="uni-preview-eyebrow">LIVE PREVIEW</span>
                      <h2>Provable facts</h2>
                    </div>
                    <span className="uni-preview-badge">● Live</span>
                  </div>

                  <p className="uni-preview-description">
                    The credential contains derived facts instead of sensitive
                    academic values.
                  </p>

                  <div className="uni-claim-list">
                    {claims.map((claim) => (
                      <div className="uni-claim" key={claim.label}>
                        <span>{claim.label}</span>
                        <span
                          className={`uni-claim-badge ${
                            claim.allowed ? "allowed" : "blocked"
                          }`}
                        >
                          {claim.allowed ? "✓ Allowed" : "✕ Not met"}
                        </span>
                      </div>
                    ))}
                  </div>

                  <div className="uni-privacy-box">
                    <span className="uni-privacy-icon">♧</span>
                    <div>
                      <strong>Privacy Firewall</strong>
                      <p>
                        Exact GPA is never stored in the credential. Only
                        yes/no eligibility facts are provable.
                      </p>
                    </div>
                  </div>

                  <div className="uni-preview-footer">
                    <span>Credential type</span>
                    <strong>Privacy-preserving proof</strong>
                  </div>
                  <div className="uni-preview-footer">
                    <span>Network</span>
                    <strong>Base Sepolia · Demo</strong>
                  </div>
                </aside>
              </div>
              </>
            ) : (
              <>
                <div
                  role="tabpanel"
                  id="university-issue-panel"
                  aria-labelledby="university-issue-tab"
                  tabIndex={0}
                  hidden
                />
              <div
                className="uni-credentials-panel"
                role="tabpanel"
                id="university-credentials-panel"
                aria-labelledby="university-credentials-tab"
                tabIndex={0}
              >
                <div className="uni-credentials-heading">
                  <div>
                    <h2>Issued credentials</h2>
                    <p>
                      Review credentials created by this university.
                    </p>
                  </div>
                  <button
                    className="uni-new-button"
                    onClick={() => setActiveTab("issue")}
                  >
                    ＋ Issue credential
                  </button>
                </div>

                <div className="uni-search">
                  <span>⌕</span>
                  <label className="uni-sr-only" htmlFor="credential-search">
                    Search issued credentials
                  </label>
                  <input
                    id="credential-search"
                    type="search"
                    placeholder="Search by student reference or status ID..."
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    aria-label="Search issued credentials"
                  />
                </div>

                <div className="uni-table-wrap">
                  {filteredCredentials.length === 0 ? (
                    <UniversityEmptyState
                      icon={search ? "⌕" : "▤"}
                      title={
                        search
                          ? "No matching credentials"
                          : "No credentials issued yet"
                      }
                      description={
                        search
                          ? `No credentials match "${search}". Try another student reference or status ID.`
                          : "Your issued academic credentials will appear here. Start by creating your first credential."
                      }
                      actionLabel={search ? "Clear search" : "Issue first credential"}
                      onAction={() => {
                        if (search) {
                          setSearch("");
                        } else {
                          setActiveTab("issue");
                        }
                      }}
                    />
                  ) : (
                    <table className="uni-table">
                      <thead>
                        <tr>
                          <th>STUDENT REFERENCE</th>
                          <th>DEGREE</th>
                          <th>ISSUED AT</th>
                          <th>STATUS ID</th>
                          <th>STATUS</th>
                          <th>ACTION</th>
                        </tr>
                      </thead>
                      <tbody>
                        {filteredCredentials.map((item) => (
                          <tr key={item.id}>
                            <td>
                              <strong>{item.studentRef}</strong>
                            </td>
                            <td>{item.degree}</td>
                            <td>{item.issuedAt}</td>
                            <td>
                              <code>{item.id.slice(0, 12)}…</code>
                            </td>
                            <td>
                              <span
                                className={`uni-status ${
                                  item.status === "Active" ? "active" : "revoked"
                                }`}
                              >
                                <span />
                                {item.status}
                              </span>
                            </td>
                            <td>
                              {item.status === "Active" ? (
                                <button
                                  className="uni-revoke"
                                  onClick={() => setShowConfirm(item.id)}
                                >
                                  Revoke
                                </button>
                              ) : (
                                <span className="uni-no-action">—</span>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>

                <div className="uni-table-footer">
                  <span>
                    Showing {filteredCredentials.length} of {credentials.length}{" "}
                    credentials
                  </span>
                  <span>Demo data · Local preview</span>
                </div>
              </div>
              </>
            )}
          </section>

          <footer className="uni-footer">
            <span>ProofPair · University Issuer Console</span>
            <span>Privacy first. Verify with confidence.</span>
          </footer>
        </div>
      </div>

      {/* Revocation confirmation */}
      {showConfirm && (
        <div className="uni-modal-overlay">
          <div className="uni-modal">
            <div className="uni-modal-icon">!</div>
            <h2>Revoke this credential?</h2>
            <p>
              Every proof made from this credential will fail verification
              once revocation is completed. This action cannot be undone.
            </p>
            <div className="uni-modal-actions">
              <button onClick={() => setShowConfirm(null)}>
                Cancel
              </button>
              <button
                className="uni-confirm-revoke"
                onClick={() => handleRevoke(showConfirm)}
              >
                Confirm revocation
              </button>
            </div>
            <small>
              Preview only. Real revocation requires a wallet transaction.
            </small>
          </div>
        </div>
      )}

      <TransactionStatus
        state={transactionState}
        step={transactionStep}
        error={transactionError}
        hash={transactionHash}
        onRetry={handleTransaction}
        onClose={() => setTransactionState("idle")}
      />
    </main>
  );
}
