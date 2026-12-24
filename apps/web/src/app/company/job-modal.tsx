import { CLAIM_KEYS, type ClaimKey } from "@proofpair/core";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { isAddress, type Hex } from "viem";
import { authorizeRecruiter, chain, publishNewVersion, revokeRecruiter, type OnSent } from "@/lib/api";
import { claimLabels } from "@/lib/claims";
import { errorMessage, formatDate, nowSeconds, shorten } from "@/lib/format";
import { useAction } from "@/lib/hooks";
import { ClaimCheckboxes } from "./claim-checkboxes";
import { Modal } from "./modal";
import type { CompanyJob } from "./use-company";

const inDays = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);

export function JobModal({
  job,
  onClose,
  onChanged,
}: {
  job: CompanyJob;
  onClose: () => void;
  /** Called after a confirmed transaction. Resolves once the job data is fresh. */
  onChanged: (message: string, hash: Hex) => Promise<void>;
}) {
  const [claims, setClaims] = useState<ClaimKey[]>(job.allowedClaims);
  const [recruiter, setRecruiter] = useState("");
  const [expiresOn, setExpiresOn] = useState(() => inDays(30));
  const { busy, error, setError, run } = useAction();

  const versions = useQuery({
    queryKey: ["versions", job.jobId.toString(), job.version],
    queryFn: () => chain().getPolicyVersions(job.jobId),
  });

  const transact = (message: string, send: (onSent: OnSent) => Promise<void>) =>
    run("Confirm in wallet…", async (setLabel) => {
      let hash: Hex = "0x";
      await send((sent) => {
        hash = sent;
        setLabel("Waiting for confirmation…");
      });
      await onChanged(message, hash);
    });

  const authorize = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const address = recruiter.trim();
    if (!isAddress(address)) return setError("Not a valid address.");
    // The end of the chosen day, in the local time zone.
    const expiresAt = Math.floor(new Date(`${expiresOn}T23:59:59`).getTime() / 1000);
    if (!(expiresAt > nowSeconds())) return setError("Choose a date that is not in the past.");
    transact("Recruiter authorized.", async (onSent) => {
      await authorizeRecruiter(job.jobId, address, expiresAt, onSent);
      setRecruiter("");
    });
  };

  return (
    <Modal
      overline={`JOB #${job.jobId}`}
      title={job.title}
      text={`Version ${job.version} locked on ${formatDate(job.lockedAt)} · policy hash ${shorten(job.policyHash)}`}
      onClose={onClose}
    >
      <h3 className="company-check-title">Version history</h3>
      {versions.isError && <div className="company-error">{errorMessage(versions.error)}</div>}
      {versions.data?.map((v) => (
        <div className="company-check-row" key={v.version}>
          <span>v{v.version}</span>
          {claimLabels(v.allowedClaims)}
        </div>
      ))}

      <h3 className="company-check-title">Recruiters</h3>
      {job.recruiters.length === 0 && <p className="company-proof-footer">No recruiters yet.</p>}
      {job.recruiters.map((r) => (
        <div className="company-check-row" key={r.address}>
          <code title={r.address}>{shorten(r.address)}</code>
          <div className={`company-status ${r.active ? "received" : "expired"}`}>
            {r.active ? `Active until ${formatDate(r.expiresAt)}` : r.expiresAt === 0 ? "Revoked" : "Expired"}
          </div>
          {job.owned && r.active && (
            <button
              type="button"
              className="company-view-button"
              disabled={!!busy}
              onClick={() =>
                transact("Recruiter revoked.", (onSent) => revokeRecruiter(job.jobId, r.address, onSent))
              }
            >
              Revoke
            </button>
          )}
        </div>
      ))}

      {job.owned && (
        <>
          <form onSubmit={authorize} className="mt-5!">
            <label className="company-field">
              Recruiter wallet address
              <input value={recruiter} onChange={(e) => setRecruiter(e.target.value)} placeholder="0x…" required />
            </label>
            <label className="company-field">
              Access expires on
              <input type="date" value={expiresOn} onChange={(e) => setExpiresOn(e.target.value)} required />
            </label>
            <button type="submit" className="company-confirm company-full-button" disabled={!!busy}>
              {busy || "Authorize recruiter"}
            </button>
          </form>

          <h3 className="company-check-title">Publish a new version</h3>
          <ClaimCheckboxes items={CLAIM_KEYS} selected={claims} onChange={setClaims} />
          <p className="company-proof-footer">Unanswered requests stop working. Recruiters need to send them again.</p>
          <button
            type="button"
            className="company-confirm company-full-button"
            disabled={!!busy || claims.length === 0}
            onClick={() =>
              transact("New policy version published.", (onSent) => publishNewVersion(job.jobId, claims, onSent))
            }
          >
            {busy || "♧ Lock & publish new version"}
          </button>
        </>
      )}
      {error && <div className="company-error" role="alert">{error}</div>}
    </Modal>
  );
}
