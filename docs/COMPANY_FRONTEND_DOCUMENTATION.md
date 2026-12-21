# ProofPair Company Backend Implementation Guide

**Audience:** Backend and smart-contract developers  
**Frontend:** Next.js 15 / React 19 / TypeScript  
**Purpose:** Implement the server-side and on-chain services required by the existing Company / Recruiter Workspace.

> **Implementation status note:** The company frontend contains a dashboard, job-policy UI, recruiter-related UI, request UI, wallet connection controls, and a company API module. The visible dashboard currently includes demo-oriented labels/data. This document defines the backend capabilities required to replace demo behavior. Confirm exact DTOs and method names against the current source before coding.

---

## 1. Company Workspace responsibilities

The Company Workspace supports the hiring-verification lifecycle:

1. Connect a company/recruiter wallet.
2. Confirm the supported network (the current UI labels Base Sepolia).
3. Create a job and define eligibility requirements.
4. Publish/lock a versioned job policy.
5. Authorize recruiters to act for the company and job.
6. Create a signed candidate verification request.
7. Track request status and proof outcomes.
8. Verify candidate disclosure proofs.
9. View job policies, authorized recruiters, and request activity.

The company must not be able to request arbitrary student data. A request must be constrained by a versioned policy and the Privacy Firewall.

## 2. Existing frontend behavior and domain clues

The current company dashboard source shows:
- Company workspace branding and a connected-wallet control.
- A Base Sepolia testnet indicator and a network mismatch message.
- Dashboard metrics for total job policies, locked policies, authorized recruiters, and pending requests.
- Job policy cards with title, description, version, recruiter count, and a locked state.
- A “Create job” action.
- A “New request” action, disabled when there are no jobs.
- Overview sections for recent job policies and verification requests.
- A requests area with statuses such as `Waiting`.

These are UI concepts. Demo counters or local arrays are not authoritative backend state.

The shared core types in `packages/core/src/types.ts` include:

```ts
type ClaimKey =
  | "degree_cs"
  | "gpa_gte_7"
  | "gpa_gte_8"
  | "grad_year_2025_2026"
  | "active_student";

interface JobPolicyView {
  jobId: bigint;
  version: number;
  company: Address;
  title: string;
  allowedClaims: ClaimKey[];
  policyHash: Hex;
}

interface VerificationRequest {
  jobId: bigint;
  policyVersion: number;
  recruiter: Address;
  requested: RequestedItem[];
  nonce: Hex;
  expiresAt: number;
  signature: Hex;
}
```

The shared package also defines `RecruiterCheckResult`, `DisclosureProof`, and `ProofCheckResult`. Use these shared types as the domain baseline.

## 3. Frontend modules to integrate

| Frontend module | Responsibility | Backend integration |
|---|---|---|
| `apps/web/src/app/company/page.tsx` | Company dashboard and overview | Load jobs, recruiters, requests and metrics |
| `apps/web/src/app/company/company.css` | Presentation only | No backend responsibility |
| `apps/web/src/app/company/jobs/` | Job-related route(s) | Job create/read/update/version APIs |
| `apps/web/src/lib/company/` | Company integration boundary | Replace demo/pending behavior with API and chain calls |
| `packages/core/src/types.ts` | Shared types | Keep API DTOs aligned |
| `packages/core/src/contracts.ts` | Chain ID and contract configuration | Supply deployed contract addresses and chain config |

Inspect the current `apps/web/src/lib/company/` files to map exact function names before implementation. Avoid duplicating business rules in React components.

## 4. Required backend services and endpoints

The paths below are a proposed REST contract. If the backend already uses a different convention, preserve the semantics and adapt the frontend service layer.

### 4.1 Company profile and wallet binding

| Method | Endpoint | Purpose |
|---|---|---|
| `GET` | `/api/company/me` | Resolve company profile for authenticated wallet/user |
| `POST` | `/api/company/wallet/challenge` | Issue a short-lived wallet ownership challenge |
| `POST` | `/api/company/wallet/verify` | Verify wallet signature and bind wallet to company account |
| `GET` | `/api/company/dashboard` | Return dashboard summary |

Requirements:
- Verify wallet ownership with a nonce-based signature challenge.
- Consume each challenge once and expire it quickly.
- Do not treat `isConnected` in the browser as authenticated company identity.
- Validate the chain ID for chain operations; the current UI indicates Base Sepolia (`84532` is present in the shared core configuration).
- Resolve company identity through a trusted account/registry mapping, not a display name sent by the browser.

### 4.2 Job creation and policy management

| Method | Endpoint | Purpose |
|---|---|---|
| `POST` | `/api/company/jobs` | Create a draft job |
| `GET` | `/api/company/jobs` | List company jobs and policy summaries |
| `GET` | `/api/company/jobs/{jobId}` | Get job details and policy versions |
| `PATCH` | `/api/company/jobs/{jobId}` | Update editable job metadata |
| `POST` | `/api/company/jobs/{jobId}/policies` | Create a new policy version |
| `POST` | `/api/company/jobs/{jobId}/policies/{version}/publish` | Publish/lock a policy version |
| `GET` | `/api/company/jobs/{jobId}/policies/{version}` | Retrieve exact immutable policy version |

A job policy should contain:
- Job/company identity.
- Job title and optional description/metadata.
- Explicit `allowedClaims` from the supported `ClaimKey` enum.
- Policy version.
- Canonical serialized policy and deterministic `policyHash`.
- Status (`draft`, `published`, `locked`, or equivalent).
- Creator and timestamps.
- On-chain transaction reference when anchored.

Policy rules:
- Reject unknown claim keys.
- Reject duplicate claims or normalize them deterministically.
- Canonicalize field order before hashing.
- Once published/locked, do not mutate the version. Create a new version instead.
- Keep historical versions available because requests bind to a specific version.
- Never allow a frontend-supplied policy hash to be accepted without recomputation/verification.

### 4.3 Recruiter authorization

| Method | Endpoint | Purpose |
|---|---|---|
| `POST` | `/api/company/jobs/{jobId}/recruiters` | Authorize recruiter |
| `GET` | `/api/company/jobs/{jobId}/recruiters` | List authorized recruiters |
| `DELETE` | `/api/company/jobs/{jobId}/recruiters/{address}` | Revoke recruiter authorization |
| `GET` | `/api/company/recruiters/authorization` | Check current wallet authorization |

Authorization must be scoped to the company and, where applicable, a job/policy. Record:
- Company ID/address.
- Job ID or explicit company-wide scope.
- Recruiter wallet address.
- Role/permissions.
- Granting actor.
- Effective and revoked timestamps.
- On-chain transaction reference if authorization is anchored on-chain.

Every request-creation operation must check current authorization. Revocation must prevent future requests; define how already-issued requests are treated.

### 4.4 Verification request creation

| Method | Endpoint | Purpose |
|---|---|---|
| `POST` | `/api/company/jobs/{jobId}/verification-requests` | Create a candidate request |
| `GET` | `/api/company/verification-requests` | List company requests |
| `GET` | `/api/company/verification-requests/{requestId}` | View request details and status |
| `POST` | `/api/company/verification-requests/{requestId}/cancel` | Cancel an eligible pending request |

A request should include:
- Job ID.
- Exact policy version.
- Recruiter wallet address.
- Requested items.
- Cryptographically random nonce.
- Expiry.
- Signature from the authorized recruiter or an explicitly defined signing service.
- Candidate routing/relay identifier, if used.
- Creation timestamp and lifecycle status.

Request creation must:
1. Authenticate the company/recruiter.
2. Verify recruiter authorization for the job.
3. Load the exact published policy version.
4. Validate each requested item against the policy and supported claim model.
5. Reject unsupported sensitive/raw-data requests.
6. Generate a unique nonce and expiry.
7. Sign the canonical request payload.
8. Persist the request and return a QR/deep-link payload for the student.

Do not permit the client to change the policy version, recruiter identity, nonce, or expiry after signing.

### 4.5 Proof receipt and verification

| Method | Endpoint | Purpose |
|---|---|---|
| `POST` | `/api/company/verification-requests/{requestId}/proofs` | Receive a student proof or proof reference |
| `GET` | `/api/company/verification-requests/{requestId}/result` | Retrieve verification result |
| `GET` | `/api/company/disclosures` | List verified disclosure summaries |

Verify:
- Request exists, is not expired, and has not been consumed.
- Request nonce matches the proof.
- Policy version is the one bound to the request.
- Recruiter and company authorization were valid at the required point in time.
- Credential issuer and signature are valid.
- Credential is not revoked.
- Merkle inclusion proofs are valid.
- Disclosed claims are a subset of the policy's allowed claims.
- Proof is bound to the exact request and cannot be replayed.

Return only the minimum result needed by the recruiter. Do not return the student's full credential, transcript, salts, or private values.

## 5. Suggested backend domain model

Adapt the entities to the backend's existing database and ORM.

### Company
- `id`
- `name`
- `registered_address`
- `status`
- `created_at`, `updated_at`

### CompanyWallet
- `id`
- `company_id`
- `address`
- `chain_id`
- `verified_at`
- `status`

### Job
- `id`
- `company_id`
- `title`
- `description`
- `status`
- `created_by`
- `created_at`, `updated_at`

### JobPolicy
- `id`
- `job_id`
- `version`
- `allowed_claims`
- `canonical_payload`
- `policy_hash`
- `status`
- `created_by`
- `published_at`
- `transaction_hash`

Unique constraint: `(job_id, version)`.

### RecruiterAuthorization
- `id`
- `company_id`
- `job_id` (nullable only if company-wide scope is explicitly supported)
- `recruiter_address`
- `permissions`
- `granted_by`
- `granted_at`
- `revoked_at`
- `transaction_hash`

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
- `consumed_at`

### ProofVerification
- `id`
- `request_id`
- `proof_reference`
- `verified_claims`
- `result`
- `failure_reason`
- `transaction_hash`
- `verified_at`

Avoid storing unnecessary student identity or academic information in company tables.

## 6. Suggested lifecycle states

Use explicit state transitions. Example:

### Job policy
`draft -> published/locked -> superseded`

Published versions remain immutable. A new policy is a new version, not an in-place edit.

### Recruiter authorization
`active -> revoked`

### Verification request
`created -> waiting_for_student -> proof_received -> verified`
or
`created -> waiting_for_student -> declined | expired | cancelled`
or
`proof_received -> rejected`

Define whether a request can be retried after a failed proof. Nonces should not be reusable unless the protocol explicitly creates a new request.

## 7. Security and integrity requirements

- Require authentication and authorization for every company endpoint.
- Bind wallet identity to an authenticated company account through signature challenges.
- Never trust a client-provided company ID or recruiter role.
- Verify chain ID and contract address against server configuration.
- Use deterministic policy hashing and immutable versioning.
- Use secure random nonces, expirations, and replay protection.
- Rate-limit job creation, recruiter management, and request creation.
- Validate all addresses, signatures, claim enums, and numeric ranges.
- Protect against cross-company access (IDOR).
- Do not expose student credential contents to company APIs.
- Keep audit records for policy changes, recruiter grants/revocations, request creation, and proof outcomes.
- Do not mark a policy as on-chain locked until the transaction is confirmed and the expected contract event/state is verified.
- Make transaction submission idempotent and reconcile pending/failed transactions.

## 8. Error contract

Suggested response:

```json
{
  "code": "RECRUITER_NOT_AUTHORIZED",
  "message": "This wallet is not authorized to create requests for the job.",
  "details": {}
}
```

Suggested codes:
- `UNAUTHENTICATED`
- `COMPANY_NOT_FOUND`
- `WALLET_NOT_VERIFIED`
- `WRONG_CHAIN`
- `JOB_NOT_FOUND`
- `POLICY_NOT_FOUND`
- `POLICY_ALREADY_LOCKED`
- `POLICY_VERSION_CONFLICT`
- `INVALID_CLAIM`
- `RECRUITER_NOT_AUTHORIZED`
- `REQUEST_EXPIRED`
- `REQUEST_ALREADY_CONSUMED`
- `REQUEST_SIGNATURE_INVALID`
- `PROOF_INVALID`
- `NONCE_REPLAYED`
- `TRANSACTION_PENDING`
- `TRANSACTION_FAILED`
- `RATE_LIMITED`
- `INTEGRATION_UNAVAILABLE`

## 9. Smart-contract integration boundary

The shared frontend config indicates Base Sepolia (`CHAIN_ID = 84532`) and contract addresses are currently undefined in the project context. Do not assume deployment addresses.

Before production integration:
1. Confirm deployed contract addresses and ABI versions.
2. Define which state is authoritative on-chain: policy hash/version, recruiter authorization, revocation, proof verification, or a subset.
3. Define events and finality/confirmation requirements.
4. Configure addresses by environment; never hardcode production secrets.
5. Verify emitted events and contract state after transactions.
6. Reconcile failed or dropped transactions.
7. Keep off-chain metadata in the backend database and anchor only the required hashes/identifiers.

The backend should expose a stable service interface to the frontend even if the underlying chain calls are handled by a worker or dedicated chain service.

## 10. Integration sequence

1. Confirm company authentication and wallet-binding design.
2. Confirm database ownership and tenant-isolation rules.
3. Implement company profile and dashboard summary.
4. Implement job CRUD and versioned policy creation.
5. Implement canonical policy hashing.
6. Implement policy publication/locking and transaction reconciliation.
7. Implement recruiter authorization and revocation.
8. Implement signed verification request creation.
9. Implement request lifecycle and status APIs.
10. Implement proof receipt and verification.
11. Replace demo data and pending methods in `apps/web/src/lib/company/`.
12. Connect dashboard metrics to persisted backend data.
13. Add integration tests across company and student flows.

## 11. Acceptance criteria

- A company cannot access another company's jobs or requests.
- An unverified wallet cannot perform privileged company actions.
- A job policy has a deterministic hash and monotonically increasing version.
- A locked policy version cannot be silently modified.
- Only an authorized recruiter can create a request.
- A request binds to a published policy version and has a unique nonce and expiry.
- Unsupported or disallowed requested items are rejected before signing.
- A proof is accepted only when all request, policy, issuer, revocation, nonce, and Merkle checks pass.
- Company UI metrics reflect persisted records, not hardcoded demo arrays.
- A request cannot be consumed twice.
- The company receives only the verified claim result, not unnecessary student data.

## 12. Open decisions to settle with the team

- Is company identity a database entity, an on-chain registry entry, or both?
- Are recruiter permissions stored on-chain, off-chain, or mirrored?
- Does a job policy lock require an on-chain transaction, backend approval, or both?
- Who signs verification requests: recruiter wallet directly or a backend signing service?
- Which contract verifies disclosure proofs?
- What is the required transaction confirmation/finality policy?
- How are candidates identified/routed without exposing personal data?
- What should happen to pending requests when a recruiter is revoked or a policy is superseded?

Resolve these before treating the API contract as final.
