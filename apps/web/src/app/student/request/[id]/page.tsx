"use client";

import {
  checkCumulativeDisclosure,
  checkRecruiter,
  createDisclosureProof,
  evaluateRequest,
  smallerProof,
  type Credential,
  type RecruiterCheckResult,
} from "@proofpair/core";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useParams } from "next/navigation";
import { useState } from "react";
import { chain, getRequest, sendAnswer } from "@/lib/api";
import { claimLabels, itemLabel } from "@/lib/claims";
import { errorMessage, formatDate, nowSeconds } from "@/lib/format";
import { useAction } from "@/lib/hooks";
import { addHistory, getCredentials, getHistory } from "@/lib/student-store";
import { BackToWallet, Notice, StudentShell } from "../../shell";

const UNVERIFIED: Record<Extract<RecruiterCheckResult, { status: "unverified" }>["reason"], string> = {
  unknown_job: "This job does not exist.",
  unknown_company: "This company is not registered.",
  not_authorized: "This person is not authorized by the company for this job.",
  expired: "This request has expired.",
  bad_signature: "The request signature is invalid.",
};

const STEPS = ["Recruiter", "Firewall", "Consent", "Done"];

async function review(id: string) {
  const request = await getRequest(id);
  const check = await checkRecruiter(request, chain());
  if (check.status === "unverified") return { request, check };

  const decision = evaluateRequest(request, check.policy);
  const claims =
    decision.decision === "allowed" ? decision.claims : decision.decision === "suggest_minimal" ? decision.suggested : [];
  const warning = checkCumulativeDisclosure(await getHistory(), check.policy.company, claims);

  // The credential that proves the most of what is asked.
  let best: Credential | undefined;
  let provable: typeof claims = [];
  for (const credential of await getCredentials()) {
    const proves = claims.filter((key) => credential.claims.some((c) => c.key === key && c.value));
    if (proves.length > provable.length && !(await chain().isRevoked(credential.statusId, credential.issuer))) {
      best = credential;
      provable = proves;
    }
  }
  const notProvable = claims.filter((key) => !provable.includes(key));
  return { request, check, claims, warning, credential: best, provable, notProvable };
}

export default function RequestPage() {
  const { id } = useParams<{ id: string }>();
  const queryClient = useQueryClient();
  const [step, setStep] = useState(0);
  const [agreed, setAgreed] = useState(false);
  const [confirmDecline, setConfirmDecline] = useState(false);
  const [outcome, setOutcome] = useState<"shared" | "declined">("shared");
  const { busy, error, run } = useAction();

  const { data, error: loadError, refetch, isFetching } = useQuery({
    queryKey: ["review", id],
    queryFn: () => review(id),
    // The student must decide about what they were shown, so it never changes underneath them.
    staleTime: Infinity,
    gcTime: 0,
    retry: false,
  });

  if (!data) {
    return (
      <StudentShell overline="VERIFICATION REQUEST" title="Checking the recruiter">
        {loadError && !isFetching ? (
          <>
            <Notice tone="bad" title={errorMessage(loadError)} />
            <div className="student-modal-actions">
              <button className="student-approve-button" onClick={() => refetch()}>
                Try again
              </button>
            </div>
            <BackToWallet />
          </>
        ) : (
          <p className="text-xs text-neutral-400">Reading the registry on Base Sepolia…</p>
        )}
      </StudentShell>
    );
  }

  const { request, check } = data;
  if (check.status === "unverified") {
    return (
      <StudentShell overline="STEP 1 OF 4 · RECRUITER" title="✗ Unverified recruiter">
        <Notice tone="bad" title="Do not share anything.">
          {UNVERIFIED[check.reason]}
        </Notice>
        <BackToWallet label="Close" />
      </StudentShell>
    );
  }

  const { policy, companyName } = check;
  const { warning, credential, provable = [], notProvable = [], claims = [] } = data;

  const finish = async (shared: typeof provable) => {
    setOutcome(shared.length > 0 ? "shared" : "declined");
    setStep(3);
    await addHistory({
      requestId: id,
      company: policy.company,
      companyName,
      jobId: policy.jobId,
      jobTitle: policy.title,
      claims: shared,
      at: nowSeconds(),
    });
    await queryClient.invalidateQueries({ queryKey: ["student"] });
  };

  const share = () =>
    run("Sending…", async () => {
      await sendAnswer(id, createDisclosureProof(credential!, provable, request));
      await finish(provable);
    });
  const decline = () =>
    run("Declining…", async () => {
      await sendAnswer(id, { declined: true });
      await finish([]);
    });

  const declineButton = (
    <button className="student-decline-button" onClick={() => setConfirmDecline(true)} disabled={!!busy}>
      Decline request
    </button>
  );
  const titles = [
    "✓ Verified recruiter",
    `${companyName} requested`,
    "Confirm what you share",
    outcome === "shared" ? `✓ Proof sent to ${companyName}` : "Request declined",
  ];

  return (
    <StudentShell overline={`STEP ${step + 1} OF 4 · ${STEPS[step].toUpperCase()}`} title={titles[step]}>
      {step === 0 && (
        <>
          <Notice tone="good" title={companyName}>
            {policy.title} · policy v{policy.version} locked on {formatDate(policy.lockedAt)}
          </Notice>
          <div className="student-modal-actions">
            <button className="student-approve-button" onClick={() => setStep(1)}>
              Continue
            </button>
          </div>
        </>
      )}

      {step === 1 && (
        <>
          {request.requested.map((item) => {
            const replacement = smallerProof(item, policy);
            const allowed = (policy.allowedClaims as string[]).includes(item);
            return (
              <div className="student-review-claim" key={item}>
                <span>{allowed ? "✓" : replacement ? "⇄" : "✗"}</span>
                <div>
                  <strong>
                    {itemLabel(item)}
                    {replacement && ` → ${itemLabel(replacement)}`}
                  </strong>
                  <p>
                    {allowed
                      ? "Allowed by job policy"
                      : replacement
                        ? "Exact grades remain private"
                        : "Not part of this job's policy"}
                  </p>
                </div>
                <span
                  className={
                    allowed
                      ? "student-claim-label"
                      : replacement
                        ? "student-protected-label"
                        : "student-status student-status-declined"
                  }
                >
                  {allowed ? "Allowed" : replacement ? "Replaced" : "Blocked"}
                </span>
              </div>
            );
          })}

          {warning && (
            <Notice tone="warn" title="Additional disclosure detected">
              {warning.message} Already shared: {claimLabels(warning.previouslyShared)}.
            </Notice>
          )}
          {claims.length === 0 ? (
            <Notice tone="bad" title="Nothing can be shared">
              Nothing in this request is part of the job policy.
            </Notice>
          ) : !credential ? (
            <Notice tone="warn" title="You don't have a credential that can answer this request." />
          ) : (
            notProvable.length > 0 && (
              <Notice tone="warn" title={`Your credential cannot prove: ${claimLabels(notProvable)}`}>
                The company will see that this part was not proven.
              </Notice>
            )
          )}

          <div className="student-modal-actions">
            {declineButton}
            {credential && (
              <button className="student-approve-button" onClick={() => setStep(2)} disabled={!!busy}>
                Share minimal proof
              </button>
            )}
          </div>
        </>
      )}

      {step === 2 && (
        <>
          <h3 className="student-consent-title">You will share</h3>
          {provable.map((claim) => (
            <div className="student-consent-item" key={claim}>
              <span>✓</span>
              {itemLabel(claim)}
            </div>
          ))}
          <h3 className="student-consent-title">You will NOT share</h3>
          <p className="text-xs text-neutral-400">Exact GPA, transcript, name, student number.</p>
          <label className="mt-5! flex items-start gap-3 text-xs">
            <input type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} />
            I agree to share these facts with {companyName} for {policy.title}.
          </label>
          <div className="student-modal-actions">
            <button className="student-review-button" onClick={() => setStep(1)} disabled={!!busy}>
              Back
            </button>
            <button
              className="student-approve-button disabled:opacity-50"
              onClick={share}
              disabled={!agreed || !!busy}
            >
              {busy || "Confirm & send"}
            </button>
          </div>
        </>
      )}

      {step === 3 && (
        <>
          <Notice tone="good" title={`${companyName} · ${policy.title}`}>
            {outcome === "shared" ? `Shared: ${claimLabels(provable)}.` : "Nothing was shared."} Saved to your Privacy
            History.
          </Notice>
          <BackToWallet />
        </>
      )}

      {confirmDecline && step === 1 && (
        <div className="student-modal-actions items-center">
          <span className="flex-1 text-xs">Decline? You can answer a request only once.</span>
          <button className="student-review-button" onClick={() => setConfirmDecline(false)} disabled={!!busy}>
            Keep
          </button>
          <button className="student-confirm-decline" onClick={decline} disabled={!!busy}>
            {busy || "Yes, decline"}
          </button>
        </div>
      )}
      {error && <Notice tone="bad" title={error} />}
    </StudentShell>
  );
}
