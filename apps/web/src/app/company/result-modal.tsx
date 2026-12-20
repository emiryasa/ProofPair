import { verifyDisclosureProof, type DisclosureProof, type ProofCheckResult } from "@proofpair/core";
import { useQuery } from "@tanstack/react-query";
import { chain, fromWire, type WireRequest } from "@/lib/api";
import { itemLabel } from "@/lib/claims";
import { errorMessage } from "@/lib/format";
import { Modal } from "./modal";

type Reason = Extract<ProofCheckResult, { valid: false }>["reason"];

/** In the order verifyDisclosureProof runs them: it stops at the first failure. */
const CHECKS: [Reason, string][] = [
  ["nonce_mismatch", "Proof matches this request"],
  ["bad_signature", "University signature is valid"],
  ["bad_merkle_proof", "Merkle proofs are valid"],
  ["bad_issuer", "Issuer is a registered university"],
  ["revoked", "Credential is not revoked"],
];

export function ResultModal({
  proof,
  request,
  onClose,
}: {
  proof: DisclosureProof;
  request: WireRequest;
  onClose: () => void;
}) {
  const { data, error, isFetching, refetch } = useQuery({
    queryKey: ["proof", request.nonce],
    queryFn: async () => {
      const result = await verifyDisclosureProof(proof, fromWire(request), chain());
      const issuer = await chain().getIssuerStatus(proof.credentialIssuer);
      return { result, issuerName: issuer.registered ? issuer.name : "Unknown issuer" };
    },
    // A revoked credential must never show an earlier result.
    gcTime: 0,
  });
  const result = data?.result;
  const failedAt = result && !result.valid ? CHECKS.findIndex(([reason]) => reason === result.reason) : CHECKS.length;
  const proven = result?.valid ? result.claims : [];
  const notProven = request.requested.filter((item) => !(proven as string[]).includes(item));

  return (
    <Modal overline="VERIFICATION RESULT" title="Candidate proof" text={data?.issuerName ?? "Verifying…"} onClose={onClose}>
      {error && <div className="company-error" role="alert">{errorMessage(error)}</div>}
      {result && (
        <>
          {result.valid ? (
            <div className="company-proof-success">
              <span>✓</span>
              <div>
                <strong>Proof verified</strong>
                <p>Checked against the registry on Base Sepolia.</p>
              </div>
            </div>
          ) : (
            <div className="company-error" role="alert">✗ This proof is not valid. Do not rely on it.</div>
          )}

          <h3 className="company-check-title">Verification checklist</h3>
          {CHECKS.map(([reason, label], i) => (
            <div className="company-check-row" key={reason}>
              <span className={i === failedAt ? "text-red-300!" : ""}>{i < failedAt ? "✓" : i === failedAt ? "✗" : "–"}</span>
              {label}
              {i > failedAt && " (not checked)"}
            </div>
          ))}

          {result.valid && (
            <>
              <h3 className="company-check-title">Proven facts</h3>
              <div className="company-claim-chips">
                {proven.map((claim) => (
                  <span key={claim}>✓ {itemLabel(claim)}</span>
                ))}
              </div>
              {notProven.length > 0 && (
                <p className="company-proof-footer">Requested but not proven: {notProven.map(itemLabel).join(", ")}</p>
              )}
            </>
          )}
          <p className="company-proof-footer">No documents or exact values were shared.</p>
        </>
      )}
      <button
        type="button"
        className="company-confirm company-full-button"
        disabled={isFetching}
        onClick={() => refetch()}
      >
        {isFetching ? "Verifying…" : "Verify again"}
      </button>
    </Modal>
  );
}
