
"use client";

import { verifyCredential } from "@proofpair/core";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useToast } from "@/components/toast";
import { chain, parseCredential } from "@/lib/api";
import { claimLabels, itemLabel } from "@/lib/claims";
import { formatDate, shorten } from "@/lib/format";
import { useAction, useRevoked } from "@/lib/hooks";
import { clearHistory, getCredentials, getHistory, saveCredential } from "@/lib/student-store";
import "./student.css";

type Tab = "overview" | "credentials" | "requests" | "history";

export default function StudentPage() {
  const [activeTab, setActiveTab] = useState<Tab>("overview");
  const [search, setSearch] = useState("");
  const [link, setLink] = useState("");
  const [confirmClear, setConfirmClear] = useState(false);
  const router = useRouter();
  const queryClient = useQueryClient();
  const { busy, error, setError, run } = useAction();
  const { toast, notify } = useToast();

  const credentialsQuery = useQuery({
    queryKey: ["student", "credentials"],
    queryFn: async () => {
      const saved = await getCredentials();
      // The university's name comes from the registry, so it is missing while offline.
      const issuers = await Promise.all(saved.map((c) => chain().getIssuerStatus(c.issuer).catch(() => null)));
      return saved.map((c, i) => {
        const issuer = issuers[i];
        return { ...c, issuerName: issuer?.registered ? issuer.name : shorten(c.issuer) };
      });
    },
  });
  const credentials = credentialsQuery.data ?? [];
  const { data: history = [] } = useQuery({ queryKey: ["student", "history"], queryFn: getHistory });
  const revoked = useRevoked(credentials);
  const statusOf = (credential: (typeof credentials)[number]) =>
    revoked.isError ? "Unknown" : !revoked.data ? "Checking…" : revoked.data.has(credential.statusId) ? "Revoked" : "Active";

  const activeCredentials = credentials.filter((c) => statusOf(c) === "Active").length;
  const shares = history.filter((entry) => entry.claims.length > 0).length;

  const matches = (text: string) => text.toLowerCase().includes(search.toLowerCase());
  const factsOf = (credential: (typeof credentials)[number]) =>
    credential.claims.filter((c) => c.value).map((c) => c.key);
  const filteredCredentials = credentials.filter((c) => matches(`${c.issuerName} ${c.statusId}`));
  const filteredHistory = history.filter((entry) => matches(`${entry.companyName} ${entry.jobTitle}`));

  const openLink = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    // Only the path is used, so a link to another site can never take the student there.
    const path = link.match(/\/student\/(?:import|request)\/[0-9a-f]{32}/)?.[0];
    if (!path) return setError("This is not a ProofPair link.");
    router.push(path);
  };

  const importFile = (file: File) =>
    run("Checking…", async () => {
      let data: unknown;
      try {
        data = JSON.parse(await file.text());
      } catch {
        throw new Error("This is not a ProofPair credential.");
      }
      const credential = parseCredential(data);
      const check = await verifyCredential(credential, chain());
      if (!check.valid) throw new Error("This credential is not valid or was revoked.");
      await saveCredential(credential);
      await queryClient.invalidateQueries({ queryKey: ["student"] });
      notify("Credential saved to your wallet.");
    });

  const exportHistory = () => {
    const url = URL.createObjectURL(new Blob([JSON.stringify(history, null, 2)], { type: "application/json" }));
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "proofpair-receipts.json";
    anchor.click();
    URL.revokeObjectURL(url);
  };

  const statusClass = (status: string) => {
    switch (status) {
      case "Active":
      case "Shared":
        return "student-status-active";
      case "Declined":
      case "Revoked":
        return "student-status-declined";
      default:
        return "student-status-pending";
    }
  };

  const openLinkForm = (
    <form onSubmit={openLink} className="flex flex-col gap-3">
      <label htmlFor="link" className="text-xs text-neutral-300">
        Scan the QR code with your phone camera, or paste the link here.
      </label>
      <div className="student-search w-full!">
        <input
          id="link"
          placeholder="https://…/student/request/…"
          value={link}
          onChange={(e) => setLink(e.target.value)}
        />
      </div>
      <button type="submit" className="student-approve-button">
        Open link →
      </button>
      {error && <p role="alert" className="text-xs text-red-300">{error}</p>}
    </form>
  );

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
          { id: "requests", icon: "⇄", label: "Open a Request" },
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
              setError("");
            }}
          >
            <span>{item.icon}</span>
            {item.label}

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
            <div className="student-avatar">S</div>
            <div>
              <strong>Student wallet</strong>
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
              <span /> No crypto wallet needed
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
                <span>Declined requests</span>
                <span className="student-stat-icon amber">×</span>
              </div>
              <strong>{history.length - shares}</strong>
              <p>Nothing was shared</p>
            </div>

            <div className="student-stat-card">
              <div className="student-stat-top">
                <span>Approved shares</span>
                <span className="student-stat-icon blue">⇄</span>
              </div>
              <strong>{shares}</strong>
              <p>Proofs you sent</p>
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
                details are never part of a proof.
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
                      ? "Open a request"
                      : "Sharing history"}
              </h2>

              <p>
                {activeTab === "overview"
                  ? "Your credentials and verification activity."
                  : activeTab === "credentials"
                    ? "Academic credentials issued by your university."
                    : activeTab === "requests"
                      ? "Every request is checked before you can share anything."
                      : "What you shared, with whom, and what you declined."}
              </p>
            </div>

            {(activeTab === "credentials" || activeTab === "history") && (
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
                    key={credential.statusId}
                  >
                    <div className="student-credential-icon">▤</div>

                    <div className="student-mini-info">
                      <strong>{credential.issuerName}</strong>
                      <p>{factsOf(credential).length} provable facts</p>
                    </div>

                    <span className={`student-status ${statusClass(statusOf(credential))}`}>
                      {statusOf(credential)}
                    </span>
                  </div>
                ))}

                {credentials.length === 0 && (
                  <div className="student-empty-small">
                    {credentialsQuery.isPending
                      ? "Loading…"
                      : "No credentials yet. Ask your university for one."}
                  </div>
                )}
              </div>

              <div className="student-panel">
                <div className="student-panel-heading">
                  <div>
                    <h3>Open a link</h3>
                    <p>From your university or a recruiter.</p>
                  </div>
                </div>
                {openLinkForm}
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

                  <button onClick={() => setActiveTab("history")}>
                    History →
                  </button>
                </div>

                {history.slice(0, 3).map((item) => (
                  <div className="student-activity-item" key={item.requestId}>
                    <span
                      className={
                        item.claims.length > 0
                          ? "student-activity-check"
                          : "student-activity-cross"
                      }
                    >
                      {item.claims.length > 0 ? "✓" : "×"}
                    </span>
                    <div>
                      <strong>{item.companyName}</strong>
                      <p>
                        {item.claims.length > 0 ? "Shared" : "Declined"} · {formatDate(item.at)}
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

                <label className="student-approve-button flex cursor-pointer items-center focus-within:outline-2">
                  {busy || "Import .json"}
                  <input
                    type="file"
                    accept="application/json,.json"
                    className="sr-only"
                    disabled={!!busy}
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      e.target.value = "";
                      if (file) importFile(file);
                    }}
                  />
                </label>
              </div>

              {error && <p role="alert" className="mb-4! text-xs text-red-300">{error}</p>}

              <div className="student-credential-grid">
                {filteredCredentials.map((credential) => (
                  <article
                    className="student-credential-card"
                    key={credential.statusId}
                  >
                    <div className="student-card-top">
                      <div className="student-credential-icon large">▤</div>

                      <span className={`student-status ${statusClass(statusOf(credential))}`}>
                        {statusOf(credential)}
                      </span>
                    </div>

                    <div className="student-card-label">
                      ACADEMIC CREDENTIAL
                    </div>

                    <h3>{credential.issuerName}</h3>
                    <p>{claimLabels(factsOf(credential))}</p>

                    <div className="student-credential-details">
                      <div>
                        <span>Provable facts</span>
                        <strong>{factsOf(credential).length}</strong>
                      </div>
                      <div>
                        <span>Issued on</span>
                        <strong>{formatDate(credential.issuedAt)}</strong>
                      </div>
                      <div>
                        <span>Status ID</span>
                        <strong>{shorten(credential.statusId)}</strong>
                      </div>
                    </div>

                  </article>
                ))}
              </div>

              {filteredCredentials.length === 0 && (
                <div className="student-empty">
                  <span>▤</span>
                  <h3>No credentials found</h3>
                  <p>Ask your university for a credential link or file.</p>
                </div>
              )}
            </section>
          )}

          {/* REQUESTS */}
          {activeTab === "requests" && (
            <section className="student-list-panel">{openLinkForm}</section>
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

                <div className="flex gap-2">
                  <button
                    className="student-review-button"
                    onClick={exportHistory}
                    disabled={history.length === 0}
                  >
                    Export receipts (.json)
                  </button>
                  <button
                    className="student-decline-button"
                    onClick={() => setConfirmClear(true)}
                    disabled={history.length === 0}
                  >
                    Clear history
                  </button>
                </div>
              </div>

              <div className="student-table-wrap">
                <table className="student-table">
                  <thead>
                    <tr>
                      <th>COMPANY</th>
                      <th>JOB ROLE</th>
                      <th>CLAIMS</th>
                      <th>DATE</th>
                      <th>DECISION</th>
                    </tr>
                  </thead>

                  <tbody>
                    {filteredHistory.map((item) => (
                      <tr key={item.requestId}>
                        <td><strong>{item.companyName}</strong></td>
                        <td>{item.jobTitle}</td>
                        <td>{item.claims.map(itemLabel).join(", ") || "None"}</td>
                        <td>{formatDate(item.at)}</td>
                        <td>
                          <span
                            className={`student-status ${statusClass(item.claims.length > 0 ? "Shared" : "Declined")}`}
                          >
                            {item.claims.length > 0 ? "Shared" : "Declined"}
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

          <footer className="student-footer">
            <span>ProofPair · Student Wallet</span>
            <span>Your credentials. Your privacy. Your choice.</span>
          </footer>
        </div>
      </div>

      {confirmClear && (
        <div className="student-modal-overlay">
          <div className="student-modal" role="dialog" aria-modal="true" aria-label="Clear history">
            <div className="student-modal-heading">
              <div>
                <h2>Clear your history?</h2>
                <p>
                  This deletes your local history. Future warnings will not know
                  what you shared before.
                </p>
              </div>
            </div>
            <div className="student-modal-actions">
              <button className="student-review-button" onClick={() => setConfirmClear(false)}>
                Cancel
              </button>
              <button
                className="student-confirm-decline"
                onClick={async () => {
                  await clearHistory();
                  await queryClient.invalidateQueries({ queryKey: ["student", "history"] });
                  setConfirmClear(false);
                }}
              >
                Clear history
              </button>
            </div>
          </div>
        </div>
      )}

      {toast}
    </main>
  );
}
