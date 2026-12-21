"use client";

import Link from "next/link";
import { CHAIN_ID, deriveClaims, type ClaimKey, type Credential } from "@proofpair/core";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import type { Address, Hex } from "viem";
import { useConnect, useConnection, useConnectors, useDisconnect, useSwitchChain } from "wagmi";
import { issue, revokeCredential, shareCredential } from "@/lib/api";
import { itemLabel } from "@/lib/claims";
import { errorMessage, formatDate, shorten } from "@/lib/format";
import { useAction, useIssuer, useRevoked, useStoredList } from "@/lib/hooks";
import "./university.css";

type Tab = "issue" | "credentials";

/** What the university keeps in this browser. The credential itself goes to the student. */
type IssuedRecord = {
  statusId: Hex;
  issuer: Address;
  studentRef: string;
  degree: string;
  issuedAt: number;
};

type TransactionState = "idle" | "loading" | "success" | "error";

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
            <span /> The link works once and expires in 10 minutes.
          </p>
        </div>
      </div>

      <div className="uni-qr-footer">
        <span>◇</span>
        <p>ProofPair · Secure credential sharing</p>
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
            <h2>Transaction confirmed</h2>
            <p>The credential is revoked onchain. Every proof made from it now fails verification.</p>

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
  const [activeTab, setActiveTab] = useState<Tab>("issue");
  const { address, chainId } = useConnection();
  const connectors = useConnectors();
  const connect = useConnect();
  const disconnect = useDisconnect();
  const switchChain = useSwitchChain();
  const issuer = useIssuer(address);
  const isUniversity = issuer.data?.registered === true && issuer.data.kind === "university";
  const queryClient = useQueryClient();

  const [records, updateRecords] = useStoredList<IssuedRecord>("pp.university.issued");
  const credentials = records.filter((item) => item.issuer === address);
  const revoked = useRevoked(credentials);
  const isRevoked = (statusId: Hex) => revoked.data?.has(statusId) ?? false;

  const issuing = useAction();
  const error = issuing.error;
  const setError = issuing.setError;

  const [studentRef, setStudentRef] = useState("");
  const [degree, setDegree] = useState("Computer Science");
  const [gpa, setGpa] = useState("7.60");
  const [gradYear, setGradYear] = useState("2027");
  const [activeStudent, setActiveStudent] = useState(true);

  const [issued, setIssued] = useState<{
    credential: Credential;
    linkId: string;
    studentRef: string;
    degree: string;
    gradYear: string;
  } | null>(null);
  const [transactionState, setTransactionState] = useState<TransactionState>("idle");
  const [transactionHash, setTransactionHash] = useState("");
  const [transactionError, setTransactionError] = useState("");
  const [transactionStep, setTransactionStep] = useState("Confirm in your wallet");
  const [search, setSearch] = useState("");
  const [showConfirm, setShowConfirm] = useState<Hex | null>(null);
  const [revoking, setRevoking] = useState<Hex | null>(null);

  const numericGpa = Number(gpa);
  const gpaIsValid = gpa !== "" && numericGpa >= 0 && numericGpa <= 10;
  const facts = { degree, gpa: numericGpa, gradYear: Number(gradYear), activeStudent };
  const claims = (Object.entries(deriveClaims(gpaIsValid ? facts : { ...facts, gpa: 0 })) as [ClaimKey, boolean][]).map(
    ([key, allowed]) => ({ label: itemLabel(key), allowed }),
  );

  const filteredCredentials = credentials.filter((item) =>
    `${item.studentRef} ${item.statusId} ${item.degree}`
      .toLowerCase()
      .includes(search.toLowerCase())
  );

  const handleIssue = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!address) return;
    if (!studentRef.trim()) return setError("Please enter a student reference.");
    if (!gpaIsValid) return setError("GPA must be between 0.00 and 10.00.");

    issuing.run("Confirm in wallet…", async () => {
      const credential = await issue(address, facts);
      updateRecords((saved) => [
        {
          statusId: credential.statusId,
          issuer: credential.issuer,
          studentRef: studentRef.trim(),
          degree,
          issuedAt: credential.issuedAt,
        },
        ...saved,
      ]);
      // The credential is signed by now: if the relay is down, the download still works.
      const linkId = await shareCredential(credential).catch(() => "");
      setIssued({ credential, linkId, studentRef: studentRef.trim(), degree, gradYear });
    });
  };

  const getImportLink = () => (issued?.linkId ? `${window.location.origin}/student/import/${issued.linkId}` : "");

  const handleCopy = async (value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setError("");
    } catch {
      setError("Unable to copy. Please copy the value manually.");
    }
  };

  const handleDownloadCredential = () => {
    if (!issued) return;
    const url = URL.createObjectURL(new Blob([JSON.stringify(issued.credential, null, 2)], { type: "application/json" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `credential-${issued.credential.statusId.slice(2, 10)}.json`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleSendToStudent = async () => {
    const link = getImportLink();
    if (!link) return;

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

  const handleRevoke = async (statusId: Hex) => {
    setShowConfirm(null);
    setRevoking(statusId);
    setTransactionState("loading");
    setTransactionError("");
    setTransactionHash("");
    setTransactionStep("Confirm the transaction in your wallet");
    try {
      await revokeCredential(statusId, (hash) => {
        setTransactionHash(hash);
        setTransactionStep("Waiting for the transaction to be confirmed");
      });
      await queryClient.invalidateQueries({ queryKey: ["revoked"] });
      setTransactionState("success");
    } catch (e) {
      setTransactionError(errorMessage(e));
      setTransactionState("error");
    }
  };

  const revokedCount = credentials.filter((item) => isRevoked(item.statusId)).length;
  const activeCount = credentials.length - revokedCount;
  const walletAddress = address ? shorten(address) : null;
  const wrongNetwork = !!address && chainId !== CHAIN_ID;
  const handleDisconnect = () => disconnect.mutate();
  const connectError = connect.error ?? switchChain.error;

  // Disconnected state: keep the university workspace hidden until a wallet is connected.
  if (!address) {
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
            disabled={connect.isPending}
            onClick={() => connect.mutate({ connector: connectors[0], chainId: CHAIN_ID })}
            aria-label="Connect university wallet"
          >
            <span className="uni-connect-wallet-icon">◈</span>
            {connect.isPending ? "Connecting…" : "Connect wallet"}
            <span aria-hidden="true">→</span>
          </button>
          {connectError && (
            <div className="uni-form-error" role="alert">{errorMessage(connectError)}</div>
          )}
          <Link className="uni-wallet-back-link" href="/">← Back to ProofPair</Link>
        </section>
      </main>
    );
  }

  // Connected but not registered: show a locked state instead of the console.
  if (!isUniversity) {
    const checking = issuer.isPending;
    return (
      <main className="uni-wallet-gate">
        <section className="uni-wallet-card uni-wallet-card-locked">
          <div className="uni-wallet-mark uni-wallet-mark-warning">!</div>
          <span className="uni-wallet-eyebrow">ISSUER REGISTRATION</span>
          <div className="uni-registration-state uni-registration-state-warning">
            <span className="uni-registration-state-dot" /> {checking ? "CHECKING" : "NOT REGISTERED"}
          </div>
          <h1>
            {checking
              ? "Checking the issuer registry…"
              : issuer.isError
                ? "Could not read the registry"
                : "University not registered"}
          </h1>
          <p>{issuer.isError ? errorMessage(issuer.error) : "This wallet is not a registered university."}</p>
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
          <Link className="uni-wallet-back-link" href="/">← Back to ProofPair</Link>
        </section>
      </main>
    );
  }

  return (
    <main className="uni-dashboard uni-university">
      {/* Sidebar */}
      <aside className="uni-sidebar">
        <Link href="/" className="uni-brand">
          <span className="uni-brand-icon">◇</span>
          ProofPair
        </Link>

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
              <strong>{issuer.data?.registered ? issuer.data.name : "University"}</strong>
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
              {wrongNetwork && (
                <button type="button" onClick={() => switchChain.mutate({ chainId: CHAIN_ID })}>
                  Switch to Base Sepolia
                </button>
              )}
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
              <strong>Registered university ✓</strong>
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
              <p>Issued from this browser</p>
            </div>

            <div className="uni-stat-card">
              <div className="uni-stat-top">
                <span>Active credentials</span>
                <span className="uni-stat-icon green">✓</span>
              </div>
              <strong>{activeCount}</strong>
              <p>Not revoked onchain</p>
            </div>

            <div className="uni-stat-card">
              <div className="uni-stat-top">
                <span>Revoked credentials</span>
                <span className="uni-stat-icon red">⊘</span>
              </div>
              <strong>{revokedCount}</strong>
              <p>Revoked onchain</p>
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
      setIssued(null);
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
                <span /> Live · Base Sepolia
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

                  {issued ? (
                    <div className="uni-success-panel">
                      <div className="uni-success-header">
                        <div className="uni-success-icon">✓</div>
                        <h2>Credential signed</h2>
                        <p>
                          Signed with your university wallet. Nothing about the
                          student was written onchain.
                        </p>
                      </div>

                      {error && <div className="uni-form-error">{error}</div>}

                      <div className="uni-success-details">
                        <div className="uni-success-detail">
                          <span>Student reference</span>
                          <strong>{issued.studentRef}</strong>
                        </div>

                        <div className="uni-success-detail">
                          <span>Degree</span>
                          <strong>{issued.degree}</strong>
                        </div>

                        <div className="uni-success-detail">
                          <span>Graduation year</span>
                          <strong>{issued.gradYear}</strong>
                        </div>

                        <div className="uni-success-detail">
                          <span>Status ID</span>
                          <div className="uni-copy-row">
                            <code>{issued.credential.statusId}</code>
                            <button
                              type="button"
                              onClick={() => handleCopy(issued.credential.statusId)}
                            >
                              Copy
                            </button>
                          </div>
                        </div>

                        <div className="uni-success-detail">
                          <span>Merkle root</span>
                          <code>{issued.credential.merkleRoot}</code>
                        </div>
                      </div>

                      <div className="uni-success-claims">
                        <h3>Provable credential claims</h3>
                        {issued.credential.claims.map((claim) => (
                          <div key={claim.key} className="uni-success-claim">
                            <span>{itemLabel(claim.key)}</span>
                            <strong className={claim.value ? "claim-pass" : "claim-fail"}>
                              {claim.value ? "PASS" : "FAIL"}
                            </strong>
                          </div>
                        ))}
                      </div>

                      {issued.linkId ? (
                        <>
                          <div className="uni-import-section">
                            <h3>Student import link</h3>
                            <p>Share this link with the student. It works once and expires in 10 minutes.</p>
                            <div className="uni-import-link">
                              <code>{getImportLink()}</code>
                              <button
                                type="button"
                                onClick={() => handleCopy(getImportLink())}
                              >
                                Copy link
                              </button>
                            </div>
                          </div>

                          <CredentialQR
                            importUrl={getImportLink()}
                            studentRef={issued.studentRef}
                          />
                        </>
                      ) : (
                        <div className="uni-form-error">
                          The link could not be created. Download the credential and send the file to the student.
                        </div>
                      )}

                      <div className="uni-success-actions">
                        <button
                          type="button"
                          onClick={handleDownloadCredential}
                        >
                          Download credential (.json)
                        </button>
                        <button
                          type="button"
                          disabled={!issued.linkId}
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
                            setIssued(null);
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

                      <button type="submit" className="uni-issue-button" disabled={!!issuing.busy}>
                        <span>✧</span> {issuing.busy || "Issue & sign credential"}
                        <span>→</span>
                      </button>

                      <p className="uni-form-footnote">
                        <span>♧</span> Signing is free. Nothing about the
                        student is written onchain.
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
                          {claim.allowed ? "✓ Provable" : "✕ Not met"}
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
                    <strong>Base Sepolia</strong>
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
                          <tr key={item.statusId}>
                            <td>
                              <strong>{item.studentRef}</strong>
                            </td>
                            <td>{item.degree}</td>
                            <td>{formatDate(item.issuedAt)}</td>
                            <td>
                              <code>{item.statusId.slice(0, 12)}…</code>
                            </td>
                            <td>
                              <span
                                className={`uni-status ${
                                  isRevoked(item.statusId) ? "revoked" : "active"
                                }`}
                              >
                                <span />
                                {revoked.isError
                                  ? "Unknown"
                                  : revoked.isPending
                                    ? "Checking…"
                                    : isRevoked(item.statusId)
                                      ? "Revoked"
                                      : "Active"}
                              </span>
                            </td>
                            <td>
                              {revoked.data && !isRevoked(item.statusId) ? (
                                <button
                                  className="uni-revoke"
                                  disabled={transactionState === "loading"}
                                  onClick={() => setShowConfirm(item.statusId)}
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
                  <span>Status read from Base Sepolia</span>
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
            <small>This sends a transaction from your university wallet.</small>
          </div>
        </div>
      )}

      <TransactionStatus
        state={transactionState}
        step={transactionStep}
        error={transactionError}
        hash={transactionHash}
        onRetry={() => revoking && handleRevoke(revoking)}
        onClose={() => setTransactionState("idle")}
      />
    </main>
  );
}
