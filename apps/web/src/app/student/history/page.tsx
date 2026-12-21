"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";

import {
  getStudentHistory,
  clearStudentHistory,
  exportStudentHistory,
} from "@/lib/student/storage";

import type { PrivacyReceipt } from "@/lib/student/models";

import "../student.css";

const claimLabels: Record<string, string> = {
  degree_cs: "Computer Science degree",
  gpa_gte_7: "GPA ≥ 7.0",
  gpa_gte_8: "GPA ≥ 8.0",
  active_student: "Active student",
  grad_year_2025_2026: "Graduation year 2025–2026",
};

function getClaimLabel(claim: string) {
  return claimLabels[claim] ?? claim;
}

export default function StudentHistoryPage() {
  const router = useRouter();

  const [history, setHistory] = useState<PrivacyReceipt[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [showClearConfirmation, setShowClearConfirmation] =
    useState(false);
  const [clearing, setClearing] = useState(false);
  const [exporting, setExporting] = useState(false);

  useEffect(() => {
    let mounted = true;

    async function loadHistory() {
      try {
        const receipts = await getStudentHistory();

        if (mounted) {
          setHistory(receipts);
        }
      } catch {
        if (mounted) {
          setError("Unable to load your local privacy history.");
        }
      } finally {
        if (mounted) {
          setLoading(false);
        }
      }
    }

    void loadHistory();

    return () => {
      mounted = false;
    };
  }, []);

  const groupedHistory = useMemo(() => {
    const groups = new Map<string, PrivacyReceipt[]>();

    for (const receipt of history) {
      const existing = groups.get(receipt.companyName) ?? [];
      existing.push(receipt);
      groups.set(receipt.companyName, existing);
    }

    return Array.from(groups.entries());
  }, [history]);

  const handleExport = async () => {
    setExporting(true);
    setError("");

    try {
      const json = await exportStudentHistory();
      const blob = new Blob([json], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");

      anchor.href = url;
      anchor.download = "proofpair-privacy-history.json";

      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);
    } catch {
      setError("Unable to export privacy history.");
    } finally {
      setExporting(false);
    }
  };

  const handleClearHistory = async () => {
    setClearing(true);
    setError("");

    try {
      await clearStudentHistory();
      setHistory([]);
      setShowClearConfirmation(false);
    } catch {
      setError("Unable to clear privacy history.");
    } finally {
      setClearing(false);
    }
  };

  return (
    <main className="student-dashboard">
      <div className="student-main" style={{ marginLeft: 0 }}>
        <div className="student-content">
          <section className="student-heading">
            <div>
              <div className="student-overline">STUDENT WALLET</div>

              <h1>Privacy History</h1>

              <p>
                Review the academic facts you previously shared with
                recruiters.
              </p>
            </div>

            <button
              className="student-review-button"
              onClick={() => router.push("/student")}
            >
              ← Back to wallet
            </button>
          </section>

          <section className="student-panel">
            <div className="student-panel-heading">
              <div>
                <h3>Your disclosure records</h3>
                <p>Receipts are stored locally in this browser.</p>
              </div>

              <span className="student-vault-badge">
                {history.length} receipts
              </span>
            </div>

            {error && (
              <div role="alert" className="student-consent-warning">
                <span>!</span>
                <div>
                  <strong>Operation unavailable</strong>
                  <p>{error}</p>
                </div>
              </div>
            )}

            {loading && (
              <div className="student-empty">
                Loading privacy history...
              </div>
            )}

            {!loading && !error && history.length === 0 && (
              <div className="student-empty">
                <span>◷</span>
                <h3>Nothing shared yet</h3>
                <p>
                  Your confirmed disclosure receipts will appear here.
                </p>
              </div>
            )}

            {!loading && history.length > 0 && (
              <div>
                {groupedHistory.map(([company, receipts]) => (
                  <section
                    key={company}
                    className="student-history-company"
                  >
                    <div className="student-panel-heading">
                      <div>
                        <h3>{company}</h3>
                        <p>
                          {receipts.length} disclosure
                          {receipts.length === 1 ? "" : "s"}
                        </p>
                      </div>
                    </div>

                    {receipts
                      .slice()
                      .sort((a, b) => b.sharedAt - a.sharedAt)
                      .map((receipt) => (
                        <article
                          key={receipt.id}
                          className="student-history-receipt"
                        >
                          <div className="student-history-receipt-top">
                            <div>
                              <strong>{receipt.jobTitle}</strong>
                              <p>
                                {new Date(
                                  receipt.sharedAt
                                ).toLocaleString()}
                              </p>
                            </div>

                            {receipt.sharedClaims.length > 0 ? (
                              <span className="student-status student-status-active">
                                Proof sent
                              </span>
                            ) : (
                              <span className="student-status student-status-declined">
                                Declined
                              </span>
                            )}
                          </div>

                          <div className="student-request-claims">
                            {receipt.sharedClaims.map((claim) => (
                              <span
                                className="student-normal-claim"
                                key={claim}
                              >
                                {getClaimLabel(claim)}
                              </span>
                            ))}
                          </div>

                          {!!receipt.notProvenClaims?.length && (
                            <p className="student-history-request-id">
                              Requested but not proven:{" "}
                              {receipt.notProvenClaims.map(getClaimLabel).join(", ")}
                            </p>
                          )}

                          <p className="student-history-request-id">
                            Request: {receipt.requestId}
                          </p>
                        </article>
                      ))}
                  </section>
                ))}
              </div>
            )}

            <div className="student-history-actions">
              <button
                className="student-review-button"
                onClick={handleExport}
                disabled={loading || history.length === 0 || exporting}
              >
                {exporting ? "Exporting..." : "Export receipts (.json)"}
              </button>

              <button
                className="student-decline-button"
                onClick={() => setShowClearConfirmation(true)}
                disabled={loading || history.length === 0 || clearing}
              >
                Clear history
              </button>
            </div>
          </section>
        </div>
      </div>

      {showClearConfirmation && (
        <div className="student-modal-overlay">
          <section
            className="student-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="clear-history-title"
          >
            <div className="student-modal-heading">
              <div>
                <span className="student-modal-overline">
                  PRIVACY HISTORY
                </span>

                <h2 id="clear-history-title">Clear local history?</h2>

                <p>
                  This deletes your local history. Future warnings will
                  not know what you shared before.
                </p>
              </div>

              <button
                className="student-close"
                onClick={() => setShowClearConfirmation(false)}
                aria-label="Close confirmation"
                disabled={clearing}
              >
                ×
              </button>
            </div>

            <div className="student-modal-actions">
              <button
                className="student-review-button"
                onClick={() => setShowClearConfirmation(false)}
                disabled={clearing}
              >
                Cancel
              </button>

              <button
                className="student-decline-button"
                onClick={handleClearHistory}
                disabled={clearing}
              >
                {clearing ? "Clearing..." : "Confirm clear history"}
              </button>
            </div>
          </section>
        </div>
      )}
    </main>
  );
}
