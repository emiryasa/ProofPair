"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useMemo, useState } from "react";
import { isAddress } from "viem";
import { initialJobs } from "@/lib/company/demo-data";

export default function JobDetailsPage() {
  const params = useParams<{ jobId: string }>();

  const job = useMemo(
    () => initialJobs.find((item) => item.id === Number(params.jobId)),
    [params.jobId]
  );

  const [recruiterAddress, setRecruiterAddress] = useState("");
  const [expiryDate, setExpiryDate] = useState(() => {
    const date = new Date();
    date.setDate(date.getDate() + 30);
    return date.toISOString().slice(0, 10);
  });

  const [recruiters, setRecruiters] = useState<
    {
      id: number;
      address: string;
      expiresAt: string;
      status: "Active" | "Expired" | "Revoked";
    }[]
  >([]);

  const [formError, setFormError] = useState("");

  const addRecruiter = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFormError("");

    if (!isAddress(recruiterAddress.trim())) {
      setFormError("Enter a valid Ethereum wallet address.");
      return;
    }

    if (new Date(expiryDate) <= new Date()) {
      setFormError("Expiry date must be in the future.");
      return;
    }

    if (
      recruiters.some(
        (item) =>
          item.address.toLowerCase() === recruiterAddress.trim().toLowerCase()
      )
    ) {
      setFormError("This recruiter is already listed.");
      return;
    }

    setRecruiters((previous) => [
      ...previous,
      {
        id: Date.now(),
        address: recruiterAddress.trim(),
        expiresAt: expiryDate,
        status: "Active",
      },
    ]);

    setRecruiterAddress("");
  };

  const revokeRecruiter = (id: number) => {
    setRecruiters((previous) =>
      previous.map((item) =>
        item.id === id ? { ...item, status: "Revoked" } : item
      )
    );
  };

  if (!job) {
    return (
      <main style={{ padding: 40 }}>
        <h1>Job not found</h1>
        <Link href="/company">Back to dashboard</Link>
      </main>
    );
  }

  return (
    <main style={{ maxWidth: 1000, margin: "40px auto", padding: 24 }}>
      <Link href="/company">← Back to dashboard</Link>

      <header style={{ marginTop: 32 }}>
        <p>COMPANY / JOB POLICIES</p>
        <h1>{job.title}</h1>
        <p>{job.description}</p>
      </header>

      <section style={{ marginTop: 32 }}>
        <h2>Policy information</h2>
        <p>Policy version: {job.version}</p>
        <p>Policy status: {job.locked ? "Locked" : "Draft"}</p>
        <p>Authorized recruiters: {job.recruiters}</p>
      </section>

      <section style={{ marginTop: 32 }}>
        <h2>Allowed claims</h2>

        <ul>
          {job.claims.map((claim) => (
            <li key={claim}>{claim.replaceAll("_", " ")}</li>
          ))}
        </ul>
      </section>

      <section style={{ marginTop: 32 }}>
        <h2>Version history</h2>
        <p>Version {job.version} — Current policy</p>
      </section>

      <section style={{ marginTop: 40 }}>
        <h2>Recruiter management</h2>

        <p>Authorize recruiters to access this job policy.</p>

        <form
          onSubmit={addRecruiter}
          style={{
            display: "grid",
            gap: 16,
            maxWidth: 600,
            marginTop: 24,
          }}
        >
          <label>
            Recruiter wallet address

            <input
              value={recruiterAddress}
              onChange={(event) => setRecruiterAddress(event.target.value)}
              placeholder="0x..."
              style={{ display: "block", width: "100%", padding: 12 }}
            />
          </label>

          <label>
            Authorization expiry

            <input
              type="date"
              value={expiryDate}
              min={new Date().toISOString().slice(0, 10)}
              onChange={(event) => setExpiryDate(event.target.value)}
              style={{ display: "block", padding: 12 }}
            />
          </label>

          {formError && (
            <p role="alert" style={{ color: "#ef4444" }}>
              {formError}
            </p>
          )}

          <button type="submit">Add recruiter</button>
        </form>

        <h3 style={{ marginTop: 32 }}>Authorized recruiters</h3>

        {recruiters.length === 0 ? (
          <p>No recruiters have been added in this preview.</p>
        ) : (
          <div style={{ overflowX: "auto" }}>
            <table style={{ width: "100%", marginTop: 16 }}>
              <thead>
                <tr>
                  <th align="left">Wallet address</th>
                  <th align="left">Expires</th>
                  <th align="left">Status</th>
                  <th align="left">Action</th>
                </tr>
              </thead>

              <tbody>
                {recruiters.map((recruiter) => (
                  <tr key={recruiter.id}>
                    <td>{recruiter.address}</td>
                    <td>{recruiter.expiresAt}</td>
                    <td>{recruiter.status}</td>
                    <td>
                      {recruiter.status === "Active" && (
                        <button
                          type="button"
                          onClick={() => revokeRecruiter(recruiter.id)}
                        >
                          Revoke
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <p>
          Preview only. Recruiter authorization and revocation are not
          submitted to the blockchain or backend.
        </p>
      </section>
    </main>
  );
}