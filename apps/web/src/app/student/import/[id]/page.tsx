"use client";

import { verifyCredential } from "@proofpair/core";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useParams, useRouter } from "next/navigation";
import { chain, receiveCredential } from "@/lib/api";
import { itemLabel } from "@/lib/claims";
import { errorMessage, formatDate } from "@/lib/format";
import { useAction } from "@/lib/hooks";
import { saveCredential } from "@/lib/student-store";
import { BackToWallet, Notice, StudentShell } from "../../shell";

export default function ImportPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { busy, error, run } = useAction();

  // The link works once, so never ask again for a credential we already hold.
  const received = useQuery({
    queryKey: ["import", id],
    queryFn: () => receiveCredential(id),
    staleTime: Infinity,
    gcTime: Infinity,
    retry: false,
  });
  const credential = received.data;
  // Separate from the download, so a failed chain read can be retried without losing the credential.
  const check = useQuery({
    queryKey: ["import-check", id],
    enabled: !!credential,
    queryFn: async () => {
      const result = await verifyCredential(credential!, chain());
      const issuer = await chain().getIssuerStatus(credential!.issuer);
      return { valid: result.valid, university: issuer.registered ? issuer.name : "" };
    },
  });

  const save = () =>
    run("Saving…", async () => {
      await saveCredential(credential!);
      await queryClient.invalidateQueries({ queryKey: ["student"] });
      router.push("/student");
    });

  const problem = received.error ?? check.error;
  return (
    <StudentShell overline="NEW CREDENTIAL" title="Save a credential to your wallet">
      {problem ? (
        <Notice tone="bad" title={errorMessage(problem)}>
          {check.error && "Keep this page open: the link cannot be used again."}
        </Notice>
      ) : !credential || !check.data ? (
        <p className="text-xs text-neutral-400">Checking the credential…</p>
      ) : !check.data.valid ? (
        <Notice tone="bad" title="This credential is not valid.">
          It was revoked, changed, or not signed by a registered university.
        </Notice>
      ) : (
        <>
          <Notice tone="good" title={check.data.university}>
            Registered university · issued on {formatDate(credential.issuedAt)}
          </Notice>
          <h3 className="student-consent-title">What this credential says about you</h3>
          {credential.claims.map((claim) => (
            <div className="student-consent-item" key={claim.key}>
              <span>{claim.value ? "✓" : "–"}</span>
              {itemLabel(claim.key)}
              {!claim.value && " (not met)"}
            </div>
          ))}
          <p className="student-demo-note">
            It is stored only in this browser. Clearing browser data deletes it, and this link works once.
          </p>
          {error && <Notice tone="bad" title={error} />}
          <div className="student-modal-actions">
            <button className="student-decline-button" onClick={() => router.push("/student")} disabled={!!busy}>
              Cancel
            </button>
            <button className="student-approve-button" onClick={save} disabled={!!busy}>
              {busy || "Save to my wallet"}
            </button>
          </div>
        </>
      )}
      {check.error && (
        <div className="student-modal-actions">
          <button className="student-approve-button" onClick={() => check.refetch()}>
            Try again
          </button>
        </div>
      )}
      {(received.error || check.data?.valid === false) && <BackToWallet />}
    </StudentShell>
  );
}
