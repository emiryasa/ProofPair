"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";

import {
  getCredentialImportPreview,
  isIntegrationPendingError,
} from "@/lib/student/api-adapter";

import { saveStudentCredential } from "@/lib/student/storage";

import type {
  CredentialImportPreview,
  StoredCredential,
} from "@/lib/student/models";

import "../../student.css";

export default function StudentImportPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();

  const [preview, setPreview] =
    useState<CredentialImportPreview | null>(null);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let mounted = true;

    async function loadPreview() {
      try {
        const result = await getCredentialImportPreview(params.id);

        if (mounted) {
          setPreview(result);
        }
      } catch (err) {
        if (mounted) {
          setError(
            isIntegrationPendingError(err)
              ? "Credential relay integration is pending. The import link cannot be verified yet."
              : "This link expired or was already used."
          );
        }
      } finally {
        if (mounted) setLoading(false);
      }
    }

    void loadPreview();

    return () => {
      mounted = false;
    };
  }, [params.id]);

  const handleSave = async () => {
    if (!preview) return;

    setSaving(true);
    setError("");

    try {
      const stored: StoredCredential = {
        id: preview.credential.statusId,
        universityName: preview.universityName,
        issuedAt: preview.issuedAt,
        credential: preview.credential,
        importedAt: Date.now(),
      };

      await saveStudentCredential(stored);

      router.push("/student");
    } catch {
      setError("Unable to save this credential to your wallet.");
    } finally {
      setSaving(false);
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
              <h1>Import credential</h1>
              <p>
                Review the credential before saving it to your local wallet.
              </p>
            </div>
          </section>

          <section className="student-panel">
            {loading && (
              <p>Loading credential preview...</p>
            )}

            {!loading && error && (
              <div role="alert">
                <h3>Unable to import credential</h3>
                <p>{error}</p>

                <button
                  className="student-review-button"
                  onClick={() => router.push("/student")}
                >
                  Back to wallet
                </button>
              </div>
            )}

            {!loading && preview && (
              <>
                <div className="student-panel-heading">
                  <div>
                    <h3>Credential preview</h3>
                    <p>
                      Issued by {preview.universityName}
                    </p>
                  </div>
                  <span className="student-status student-status-pending">
                    Not yet verified
                  </span>
                </div>

                <div className="student-credential-details">
                  <div>
                    <span>University</span>
                    <strong>{preview.universityName}</strong>
                  </div>

                  <div>
                    <span>Issued on</span>
                    <strong>
                      {new Date(preview.issuedAt).toLocaleDateString()}
                    </strong>
                  </div>
                </div>

                <div className="student-review-section">
                  <h3>Included claims</h3>

                  <div className="student-request-claims">
                    {preview.claims.map((claim) => (
                      <span
                        className="student-normal-claim"
                        key={claim}
                      >
                        {claim}
                      </span>
                    ))}
                  </div>
                </div>

                <p className="student-demo-note">
                  Saving this credential does not verify its issuer
                  signature or revocation status.
                </p>

                {error && (
                  <p role="alert">{error}</p>
                )}

                <div className="student-modal-actions">
                  <button
                    className="student-decline-button"
                    onClick={() => router.push("/student")}
                    disabled={saving}
                  >
                    Cancel
                  </button>

                  <button
                    className="student-approve-button"
                    onClick={handleSave}
                    disabled={saving}
                  >
                    {saving
                      ? "Saving..."
                      : "Save to my wallet"}
                  </button>
                </div>
              </>
            )}
          </section>
        </div>
      </div>
    </main>
  );
}
