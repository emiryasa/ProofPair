"use client";

import { useCallback, useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";

import Stepper from "@/lib/student/components/Stepper";

import {
  declineRequest,
  getStudentRequest,
  studentApi,
} from "@/lib/student/api-adapter";
import { itemLabel } from "@/lib/claims";
import { errorMessage } from "@/lib/format";

import {
  getStudentCredentials,
  savePendingRequest,
  saveStudentReceipt,
} from "@/lib/student/storage";
import type {
  StudentRequest,
  StoredCredential,
  PrivacyReceipt,
  SendProofResult,
} from "@/lib/student/models";
import type { PrivacyWarning } from "@proofpair/core";
import {
  smallerProof,
  type ClaimKey,
  type FirewallDecision,
  type RecruiterCheckResult,
} from "@proofpair/core";

import "../../student.css";

const reasonMessages: Record<
  Extract<RecruiterCheckResult, { status: "unverified" }>["reason"],
  string
> = {
  unknown_job: "This job does not exist.",
  unknown_company: "This company is not registered.",
  not_authorized:
    "This person is not authorized by the company for this job.",
  outdated_policy:
    "This request uses an old version of the job policy. Ask the recruiter to send a new one.",
  expired: "This request has expired.",
  bad_signature: "The request signature is invalid.",
};

const getClaimLabel = itemLabel;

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
  const [notProvable, setNotProvable] = useState<ClaimKey[]>([]);
  const [declining, setDeclining] = useState(false);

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
          setError(errorMessage(err));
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

      if (result.status === "verified") {
        // Lets the student come back to it from the dashboard. The check above does not depend on it.
        await savePendingRequest({
          id: request.id,
          companyName: result.companyName,
          jobTitle: result.policy.title,
          requested: request.request.requested,
          openedAt: Date.now(),
          expiresAt: request.request.expiresAt * 1000,
        }).catch(() => {});
      }
    } catch (err) {
      setError(`Recruiter verification failed: ${errorMessage(err)}`);
    } finally {
      setChecking(false);
    }
  }, [request]);

  // Check the recruiter as soon as the request is loaded.
  useEffect(() => {
    if (request) void handleRecruiterCheck();
  }, [request, handleRecruiterCheck]);

  const handleContinueToFirewall = async () => {
    if (!request || checkResult?.status !== "verified") return;

    setFirewallLoading(true);
    setError("");

    try {
      const decision = await studentApi.evaluateRequest(request.request);
      const candidateClaims =
        decision.decision === "allowed"
          ? decision.claims
          : decision.decision === "suggest_minimal"
            ? decision.suggested
            : [];
      // Pass what is asked, not only what can be proven: failing to prove a claim also tells something.
      const warnings = await studentApi.checkHistory(checkResult.policy.company, candidateClaims);

      // The credential that proves the most of what is asked, skipping revoked ones.
      let best: StoredCredential | undefined;
      let provable: ClaimKey[] = [];
      for (const stored of await getStudentCredentials()) {
        const proves = candidateClaims.filter((key) =>
          stored.credential.claims.some((claim) => claim.key === key && claim.value)
        );
        if (proves.length > provable.length && !(await studentApi.isRevoked(stored))) {
          best = stored;
          provable = proves;
        }
      }

      setSelectedCredential(best ?? null);
      setSelectedClaims(provable);
      setNotProvable(candidateClaims.filter((key) => !provable.includes(key)));
      setUsableCredential(Boolean(best));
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

      if (!result.success) {
        throw new Error(
          result.error ?? "Proof submission was not confirmed."
        );
      }

      const newReceipt = makeReceipt(selectedClaims, notProvable);
      setReceipt(newReceipt);
      setCurrentStep("done");

      try {
        await saveStudentReceipt(newReceipt);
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

  function makeReceipt(sharedClaims: ClaimKey[], notProvenClaims: ClaimKey[] = []): PrivacyReceipt {
    const policy = checkResult?.status === "verified" ? checkResult.policy : undefined;
    return {
      id: `${params.requestId}-${Date.now()}`,
      requestId: params.requestId,
      companyName: checkResult?.status === "verified" ? checkResult.companyName : "Unknown company",
      jobTitle: policy?.title ?? "Unknown job",
      sharedClaims,
      notProvenClaims,
      sharedAt: Date.now(),
      company: policy?.company,
      jobId: policy?.jobId.toString(),
    };
  }

  const handleDecline = async () => {
    setDeclining(true);
    setError("");
    try {
      await declineRequest(params.requestId);
      await saveStudentReceipt(makeReceipt([]));
      router.push("/student");
    } catch (err) {
      setShowDeclineConfirmation(false);
      setError(errorMessage(err));
    } finally {
      setDeclining(false);
    }
  };

  const jobTitle = checkResult?.status === "verified" ? checkResult.policy.title : "this job";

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
              <div className="student-consent-warning verified">
                <span>✓</span>
                <div>
                  <strong>Verified recruiter</strong>
                  <p>{checkResult.companyName}</p>
                  <p>
                    {checkResult.policy.title} · policy version{" "}
                    {checkResult.policy.version}, locked onchain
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

            {checkResult?.status === "verified" && request && (
              <p className="student-demo-note">
                Request expires on{" "}
                {new Date(request.request.expiresAt * 1000).toLocaleString()}.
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
                  const shared =
                    firewallDecision.decision === "allowed"
                      ? firewallDecision.claims
                      : firewallDecision.decision === "suggest_minimal"
                        ? firewallDecision.suggested
                        : [];
                  const isAllowed = shared.includes(item as ClaimKey);
                  const replacement =
                    !isAllowed && checkResult?.status === "verified"
                      ? smallerProof(item, checkResult.policy)
                      : undefined;
                  const isSuggested = !!replacement && shared.includes(replacement);

                  return (
                    <div className="student-review-claim" key={item}>
                      <div>
                        <strong>{getClaimLabel(item)}</strong>
                        <p>
                          {isAllowed
                            ? "Allowed by job policy"
                            : isSuggested
                              ? `Replaced by ${getClaimLabel(replacement!)}`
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

                {firewallDecision.decision === "blocked" ? (
                  <div className="student-consent-warning decline" role="alert">
                    <span>×</span>
                    <div>
                      <strong>Nothing can be shared</strong>
                      <p>{firewallDecision.reason}</p>
                    </div>
                  </div>
                ) : !usableCredential ? (
                  <div className="student-consent-warning">
                    <span>!</span>
                    <div>
                      <strong>No usable credential</strong>
                      <p>
                        You don&apos;t have a valid credential that can answer this
                        request.
                      </p>
                    </div>
                  </div>
                ) : (
                  notProvable.length > 0 && (
                    <div className="student-consent-warning">
                      <span>!</span>
                      <div>
                        <strong>Partial proof</strong>
                        <p>
                          Your credential cannot prove:{" "}
                          {notProvable.map(getClaimLabel).join(", ")}. The company
                          will see that these were requested but not proven.
                        </p>
                      </div>
                    </div>
                  )
                )}

                {error && (
                  <p role="alert" className="student-demo-note">
                    {error}
                  </p>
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
                    disabled={!usableCredential || firewallDecision.decision === "blocked"}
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
                  <strong>{jobTitle}</strong>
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
              No academic proof will be sent. The recruiter is told that
              you declined.
            </p>

            <div className="student-modal-actions">
              <button
                className="student-review-button"
                onClick={() => setShowDeclineConfirmation(false)}
                disabled={declining}
              >
                Go back
              </button>

              <button
                className="student-decline-button"
                onClick={handleDecline}
                disabled={declining}
              >
                {declining ? "Declining..." : "Confirm decline"}
              </button>
            </div>
          </section>
        </div>
      )}
    </main>
  );
}
