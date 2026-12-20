
"use client";

import { deriveClaims, type ClaimKey, type Credential } from "@proofpair/core";
import Link from "next/link";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import type { Address, Hex } from "viem";
import { useConnection } from "wagmi";
import { ConnectWallet } from "@/components/connect-wallet";
import { QrShare } from "@/components/qr-share";
import { useToast } from "@/components/toast";
import { issue, revokeCredential, shareCredential } from "@/lib/api";
import { itemLabel } from "@/lib/claims";
import { errorMessage, formatDate } from "@/lib/format";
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

export default function UniversityPage() {
  const [activeTab, setActiveTab] = useState<Tab>("issue");
  const { address } = useConnection();
  const issuer = useIssuer(address);
  const isUniversity = issuer.data?.registered === true && issuer.data.kind === "university";
  const queryClient = useQueryClient();

  const [records, updateRecords] = useStoredList<IssuedRecord>("pp.university.issued");
  const credentials = records.filter((item) => item.issuer === address);
  const revoked = useRevoked(credentials);
  const isRevoked = (statusId: Hex) => revoked.data?.has(statusId) ?? false;

  const issuing = useAction();
  const revoking = useAction();
  const { toast, notify } = useToast();

  const [studentRef, setStudentRef] = useState("");
  const [degree, setDegree] = useState("Computer Science");
  const [gpa, setGpa] = useState("7.60");
  const [gradYear, setGradYear] = useState("2027");
  const [activeStudent, setActiveStudent] = useState(true);

  const [issued, setIssued] = useState<{ credential: Credential; linkId: string } | null>(null);
  const [search, setSearch] = useState("");
  const [showConfirm, setShowConfirm] = useState<Hex | null>(null);

  const numericGpa = Number(gpa);

  const gpaIsValid = gpa !== "" && numericGpa >= 0 && numericGpa <= 10;
  const facts = { degree, gpa: numericGpa, gradYear: Number(gradYear), activeStudent };
  const claims = Object.entries(deriveClaims(gpaIsValid ? facts : { ...facts, gpa: 0 })) as [ClaimKey, boolean][];

  const filteredCredentials = credentials.filter((item) =>
    `${item.studentRef} ${item.statusId} ${item.degree}`
      .toLowerCase()
      .includes(search.toLowerCase())
  );

  const handleIssue = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!address) return;
    if (!studentRef.trim()) return issuing.setError("Please enter a student reference.");
    if (!gpaIsValid) return issuing.setError("GPA must be between 0.00 and 10.00.");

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
      setIssued({ credential, linkId });
    });
  };

  const handleRevoke = (statusId: Hex) =>
    revoking.run("Confirm in wallet…", async (setLabel) => {
      let hash: Hex | undefined;
      await revokeCredential(statusId, (sent) => {
        hash = sent;
        setLabel("Waiting for confirmation…");
      });
      setShowConfirm(null);
      notify("Credential revoked.", hash);
      await queryClient.invalidateQueries({ queryKey: ["revoked"] });
    });

  const download = (credential: Credential) => {
    const url = URL.createObjectURL(new Blob([JSON.stringify(credential, null, 2)], { type: "application/json" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `credential-${credential.statusId.slice(2, 10)}.json`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const revokedCount = credentials.filter((item) => isRevoked(item.statusId)).length;
  const activeCount = credentials.length - revokedCount;

  const issuerLabel = !address
    ? "Wallet not connected"
    : issuer.isError
      ? "Could not read the registry"
      : issuer.isPending
        ? "Checking…"
        : isUniversity
          ? "Registered university ✓"
          : "Not registered";

  return (
    <main className="uni-dashboard">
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
            <ConnectWallet />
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

            <div className="uni-issuer-status">
              <span className="uni-status-dot" />
              Issuer status
              <strong>{issuerLabel}</strong>
            </div>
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
              <div className="uni-tabs">
  <button
    type="button"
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
    className={activeTab === "credentials" ? "active" : ""}
    onClick={() => setActiveTab("credentials")}
  >
    <span>▤</span> Issued Credentials
    <span className="uni-tab-count">{credentials.length}</span>
  </button>
</div>

            </div>

            {!isUniversity ? (
              <div className="uni-empty">
                <span>♧</span>
                <h3>
                  {!address
                    ? "Connect the university wallet to continue"
                    : issuer.isError
                      ? errorMessage(issuer.error)
                      : issuer.isPending
                        ? "Checking the issuer registry…"
                        : "This wallet is not a registered university."}
                </h3>
              </div>
            ) : activeTab === "issue" ? (
              <div className="uni-issue-layout">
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
                    <div className="uni-success">
                      <div className="uni-success-icon">✓</div>
                      <h2>Credential signed</h2>
                      {issued.linkId ? (
                        <>
                          <p>
                            Let the student scan this code. The link works once
                            and expires in 10 minutes.
                          </p>
                          <QrShare path={`/student/import/${issued.linkId}`} title="Credential link" />
                        </>
                      ) : (
                        <p>
                          The link could not be created. Download the credential
                          and send the file to the student.
                        </p>
                      )}
                      <button
                        className="uni-secondary-action"
                        onClick={() => download(issued.credential)}
                      >
                        Download credential (.json)
                      </button>
                      <button
                        className="mt-2.5!"
                        onClick={() => {
                          setIssued(null);
                          setStudentRef("");
                        }}
                      >
                        Issue another credential
                      </button>
                      <button
                        className="uni-secondary-action"
                        onClick={() => setActiveTab("credentials")}
                      >
                        View credentials
                      </button>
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

                      {issuing.error && (
                        <div className="uni-form-error" role="alert">{issuing.error}</div>
                      )}

                      <button type="submit" className="uni-issue-button" disabled={!!issuing.busy}>
                        <span>✧</span> {issuing.busy || "Issue & sign credential"}
                        <span>→</span>
                      </button>

                      <p className="uni-form-footnote">
                        <span>♧</span> Signing is free. Nothing about the student
                        is written onchain.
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
                    {claims.map(([key, isTrue]) => (
                      <div className="uni-claim" key={key}>
                        <span>{itemLabel(key)}</span>
                        <span className={`uni-claim-badge ${isTrue ? "allowed" : "blocked"}`}>
                          {isTrue ? "✓ Provable" : "✕ Not met"}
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
            ) : (
              <div className="uni-credentials-panel">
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
                  <input
                    placeholder="Search by student reference or status ID..."
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                  />
                </div>

                <div className="uni-table-wrap">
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
                              {revoked.isError ? "Unknown" : revoked.isPending ? "Checking…" : isRevoked(item.statusId) ? "Revoked" : "Active"}
                            </span>
                          </td>
                          <td>
                            {!isRevoked(item.statusId) ? (
                              <button
                                className="uni-revoke"
                                onClick={() => {
                                  revoking.setError("");
                                  setShowConfirm(item.statusId);
                                }}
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

                  {filteredCredentials.length === 0 && (
                    <div className="uni-empty">
                      <span>▤</span>
                      <h3>No credentials found</h3>
                      <p>Try another search or issue a new credential.</p>
                    </div>
                  )}
                </div>

                <div className="uni-table-footer">
                  <span>
                    Showing {filteredCredentials.length} of {credentials.length}{" "}
                    credentials
                  </span>
                  <span>Student references stay in this browser</span>
                </div>
              </div>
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
              <button onClick={() => setShowConfirm(null)} disabled={!!revoking.busy}>
                Cancel
              </button>
              <button
                className="uni-confirm-revoke"
                onClick={() => handleRevoke(showConfirm)}
                disabled={!!revoking.busy}
              >
                {revoking.busy || "Confirm revocation"}
              </button>
            </div>
            {revoking.error && <div className="uni-form-error" role="alert">{revoking.error}</div>}
          </div>
        </div>
      )}

      {toast}
    </main>
  );
}
