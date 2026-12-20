import Link from "next/link";
import type { ReactNode } from "react";
import "./student.css";

/** The single-column frame of the pages a QR code opens, made for phones. */
export function StudentShell({ overline, title, children }: { overline: string; title: string; children: ReactNode }) {
  return (
    <main className="student-dashboard justify-center">
      <div className="w-full max-w-xl p-4!">
        <Link href="/student" className="student-brand mb-6!">
          <span className="student-brand-icon">◇</span>
          ProofPair
        </Link>
        <section className="student-modal w-full! max-h-none!">
          <div className="student-modal-heading">
            <div>
              <span className="student-modal-overline">{overline}</span>
              <h2>{title}</h2>
            </div>
          </div>
          {children}
        </section>
      </div>
    </main>
  );
}

export function Notice({ tone, title, children }: { tone: "good" | "warn" | "bad"; title: string; children?: ReactNode }) {
  const className =
    tone === "good" ? "student-firewall-notice" : `student-consent-warning ${tone === "bad" ? "decline" : ""}`;
  return (
    <div className={className} role={tone === "good" ? "status" : "alert"}>
      <span>{tone === "good" ? "✓" : tone === "warn" ? "!" : "✗"}</span>
      <div>
        <strong>{title}</strong>
        {children && <p>{children}</p>}
      </div>
    </div>
  );
}

export const BackToWallet = ({ label = "Back to wallet" }: { label?: string }) => (
  <div className="student-modal-actions">
    <Link href="/student" className="student-review-button flex flex-1 items-center justify-center">
      {label}
    </Link>
  </div>
);
