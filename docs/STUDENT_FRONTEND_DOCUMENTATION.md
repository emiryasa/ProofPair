# ProofPair Student Backend Implementation Guide

**Audience:** Backend and smart-contract developers  
**Frontend:** Next.js 15 / React 19 / TypeScript  
**Purpose:** Implement the server-side services required by the existing Student Workspace without changing its user-facing flow unnecessarily.

> **Implementation status note:** The frontend contains student UI, browser-side storage, wallet utilities, request-flow components, and an API adapter. Several adapter methods intentionally report that backend integration is pending. This document specifies the backend work needed to connect those flows. It does not claim that the APIs or blockchain operations already exist.

---

## 1. Student Workspace responsibilities

The Student Workspace lets a student:

1. Initialize and use a browser-side student wallet.
2. Import an academic credential issued by a university.
3. View credential metadata and revocation status.
4. Receive a recruiter verification request.
5. Verify the recruiter and the request's authenticity.
6. Evaluate requested data against the job policy and privacy rules.
7. Review exactly which claims would be disclosed.
8. Give explicit consent or decline.
9. Generate and submit a disclosure proof.
10. View and export a history of successful disclosures.

The backend must never treat a UI state, local-storage record, QR payload, or client-provided claim list as proof of authenticity.

## 2. Existing frontend contract

The shared types are defined in `packages/core/src/types.ts`. Keep the backend DTOs compatible with these concepts.

### 2.1 Claim types

```ts
type ClaimKey =
  | "degree_cs"
  | "gpa_gte_7"
  | "gpa_gte_8"
  | "grad_year_2025_2026"
  | "active_student";

type RequestedItem =
  | ClaimKey
  | "full_transcript"
  | "exact_gpa"
  | "date_of_birth"
  | "home_address";
```

`RequestedItem` includes sensitive/raw-data requests that are not automatically shareable claims. The backend firewall must explicitly reject or block disallowed items.

### 2.2 Credential model

```ts
interface Credential {
  issuer: Address;
  statusId: Hex;
  merkleRoot: Hex;
  claims: Array<{
    key: ClaimKey;
    value: boolean;
    salt: Hex;
  }>;
  signature: Hex;
  issuedAt: number;
}
```

The credential's issuer signature, status/revocation state, Merkle root, claim membership, and proof material must be verified by trusted backend or contract logic. Do not accept a credential merely because it passes JSON shape validation.

### 2.3 Request and result models

```ts
interface VerificationRequest {
  jobId: bigint;
  policyVersion: number;
  recruiter: Address;
  requested: RequestedItem[];
  nonce: Hex;
  expiresAt: number;
  signature: Hex;
}

type RecruiterCheckResult =
  | { status: "verified"; companyName: string; jobTitle: string }
  | {
      status: "unverified";
      reason:
        | "unknown_company"
        | "not_authorized"
        | "expired"
        | "bad_signature";
    };

type FirewallDecision =
  | { decision: "allowed"; claims: ClaimKey[] }
  | { decision: "blocked"; blocked: RequestedItem[]; reason: string }
  | {
      decision: "suggest_minimal";
      blocked: RequestedItem[];
      suggested: ClaimKey[];
    };
```

The frontend may display these results, but the backend must independently enforce every decision again when a proof is submitted.

### 2.4 Other shared types

The existing shared package also defines `DisclosureRecord`, `PrivacyWarning`, `DisclosureProof`, and `ProofCheckResult`. Reuse these concepts rather than inventing incompatible representations.

## 3. Frontend modules to integrate

| Frontend module | Responsibility | Backend integration |
|---|---|---|
| `apps/web/src/lib/student/api-adapter.ts` | Student service boundary | Replace pending methods with real HTTP/RPC calls |
| `apps/web/src/lib/student/models.ts` | Student-facing DTOs and result types | Keep DTOs aligned with API schemas |
| `apps/web/src/lib/student/storage.ts` | IndexedDB wallet, credentials and history storage | Keep browser-local storage; server stores authoritative records |
| `apps/web/src/lib/student/wallet.ts` | Browser WebCrypto key generation and signing helpers | Define and validate the server-facing signature protocol |
| `apps/web/src/app/student/page.tsx` | Student dashboard and credential UI | Load credentials/status and route to workflows |
| `apps/web/src/app/student/import/[id]/page.tsx` | Credential import preview | Resolve a one-time import relay/token |
| `apps/web/src/app/student/request/[id]/page.tsx` | Recruiter request and consent workflow | Request lookup, checks, firewall, proof submission |
| `apps/web/src/app/student/history/page.tsx` | Disclosure history | Read/export/clear history under student authorization |
| `apps/web/src/lib/student/components/QrScanner.tsx` | QR scanning | QR contains a validated URL/token; never trust QR content directly |
| `apps/web/src/lib/student/components/Stepper.tsx` | Flow presentation | No direct backend responsibility |

Check the current source tree before relying on exact method signatures; this guide describes the integration boundary and expected behavior.

## 4. Required backend services and endpoints

The routes below are a proposed REST contract. If the backend already uses a different route convention, preserve the semantics and map the frontend adapter to it.

### 4.1 Credential import

| Method | Endpoint | Purpose |
|---|---|---|
| `GET` | `/api/student/credential-imports/{relayId}` | Resolve an import relay and return a safe preview |
| `POST` | `/api/student/credentials/import` | Verify and import a credential |
| `GET` | `/api/student/credentials` | List credentials owned by the authenticated student |
| `GET` | `/api/student/credentials/{credentialId}/status` | Return verified, revoked, expired, or unknown status |
| `DELETE` | `/api/student/credentials/{credentialId}` | Remove the student's local/server association where supported |

Import requirements:
- Relay IDs must be unguessable, short-lived, single-use, and scoped to the intended student/session where possible.
- Validate issuer identity against a trusted university registry.
- Verify issuer signature and credential structure.
- Verify claim schema, Merkle root, issuance time, and revocation/status state.
- Prevent replay and duplicate import abuse.
- Return a normalized credential record and verification result.
- Do not store unnecessary transcript or raw academic data.

### 4.2 Recruiter request retrieval and validation

| Method | Endpoint | Purpose |
|---|---|---|
| `GET` | `/api/student/verification-requests/{requestId}` | Retrieve request metadata |
| `POST` | `/api/student/verification-requests/{requestId}/validate` | Validate signature, expiry, job policy and recruiter authorization |

Validation must check:
- Request signature and signer.
- Request nonce and replay state.
- Expiration.
- Company and job existence.
- Policy version and policy hash.
- Recruiter's authorization for that company/job.
- Requested items against the immutable policy version.

Return a typed result. Never return `verified` based only on a recruiter address supplied by the browser.

### 4.3 Privacy firewall and history analysis

| Method | Endpoint | Purpose |
|---|---|---|
| `POST` | `/api/student/privacy/evaluate` | Evaluate requested items against policy and credential |
| `POST` | `/api/student/privacy/history-check` | Detect repeated or narrowing disclosures |

The firewall should:
1. Separate approved boolean claims from raw/sensitive items.
2. Enforce the job's allowed claim set.
3. Enforce credential availability and validity.
4. Reject unsupported claim transformations.
5. Return `allowed`, `blocked`, or `suggest_minimal`.
6. Return a reason for every blocked item.
7. Detect cumulative disclosure risks using prior successful disclosure records.

Do not infer that `full_transcript`, `exact_gpa`, date of birth, or home address can be replaced by a boolean claim unless a formally approved policy defines that mapping. The existing shared types do not define a generic replacement map.

### 4.4 Consent, proof generation and submission

| Method | Endpoint | Purpose |
|---|---|---|
| `POST` | `/api/student/verification-requests/{requestId}/proof` | Create or prepare a disclosure proof after consent |
| `POST` | `/api/student/verification-requests/{requestId}/submit` | Verify and submit the proof |
| `GET` | `/api/student/disclosures` | List successful disclosure receipts |
| `DELETE` | `/api/student/disclosures` | Clear permitted history records |

The consent boundary is mandatory:
- The user must see the company, job, requested items, allowed claims, blocked items, and final disclosure set.
- Consent must be explicit and bound to the request ID, nonce, policy version, credential, and exact claim set.
- The server must reject a proof whose claims differ from the consented set.
- A decline must not create a disclosure proof or a successful disclosure receipt.
- Submission must be idempotent. Repeated requests must not create duplicate disclosures.
- Persist a receipt only after proof verification and the required transaction/verification result succeeds.

### 4.5 Proof verification

Use the existing `DisclosureProof` and `ProofCheckResult` concepts. Verify:
- Credential issuer and credential signature.
- Credential revocation/status.
- Merkle inclusion for every disclosed claim.
- Request nonce binding.
- Request expiry and policy version.
- Exact claim allowlist.
- Proof replay protection.

Return a typed result such as `valid: true` with verified claims, or `valid: false` with a safe reason. Never accept a client-supplied `valid: true`.

## 5. Suggested backend domain model

Adapt names and types to the backend stack. These are logical entities, not a demand to create one table per item.

### Student
- `id`
- `user_id` / authentication subject
- `wallet_address` (if applicable)
- `created_at`, `updated_at`

### Credential
- `id`
- `student_id`
- `issuer_address`
- `status_id`
- `merkle_root`
- `credential_payload` (encrypted or minimized; avoid storing raw secrets unnecessarily)
- `signature`
- `issued_at`
- `verified_at`
- `revocation_status`
- `created_at`

### VerificationRequest
- `id`
- `job_id`
- `policy_version`
- `company_id`
- `recruiter_address`
- `requested_items`
- `nonce`
- `expires_at`
- `signature`
- `status`
- `created_at`

### Consent
- `id`
- `student_id`
- `request_id`
- `credential_id`
- `approved_claims`
- `policy_version`
- `request_nonce`
- `consented_at`
- `consent_signature` or equivalent auditable evidence

### Disclosure
- `id`
- `student_id`
- `request_id`
- `company_id`
- `job_id`
- `credential_id`
- `claims`
- `proof_reference` (avoid storing sensitive proof material in plaintext if not needed)
- `transaction_hash` (nullable until available)
- `status`
- `created_at`

### Privacy disclosure index
Store only the minimum metadata required to detect repeated disclosures, such as company, claim keys, and timestamps. Avoid retaining the underlying academic values.

## 6. Security requirements

- Authenticate every student endpoint and authorize access to the student's own resources.
- Never trust `studentId`, `companyId`, role, or wallet address from an untrusted request body without binding it to the authenticated identity.
- Use HTTPS, strict CORS, rate limits, request-size limits, and schema validation.
- Protect relay IDs and request nonces against guessing, replay, and reuse.
- Use server-side signature and proof verification.
- Keep private keys client-side where the design requires self-custody. Never request or log a student's private key.
- Treat browser IndexedDB as untrusted and device-local, not as a secure server database.
- Avoid logging credential payloads, salts, private keys, transcripts, or sensitive claim values.
- Apply audit logging to security decisions without leaking private academic information.
- Use idempotency keys for proof submission and transaction relaying.
- Define retention/deletion behavior for credentials, consent records, and disclosure receipts.

## 7. Error contract

Return consistent errors. Suggested shape:

```json
{
  "code": "REQUEST_EXPIRED",
  "message": "This verification request has expired.",
  "details": {}
}
```

Suggested codes:
- `UNAUTHENTICATED`
- `FORBIDDEN`
- `CREDENTIAL_INVALID`
- `CREDENTIAL_REVOKED`
- `ISSUER_UNTRUSTED`
- `REQUEST_NOT_FOUND`
- `REQUEST_EXPIRED`
- `REQUEST_SIGNATURE_INVALID`
- `RECRUITER_NOT_AUTHORIZED`
- `POLICY_VERSION_MISMATCH`
- `CLAIM_NOT_ALLOWED`
- `CONSENT_REQUIRED`
- `CONSENT_MISMATCH`
- `PROOF_INVALID`
- `NONCE_REPLAYED`
- `RATE_LIMITED`
- `INTEGRATION_UNAVAILABLE`

Do not expose internal stack traces or cryptographic secrets.

## 8. Integration sequence

1. Agree authentication/session identity and wallet ownership model.
2. Freeze API DTOs and error codes with the frontend team.
3. Implement university/issuer registry and credential verification.
4. Implement credential import and status/revocation lookup.
5. Implement company/job policy lookup and recruiter authorization.
6. Implement signed verification request creation and validation.
7. Implement privacy firewall and disclosure-history analysis.
8. Implement explicit consent binding.
9. Implement proof generation/verification and submission.
10. Implement disclosure receipt/history endpoints.
11. Replace pending methods in `student/api-adapter.ts`.
12. Add integration tests and run the student workflow end-to-end.

## 9. Acceptance criteria

- An invalid or untrusted credential cannot be imported as verified.
- A revoked credential cannot be used for disclosure.
- An expired, replayed, or incorrectly signed request is rejected.
- An unauthorized recruiter cannot obtain a valid request.
- A claim outside the job policy cannot be disclosed.
- Raw sensitive items are blocked unless a specifically approved protocol allows them.
- No proof is submitted without explicit consent.
- The submitted proof matches the exact consented claims and request nonce.
- A successful disclosure appears in history only after verification succeeds.
- A student cannot read or delete another student's records.
- Browser refresh does not silently fabricate a wallet or credential state.

## 10. Open decisions to settle with the team

- Which authentication provider/session identity is authoritative?
- Are credentials stored only in the student's browser, in backend encrypted storage, or both?
- Which service creates university-signed credentials?
- Which component generates zero-knowledge proofs: browser, backend worker, or dedicated prover?
- Which contracts and events are authoritative for policy versions, revocation, and proof verification?
- What exactly does “clear history” delete: local display cache, server index, or both? Immutable on-chain events cannot be erased.
- What is the agreed mapping from a QR code to an import relay or verification request?

Resolve these decisions before implementing production endpoints.
