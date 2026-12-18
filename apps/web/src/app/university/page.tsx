
"use client";

import { useEffect, useMemo, useState } from "react";
import "./university.css";

type Tab = "issue" | "credentials";

type Credential = {
  id: string;
  studentRef: string;
  degree: string;
  graduationYear: string;
  issuedAt: string;
  status: "Active" | "Revoked";
};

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

export default function UniversityPage() {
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
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [showConfirm, setShowConfirm] = useState<string | null>(null);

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

    setCredentials((previous) => [newCredential, ...previous]);
    setIssued(true);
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

  return (
    <main className="uni-dashboard">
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
            <div className="uni-wallet-placeholder">
              <span className="uni-wallet-dot" />
              Demo preview · Wallet integration pending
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

            <div className="uni-issuer-status">
              <span className="uni-status-dot" />
              Issuer status
              <strong>Demo preview</strong>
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
              <div className="uni-tabs">
  <button
    type="button"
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
                      <h2>Credential preview created</h2>
                      <p>
                        The credential has been added to the local preview.
                        No blockchain transaction has been submitted.
                      </p>
                      <button
                        onClick={() => {
                          setIssued(false);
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
                  <span>Demo data · Local preview</span>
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
    </main>
  );
}
