"use client";

import { useCallback, useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";

import Stepper from "@/lib/student/components/Stepper";

import {
  getStudentRequest,
  studentApi,
  isIntegrationPendingError,
} from "@/lib/student/api-adapter";

import {
  getStudentCredentials,
  saveStudentReceipt,
} from "@/lib/student/storage";
import type {
  StudentRequest,
  StoredCredential,
  PrivacyReceipt,
  SendProofResult,
} from "@/lib/student/models";
import type { PrivacyWarning } from "@proofpair/core";
import type {
  ClaimKey,
  FirewallDecision,
  RecruiterCheckResult,
} from "@proofpair/core";

import "../../student.css";

const reasonMessages: Record<
  "unknown_company" | "not_authorized" | "expired" | "bad_signature",
  string
> = {
  unknown_company: "This company is not registered.",
  not_authorized:
    "This person is not authorized by the company for this job.",
  expired: "This request has expired.",
  bad_signature: "The request signature is invalid.",
};

const claimLabels: Record<string, string> = {
  degree_cs: "Computer Science degree",
  gpa_gte_7: "GPA ≥ 7.0",
  gpa_gte_8: "GPA ≥ 8.0",
  active_student: "Active student",
  grad_year_2025_2026: "Graduation year 2025–2026",
  exact_gpa: "Exact GPA",
  full_transcript: "Full academic transcript",
  date_of_birth: "Date of birth",
  home_address: "Home address",
};

function getClaimLabel(key: string): string {
  return claimLabels[key] ?? key;
}

export default function StudentRequestPage() {
  const params = useParams<{ requestId: string }>();
  const router = useRouter();

  const [request, setRequest] = useState<StudentRequest | null>(null);
  const [checkResult, setCheckResult] =
    useState<RecruiterCheckResult | null>(null);

  const [loading, setLoading] = useState(true);
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState("");
  const [currentStep, setCurrentStep] = useState<
    "recruiter-check" | "privacy-firewall" | "consent" | "done"
  >("recruiter-check");

  const [firewallDecision, setFirewallDecision] =
    useState<FirewallDecision | null>(null);

  const [historyWarnings, setHistoryWarnings] =
    useState<PrivacyWarning[]>([]);

  const [usableCredential, setUsableCredential] = useState(false);

  const [firewallLoading, setFirewallLoading] = useState(false);
  const [showDeclineConfirmation, setShowDeclineConfirmation] =
    useState(false);
  const [consentChecked, setConsentChecked] = useState(false);
  const [sendingProof, setSendingProof] = useState(false);
  const [selectedCredential, setSelectedCredential] =
    useState<StoredCredential | null>(null);
  const [selectedClaims, setSelectedClaims] = useState<ClaimKey[]>([]);
  const [receipt, setReceipt] = useState<PrivacyReceipt | null>(null);
  const [receiptSaved, setReceiptSaved] = useState(false);
  const [receiptSaveError, setReceiptSaveError] = useState("");

  useEffect(() => {
    let mounted = true;

    async function loadRequest() {
      try {
        const result = await getStudentRequest(params.requestId);

        if (mounted) {
          setRequest(result);
        }
      } catch (err) {
        if (mounted) {
          setError(
            isIntegrationPendingError(err)
              ? "Verification request retrieval is pending backend integration."
              : "Unable to load this verification request."
          );
        }
      } finally {
        if (mounted) {
          setLoading(false);
        }
      }
    }

    void loadRequest();

    return () => {
      mounted = false;
    };
  }, [params.requestId]);

  const handleRecruiterCheck = useCallback(async () => {
    if (!request) return;

    setChecking(true);
    setError("");
    setCheckResult(null);

    try {
      const result = await studentApi.checkRecruiter(request.request);

      setCheckResult(result);
    } catch (err) {
      setError(
        isIntegrationPendingError(err)
          ? "Recruiter verification is not connected yet. You cannot continue until the recruiter has been verified."
          : "Recruiter verification failed. Please try again."
      );
    } finally {
      setChecking(false);
    }
  }, [request]);

  const handleContinueToFirewall = async () => {
    if (!request || checkResult?.status !== "verified") return;

    setFirewallLoading(true);
    setError("");

    try {
      const [decision, warnings, credentials] = await Promise.all([
        studentApi.evaluateRequest(request.request),
        studentApi.checkHistory(
          request.companyName ?? checkResult.companyName,
          request.request.requested.filter(
            (item): item is ClaimKey =>
              item !== "full_transcript" &&
              item !== "exact_gpa" &&
              item !== "date_of_birth" &&
              item !== "home_address"
          )
        ),
        getStudentCredentials(),
      ]);

      const candidateClaims =
        decision.decision === "allowed"
          ? decision.claims
          : decision.decision === "suggest_minimal"
            ? decision.suggested
            : [];

      const usable =
        candidateClaims.length > 0
          ? credentials.find((credential) =>
              candidateClaims.every((key) =>
                credential.credential.claims.some(
                  (claim) => claim.key === key && claim.value
                )
              )
            )
          : undefined;

      setSelectedCredential(usable ?? null);
      setSelectedClaims(candidateClaims);
      setUsableCredential(Boolean(usable));
      setFirewallDecision(decision);
      setHistoryWarnings(warnings);
      setCurrentStep("privacy-firewall");
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Privacy firewall evaluation is unavailable."
      );
    } finally {
      setFirewallLoading(false);
    }
  };

  const handleConfirmAndSend = async () => {
    if (
      !request ||
      checkResult?.status !== "verified" ||
      !selectedCredential ||
      selectedClaims.length === 0 ||
      !consentChecked
    ) {
      return;
    }

    setSendingProof(true);
    setError("");

    try {
      const proof = await studentApi.createProof(
        selectedCredential,
        selectedClaims,
        request.request
      );

      const result: SendProofResult = await studentApi.sendProof(
        request.id,
        proof
      );

      if (!result.success || !result.receipt) {
        throw new Error(
          result.error ?? "Proof submission was not confirmed."
        );
      }

      setReceipt(result.receipt);
      setCurrentStep("done");

      try {
        await saveStudentReceipt(result.receipt);
        setReceiptSaved(true);
      } catch (err) {
        setReceiptSaveError(
          err instanceof Error
            ? `Proof was confirmed, but the receipt could not be saved locally: ${err.message}`
            : "Proof was confirmed, but the receipt could not be saved locally."
        );
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to send verification proof."
      );
    } finally {
      setSendingProof(false);
    }
  };

  return (
    <main className="student-dashboard">
      <div className="student-main" style={{ marginLeft: 0 }}>
        <div className="student-content">
          <section className="student-heading">
            <div>
              <div className="student-overline">
                STUDENT WALLET
              </div>
              <h1>Review verification request</h1>
              <p>
                Verify the recruiter before reviewing requested information.
              </p>
            </div>
          </section>

          <Stepper currentStep={currentStep} />

          <section className="student-panel">
            <div className="student-panel-heading">
              <div>
                <h3>Step 1 · Recruiter Check</h3>
                <p>
                  Confirm that this recruiter is authorized to request
                  your academic information.
                </p>
              </div>
            </div>

            {loading && (
              <p>Loading verification request...</p>
            )}

            {!loading && error && currentStep === "recruiter-check" && (
              <div role="alert" className="student-consent-warning">
                <span>!</span>
                <div>
                  <strong>Verification unavailable</strong>
                  <p>{error}</p>
                </div>
              </div>
            )}

            {!loading && checkResult?.status === "verified" && (
              <div className="student-consent-warning">
                <span>✓</span>
                <div>
                  <strong>Verified recruiter</strong>
                  <p>{checkResult.companyName}</p>
                  <p>{checkResult.jobTitle}</p>
                  <p>
                    Continue only after the verified request details
                    have been confirmed.
                  </p>
                  {checkResult?.status === "verified" && (
                    <button
                      className="student-approve-button"
                      onClick={handleContinueToFirewall}
                      disabled={firewallLoading}
                    >
                      {firewallLoading
                        ? "Evaluating privacy policy..."
                        : "Continue →"}
                    </button>
                  )}
                </div>
              </div>
            )}

            {!loading && checkResult?.status === "unverified" && (
              <div
                className="student-consent-warning decline"
                role="alert"
              >
                <span>×</span>
                <div>
                  <strong>
                    Unverified recruiter. Do not share anything.
                  </strong>
                  <p>{reasonMessages[checkResult.reason]}</p>
                </div>
              </div>
            )}

            <div className="student-modal-actions">
              <button
                className="student-decline-button"
                onClick={() => router.push("/student")}
              >
                Close
              </button>

              {!checkResult && request && (
                <button
                  className="student-approve-button"
                  onClick={handleRecruiterCheck}
                  disabled={checking}
                >
                  {checking
                    ? "Checking recruiter..."
                    : "Check recruiter"}
                </button>
              )}
            </div>

            {checkResult?.status === "verified" && (
              <p className="student-demo-note">
                Recruiter verification succeeded. Policy details and
                expiry information will be displayed when the backend
                provides them.
              </p>
            )}
          </section>

          {currentStep === "privacy-firewall" &&
            request &&
            firewallDecision && (
              <section className="student-panel">
                <div className="student-panel-heading">
                  <div>
                    <h3>Step 2 · Privacy Firewall</h3>
                    <p>
                      {request.companyName ??
                        (checkResult?.status === "verified"
                          ? checkResult.companyName
                          : "Recruiter")}{" "}
                      requested:
                    </p>
                  </div>
                </div>

                {request.request.requested.map((item) => {
                  const isAllowed =
                    firewallDecision.decision === "allowed" &&
                    firewallDecision.claims.includes(item as ClaimKey);

                  const isSuggested =
                    firewallDecision.decision === "suggest_minimal" &&
                    firewallDecision.suggested.includes(item as ClaimKey);

                  return (
                    <div className="student-review-claim" key={item}>
                      <div>
                        <strong>{getClaimLabel(item)}</strong>
                        <p>
                          {isAllowed
                            ? "Allowed by job policy"
                            : isSuggested
                              ? "Suggested minimal disclosure"
                              : "Not part of this job's policy"}
                        </p>
                      </div>

                      <span
                        className={
                          isAllowed
                            ? "student-allowed"
                            : isSuggested
                              ? "student-sensitive-claim"
                              : "student-blocked"
                        }
                      >
                        {isAllowed
                          ? "Allowed"
                          : isSuggested
                            ? "Replaced"
                            : "Blocked"}
                      </span>
                    </div>
                  );
                })}

                {historyWarnings.map((warning, index) => (
                  <div
                    className="student-consent-warning"
                    key={`${warning.kind}-${index}`}
                  >
                    <span>!</span>
                    <div>
                      <strong>Additional disclosure detected</strong>
                      <p>{warning.message}</p>
                    </div>
                  </div>
                ))}

                {!usableCredential && (
                  <div className="student-consent-warning">
                    <span>!</span>
                    <div>
                      <strong>No usable credential</strong>
                      <p>
                        You don&apos;t have a credential that can answer this
                        request.
                      </p>
                    </div>
                  </div>
                )}

                <div className="student-modal-actions">
                  <button
                    className="student-decline-button"
                    onClick={() => setShowDeclineConfirmation(true)}
                  >
                    Decline request
                  </button>

                  <button
                    className="student-approve-button"
                    disabled={!usableCredential}
                    onClick={() => {
                      setConsentChecked(false);
                      setCurrentStep("consent");
                    }}
                  >
                    Share minimal proof →
                  </button>
                </div>
              </section>
            )}

          {currentStep === "consent" && request && selectedCredential && (
            <section className="student-panel">
              <div className="student-panel-heading">
                <div>
                  <h3>Step 3 · Explicit Consent</h3>
                  <p>Review exactly what will be shared before confirming.</p>
                </div>
              </div>

              <div className="student-review-section">
                <h3>You will share:</h3>

                <div className="student-request-claims">
                  {selectedClaims.map((claim) => (
                    <span className="student-normal-claim" key={claim}>
                      ✓ {getClaimLabel(claim)}
                    </span>
                  ))}
                </div>
              </div>

              <div className="student-review-section">
                <h3>You will NOT share:</h3>

                {[
                  "Exact GPA",
                  "Full academic transcript",
                  "Name",
                  "Student number",
                ].map((item) => (
                  <div className="student-review-claim" key={item}>
                    <strong>{item}</strong>
                    <span className="student-blocked">Protected</span>
                  </div>
                ))}
              </div>

              <div className="student-consent-warning">
                <span>!</span>
                <div>
                  <strong>Review your disclosure</strong>
                  <p>
                    Only the listed eligibility claims will be included in
                    the proof submission.
                  </p>
                </div>
              </div>

              <label
                style={{
                  display: "flex",
                  alignItems: "flex-start",
                  gap: 12,
                  marginTop: 20,
                  cursor: "pointer",
                }}
              >
                <input
                  type="checkbox"
                  checked={consentChecked}
                  onChange={(event) => setConsentChecked(event.target.checked)}
                />

                <span>
                  I agree to share these facts with{" "}
                  <strong>
                    {request.companyName ??
                      (checkResult?.status === "verified"
                        ? checkResult.companyName
                        : "the verified company")}
                  </strong>{" "}
                  for{" "}
                  <strong>
                    {request.jobTitle ??
                      (checkResult?.status === "verified"
                        ? checkResult.jobTitle
                        : "this job")}
                  </strong>
                  .
                </span>
              </label>

              {error && (
                <p role="alert" className="student-demo-note">
                  {error}
                </p>
              )}

              <div className="student-modal-actions">
                <button
                  className="student-decline-button"
                  onClick={() => setCurrentStep("privacy-firewall")}
                  disabled={sendingProof}
                >
                  Go back
                </button>

                <button
                  className="student-approve-button"
                  onClick={handleConfirmAndSend}
                  disabled={!consentChecked || sendingProof}
                >
                  {sendingProof ? "Sending proof..." : "Confirm & send"}
                </button>
              </div>
            </section>
          )}

          {currentStep === "done" && receipt && (
            <section className="student-panel">
              <div
                style={{
                  textAlign: "center",
                  padding: "24px 12px",
                }}
              >
                <div
                  style={{
                    width: 64,
                    height: 64,
                    borderRadius: "50%",
                    background: "rgba(22, 163, 106, 0.15)",
                    color: "#35c78c",
                    display: "grid",
                    placeItems: "center",
                    fontSize: 32,
                    margin: "0 auto 20px",
                  }}
                >
                  ✓
                </div>

                <div className="student-overline">
                  VERIFICATION COMPLETE
                </div>

                <h2 style={{ marginBottom: 10 }}>
                  Proof sent successfully
                </h2>

                <p style={{ color: "#a5a5b0" }}>
                  Your approved eligibility facts were sent to{" "}
                  <strong>{receipt.companyName}</strong>.
                </p>
              </div>

              <div className="student-review-section">
                <h3>Sharing receipt</h3>

                <div className="student-credential-details">
                  <div>
                    <span>Time sent</span>
                    <strong>
                      {new Date(receipt.sharedAt).toLocaleString()}
                    </strong>
                  </div>

                  <div>
                    <span>Company</span>
                    <strong>{receipt.companyName}</strong>
                  </div>

                  <div>
                    <span>Job position</span>
                    <strong>{receipt.jobTitle}</strong>
                  </div>

                  <div>
                    <span>Request ID</span>
                    <strong>{receipt.requestId}</strong>
                  </div>
                </div>

                <div style={{ marginTop: 20 }}>
                  <h3>Facts shared</h3>

                  <div className="student-request-claims">
                    {receipt.sharedClaims.map((claim) => (
                      <span className="student-normal-claim" key={claim}>
                        ✓ {getClaimLabel(claim)}
                      </span>
                    ))}
                  </div>
                </div>

                {receipt.transactionId && (
                  <div style={{ marginTop: 20 }}>
                    <span>Transaction reference</span>
                    <p>
                      <code>{receipt.transactionId}</code>
                    </p>
                  </div>
                )}
              </div>

              {receiptSaved ? (
                <div className="student-consent-warning">
                  <span>✓</span>
                  <div>
                    <strong>Receipt saved locally</strong>
                    <p>
                      This disclosure is recorded in your Privacy History.
                    </p>
                  </div>
                </div>
              ) : receiptSaveError ? (
                <p role="alert" className="student-demo-note">
                  {receiptSaveError}
                </p>
              ) : (
                <p className="student-demo-note">
                  Proof was confirmed. Saving the receipt locally...
                </p>
              )}

              <button
                className="student-approve-button"
                style={{ width: "100%", marginTop: 20 }}
                onClick={() => router.push("/student")}
              >
                Back to wallet →
              </button>
            </section>
          )}
        </div>
      </div>

      {showDeclineConfirmation && (
        <div className="student-modal-overlay">
          <section
            className="student-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="decline-title"
          >
            <h2 id="decline-title">Decline this request?</h2>

            <p>
              No academic proof will be sent. You can close this request
              without sharing your information.
            </p>

            <div className="student-modal-actions">
              <button
                className="student-review-button"
                onClick={() => setShowDeclineConfirmation(false)}
              >
                Go back
              </button>

              <button
                className="student-decline-button"
                onClick={() => router.push("/student")}
              >
                Confirm decline
              </button>
            </div>
          </section>
        </div>
      )}
    </main>
  );
}
