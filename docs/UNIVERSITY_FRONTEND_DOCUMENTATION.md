# ProofPair University Console — Functional & Backend Implementation Documentation

> **Document purpose:** Explain the current University Console implementation, every user-facing function and its state/data flow, and provide a backend implementation blueprint.
>
> **Source reviewed:** `UniversityPage` React/Next.js client component supplied for this task.
>
> **Important scope note:** This document describes the supplied frontend source. It does not claim that backend services, database tables, wallet authentication, credential signing, QR redemption, or blockchain transactions already exist. Proposed backend designs are explicitly marked **Proposed**.

---

## 1. Product overview

The University Console is the university-side issuer workspace in ProofPair. Its intended responsibilities are:

1. Connect a university issuer wallet.
2. Check whether the connected wallet is registered as an authorized issuer.
3. Create academic credential records.
4. Derive privacy-preserving eligibility claims from academic inputs.
5. Deliver a credential-import link and QR code to a student.
6. List and search issued credentials.
7. Revoke an active credential.
8. Display credential and issuer statistics.
9. Eventually anchor/sign credentials and revocations through wallet and blockchain integration.

### Current implementation status

The supplied component is primarily a **frontend preview**, not a production issuer integration.

| Capability | Current frontend behavior | Production backend required? |
|---|---|---|
| Wallet connection | Hard-coded demo address and state | Yes: wallet signature verification and issuer lookup |
| Issuer registration | Local `registered` / `unregistered` state | Yes: authoritative issuer registry |
| Issue credential | Creates a local object with a random ID | Yes: validation, persistence, signing and audit |
| GPA claims | Derived in browser from entered GPA | Yes: trusted source validation and policy evaluation |
| Credential list | React state, persisted to local storage | Yes: database-backed list and access control |
| Search | Filters currently loaded local records | Yes for scalable/paginated search |
| Revoke | Changes local status to `Revoked` | Yes: authorization, durable revocation and status publication |
| Import link | Uses a UUID and a 10-minute client-side expiry | Yes: secure one-time token creation and redemption |
| QR code | Renders the import URL | Backend must issue the URL/token; QR rendering can remain frontend |
| Download JSON | Downloads a preview JSON file | Yes if it must be an authoritative signed credential |
| Send to student | Uses browser share or clipboard | Backend needed for secure delivery tracking; email/SMS provider optional |
| Transaction demo | Simulates three waits; submits no transaction | Yes: wallet/contract integration |
| Dashboard counts | Calculated from local list | Yes: query from persisted records |

---

## 2. Page architecture and user journey

The component is a client-side React page. It uses React state and effects, `QRCodeSVG` from `qrcode.react`, and `university.css`.

### 2.1 High-level flow

```mermaid
flowchart TD
    A[Open University Console] --> B{Demo wallet connected?}
    B -- No --> C[Wallet connection gate]
    C --> D[Connect demo wallet]
    C --> E[Preview unregistered issuer]
    D --> F{Issuer registered?}
    E --> G[Unregistered issuer screen]
    F -- No --> G
    F -- Yes --> H[University dashboard]
    G --> I[Disconnect or preview registered state]
    I --> H
    H --> J{Workspace tab}
    J --> K[Issue Credential]
    J --> L[Issued Credentials]
    K --> M[Enter academic details]
    M --> N[Preview claims]
    N --> O[Create credential preview]
    O --> P[Success details, import link and QR]
    P --> Q[Download / share / transaction demo]
    L --> R[Search and inspect list]
    R --> S[Request revocation]
    S --> T[Confirmation modal]
    T --> U[Mark revoked in local state]
```

### 2.2 Main rendering states

`UniversityPage` conditionally renders three major screens:

1. **Disconnected:** `walletAddress` is `null`. The issuer workspace is hidden.
2. **Connected but unregistered:** a wallet address exists and `issuerRegistration === "unregistered"`. The console remains locked.
3. **Connected and registered:** the complete dashboard is rendered.

These are currently client-controlled preview states. A production backend must never trust a client-supplied registration state.

---

## 3. Data models currently used by the frontend

### 3.1 `Credential`

```ts
type Credential = {
  id: string;
  studentRef: string;
  degree: string;
  graduationYear: string;
  issuedAt: string;
  status: "Active" | "Revoked";
};
```

Field meaning:

| Field | Meaning | Backend recommendation |
|---|---|---|
| `id` | Current preview status/credential identifier | Use a database UUID as primary key; keep blockchain transaction/credential IDs separate |
| `studentRef` | University-provided student reference | Store encrypted or otherwise access-controlled; enforce issuer-scoped uniqueness if required |
| `degree` | Academic program/degree label | Validate against institution-specific program catalogue |
| `graduationYear` | Graduation year | Store as integer |
| `issuedAt` | Display date in the frontend | Store as UTC timestamp; format on client |
| `status` | `Active` or `Revoked` | Use an enum and an append-only status/audit history |

The component seeds three preview records in `initialCredentials`. They are sample data, not database records.

### 3.2 `CredentialSuccess`

```ts
type CredentialSuccess = {
  statusId: string;
  studentRef: string;
  degree: string;
  graduationYear: string;
  issuedAt: string;
  claims: { label: string; allowed: boolean }[];
  importToken: string;
  expiresAt: number;
};
```

This is a UI success payload. It combines credential details, derived claims and temporary import data. In production, do not return or persist a raw import token in general credential-list responses. Return it only once at issuance, store a hash server-side, and store the expiry as a timestamp.

### 3.3 Other frontend types

```ts
type Tab = "issue" | "credentials";
type TransactionState = "idle" | "loading" | "success" | "error";
type IssuerRegistrationState = "registered" | "unregistered";
```

`TransactionState` controls the transaction modal. `IssuerRegistrationState` is currently a local demo state and should be replaced by a server-authoritative issuer status.

---

## 4. State inventory

The following state is maintained inside `UniversityPage`.

| State | Initial value | Purpose |
|---|---|---|
| `activeTab` | `"issue"` | Selects issue or credentials workspace |
| `credentials` | `initialCredentials` | Local credential list |
| `storageReady` | `false` | Prevents saving before local storage has been read |
| `studentRef` | `""` | Student reference form value |
| `degree` | `"Computer Science"` | Selected degree |
| `gpa` | `"7.60"` | GPA input as text |
| `gradYear` | `"2027"` | Selected graduation year |
| `activeStudent` | `true` | Active-enrolment toggle |
| `issued` | `false` | Switches from form to success panel |
| `successDetails` | `null` | Holds latest preview issuance result |
| `transactionState` | `"idle"` | Transaction modal state |
| `transactionHash` | `""` | Transaction hash; remains empty in current demo |
| `transactionError` | `""` | Transaction failure message |
| `transactionStep` | `"Preparing transaction"` | Current demo progress label |
| `error` | `""` | Form/copy error display |
| `search` | `""` | Credential search query |
| `showConfirm` | `null` | ID of credential awaiting revocation confirmation |
| `walletAddress` | `null` | Demo connected wallet address |
| `issuerRegistration` | `"registered"` | Demo issuer registration result |

### 4.1 Derived values

- `numericGpa = Number(gpa)`
- `claims`: generated with `useMemo` from degree, GPA, student status and graduation year.
- `filteredCredentials`: filters `credentials` by student reference, ID or degree.
- `activeCount`: number of credentials with status `Active`.
- `revokedCount`: number of credentials with status `Revoked`.

---

## 5. Detailed function-by-function implementation

## 5.1 `CredentialQR`

**Purpose:** Display a QR code and import URL for the student.

**Inputs:**
- `importUrl`: URL encoded in the QR code.
- `studentRef`: student reference displayed beside the QR.

**Implementation:**
- Renders `QRCodeSVG` with size `190`, error-correction level `H`, margin enabled, white background and dark foreground.
- Displays the import URL as text.
- `handleCopy` writes the URL to `navigator.clipboard`.
- On success, shows “Link copied” for two seconds.
- On failure, displays a manual-copy error.
- Shows a message saying the link expires in 10 minutes and is preview-only.

**Backend work:**
- Generate a cryptographically secure, high-entropy import token on the server.
- Store only a hash of the token.
- Bind it to one credential and the intended student or student reference.
- Set a server-side expiry (10 minutes if retaining current product behavior).
- Make redemption atomic and one-time.
- Rate-limit attempts and avoid exposing whether arbitrary tokens exist.
- Return the import URL only to an authorized issuer immediately after issuance.

**Important:** A QR code is only a representation of the URL. It does not make the link secure; token lifecycle and redemption must be enforced by the backend.

## 5.2 `TransactionStatus`

**Purpose:** Render the transaction progress, success or failure modal.

**Props:** `state`, `step`, `error`, `hash`, `onRetry`, `onClose`.

**Behavior:**
- `idle`: renders nothing.
- `loading`: shows spinner, progress bar and current step.
- `success`: says the demo completed and explicitly states no blockchain transaction was submitted.
- If a hash exists, displays it, offers copy, and links to BaseScan Sepolia.
- If no hash exists, shows a demo-only success message.
- `error`: displays the error and retry/close actions.

**Backend/blockchain work:**
- Obtain a real transaction request from the backend or contract integration.
- Request wallet signature/confirmation in the user's wallet.
- Track submitted transaction hash and confirmation state.
- Verify chain ID, contract address, event logs and required confirmations.
- Persist transaction attempts and outcomes.
- Never show “confirmed” solely because a frontend timeout completed.

## 5.3 `UniversityEmptyState`

**Purpose:** Reusable empty state for the credentials table.

**Props:** `icon`, `title`, `description`, optional `actionLabel` and `onAction`.

**Behavior:** Displays a message and optional action button. The action is supplied by the parent; the component itself does not know whether it is clearing search or navigating to issuance.

## 5.4 Wallet connection: `handleDemoConnect`

**Current behavior:**
- Sets `walletAddress` to the hard-coded string `0x71C7...9A2F`.
- Sets issuer registration to the supplied state, defaulting to `registered`.
- Does not connect to an actual wallet, verify ownership, or query a registry.

**Production replacement:**
1. Connect using the chosen wallet library/provider.
2. Read the connected account and chain ID.
3. Ask the wallet to sign a server-generated nonce.
4. Send address, nonce and signature to the backend.
5. Backend validates signature, nonce expiry and one-time use.
6. Backend loads issuer registration from its authoritative registry.
7. Return a short-lived authenticated session or access token.

Do not authenticate by accepting a wallet address from the browser alone.

## 5.5 Wallet disconnection: `handleDisconnect`

**Current behavior:** Sets `walletAddress` to `null`, returning to the connection gate.

**Production replacement:** Clear the client session, invalidate/revoke refresh credentials as appropriate, and ensure server-side authorization is checked on every protected request. A UI disconnect alone is not a security boundary.

## 5.6 Claim derivation: `claims`

The `useMemo` block derives five Boolean claims:

| Claim label | Current rule |
|---|---|
| Computer Science degree | `degree === "Computer Science"` |
| GPA ≥ 7.0 | GPA is finite and at least 7 |
| GPA ≥ 8.0 | GPA is finite and at least 8 |
| Active student | `activeStudent === true` |
| Graduation year 2025–2026 | Year is either `"2025"` or `"2026"` |

**Important product observation:** The graduation-year claim currently excludes 2027 even though 2027 is an available form option and is the default. This is the literal current rule. Confirm the intended eligibility policy before implementing it in the backend.

**Privacy observation:** The UI says exact GPA is not included in the credential. However, the frontend currently sends no backend request at all. A production design must decide whether GPA is:
- submitted to the backend and not persisted after claim evaluation;
- verified through a trusted university data source; or
- processed through a privacy-preserving proof mechanism.

Do not claim that GPA is private merely because the UI hides it. Define data flow, retention, access and proof-generation behavior.

**Backend recommendation:** Put policy rules in a versioned server-side policy module. Do not accept client-provided `allowed` booleans as authoritative. The server must independently evaluate claims from trusted, validated academic data.

## 5.7 Credential persistence: local-storage effects

**Load effect:**
- Reads `pp.university.issued` from browser `localStorage` on mount.
- Parses JSON.
- If the parsed value is an array, replaces the initial list.
- Sets `storageReady` in `finally`.

**Save effect:**
- Runs when `credentials` or `storageReady` changes.
- Does not save until initial loading has completed.
- Serializes the credential list to `pp.university.issued`.

**Limitations:**
- Data exists only in that browser profile.
- It is not shared with other university admins or devices.
- It can be edited by the user through browser tools.
- It has no server-side authorization, audit trail or reliable concurrency handling.
- The code catches load errors but does not catch failures from `localStorage.setItem`.

**Backend replacement:** Remove local storage as the source of truth. Load records from authenticated APIs and use client state only as a cache/view model.

## 5.8 Credential issuance: `handleIssue`

**Current flow:**
1. Prevents normal form submission.
2. Clears previous error and success flag.
3. Requires a non-empty student reference.
4. Rejects references longer than 60 characters.
5. Converts GPA to a number and requires a finite value from 0 through 10.
6. Creates a preview credential:
   - ID from `Math.random()`;
   - student reference, degree and graduation year from form state;
   - localized issue date;
   - status `Active`.
7. Creates an import token with `crypto.randomUUID()`.
8. Builds success details, including derived claims and an expiry 10 minutes in the future.
9. Prepends the credential to local state.
10. Shows the success panel.

**What it does not do:**
- Does not call an API.
- Does not verify that the student exists.
- Does not verify academic details against university records.
- Does not verify issuer registration on a server.
- Does not persist to a database.
- Does not create a verifiable signed credential.
- Does not calculate a Merkle root.
- Does not submit a blockchain transaction.
- Does not reserve or redeem the import token on a server.

**Proposed production issuance sequence:**
1. Authenticate issuer and check issuer permissions.
2. Validate request schema and institution policy.
3. Resolve/verify student reference against authorized university records.
4. Validate degree, graduation year, GPA range and enrolment status.
5. Evaluate claims on the server using a versioned policy.
6. Build a canonical credential payload.
7. Sign the credential using an approved issuer signing key or wallet flow.
8. Persist credential, claims, policy version and audit event in one transaction.
9. Create a hashed, expiring one-time import token.
10. Return credential summary, status ID, claims and one-time import URL.
11. Publish/anchor to a blockchain only if that is part of the agreed architecture; track pending/confirmed/failed separately.

## 5.9 `getImportLink`

**Current behavior:** Builds:

```ts
`${window.location.origin}/student/import/${successDetails.importToken}`
```

Returns an empty string if there are no success details.

**Backend requirement:** The server should create and return the token or import URL. The route must validate the token with the backend before importing. Client-side expiry text is not sufficient.

## 5.10 `handleCopy`

**Purpose:** Copy a supplied string to the clipboard.

**Behavior:** Uses `navigator.clipboard.writeText`; clears the current error on success and shows a manual-copy error on failure.

**Backend:** None required. This is a browser capability.

## 5.11 `handleDownloadCredential`

**Purpose:** Download a JSON preview.

**Current JSON shape:**
- `schema`: `ProofPairCredentialPreview`
- `statusId`
- `studentRef`
- `degree`
- `graduationYear`
- `issuedAt`
- `claims`
- `merkleRoot: null`
- `verificationStatus: "PREVIEW_ONLY"`

It creates a JSON `Blob`, creates an object URL, triggers a download named `proofpair-<statusId>.json`, then revokes the object URL.

**Production requirement:** Download a canonical credential document returned by the backend, with schema/version, issuer identity, subject binding, issue/expiry information as applicable, claims, signature and verification metadata. Do not label unsigned preview JSON as a verified credential.

## 5.12 `handleSendToStudent`

**Purpose:** Share the import URL.

**Behavior:**
- Uses `navigator.share` if available.
- If sharing fails for a reason other than user cancellation, falls back to clipboard.
- If Web Share API is unavailable, copies the URL.

**Backend options:**
- Keep browser sharing as a frontend function.
- Optionally add a backend delivery endpoint for university email/SMS integrations.
- Record delivery attempts without storing the raw token in logs.
- Avoid treating “share sheet opened” as proof that the student received or redeemed the link.

## 5.13 `handleTransaction`

**Current behavior:**
1. Sets state to `loading`.
2. Clears prior transaction error and hash.
3. Waits 1.5 seconds for each of three labels:
   - Preparing transaction
   - Waiting for wallet confirmation
   - Confirming transaction
4. Sets hash to an empty string.
5. Sets state to `success`.
6. On thrown error, displays an error state.

This is a timed simulation only. No wallet is prompted and no blockchain transaction is submitted.

**Production implementation:** Integrate with the selected wallet and contract. Track transaction lifecycle separately from credential issuance. A credential may be issued in the database while anchoring is pending; the product must define whether it is usable before on-chain confirmation.

## 5.14 Revocation: `handleRevoke`

**Current behavior:** Maps over local credentials and changes the matching record's status to `Revoked`, then closes the confirmation modal.

**Confirmation modal behavior:**
- Opens when the user clicks `Revoke`.
- Warns that proofs made from the credential will fail after revocation.
- `Cancel` closes the modal.
- `Confirm revocation` calls `handleRevoke`.
- A note clarifies that real revocation requires a wallet transaction.

**Production requirements:**
- Require issuer authorization and ownership/permission for the credential.
- Require an idempotent revocation request.
- Persist a revocation timestamp, actor, reason (if collected), and audit event.
- Update the authoritative credential status/revocation registry.
- If on-chain revocation is used, track submission and confirmation separately.
- Make verification reject revoked credentials according to the system's defined consistency rules.
- Do not allow an ordinary frontend status update to revoke a real credential.

## 5.15 Search and filtering

**Current behavior:** `filteredCredentials` searches a lowercase concatenation of:
- `studentRef`
- `id`
- `degree`

It uses substring matching against `search.toLowerCase()`.

**Empty states:**
- With a query and no matches: “No matching credentials” and a “Clear search” action.
- With no query and no records: “No credentials issued yet” and an “Issue first credential” action.

**Backend recommendation:** For small datasets, fetch a paginated issuer-scoped list and filter locally. For larger datasets, provide query parameters for search, status, date range, pagination and sorting. Never permit cross-university search.

## 5.16 Dashboard statistics

The current cards show:
- Total credentials: `credentials.length`
- Active credentials: count of `Active`
- Revoked credentials: count of `Revoked`
- Credential privacy: static label `Protected`

The counts are derived from the local array. In production, return counts from an issuer-scoped statistics endpoint. “Protected” should be based on verified system properties, not a static UI string.

## 5.17 Tabs and navigation

`activeTab` switches between:
- `issue`: issue form and live claims preview;
- `credentials`: searchable credential table.

The sidebar and tab buttons both change `activeTab`. The issue tab clears the `issued` success state in one handler. The credentials panel includes an “Issue credential” button.

Backend: no endpoint is required for tab switching. Each panel's data loading should use the relevant authenticated API.

---

## 6. Backend domain design

The following is a **proposed** domain model, not a description of existing backend code.

### 6.1 Suggested entities

#### `universities`
- `id` (UUID, primary key)
- `name`
- `status` (`PENDING`, `ACTIVE`, `SUSPENDED`)
- `created_at`, `updated_at`

#### `issuer_wallets`
- `id`
- `university_id` (foreign key)
- `wallet_address` (normalized, unique as appropriate)
- `status` (`PENDING`, `ACTIVE`, `REVOKED`)
- `registered_at`
- `created_at`, `updated_at`

#### `issuer_sessions` or authentication session store
- `id`
- `issuer_wallet_id`
- `nonce_hash`
- `expires_at`
- `consumed_at`
- session/token metadata as appropriate

Use secure session handling. Do not store raw signing secrets in ordinary application tables.

#### `students`
- `id`
- `university_id`
- `student_ref` (issuer-scoped unique key)
- encrypted or access-controlled identifying fields, if required
- `enrolment_status`
- `created_at`, `updated_at`

#### `credentials`
- `id` (UUID)
- `university_id`
- `student_id` (nullable only if the product deliberately supports reference-only records)
- `student_ref_snapshot` (only if needed for historical display)
- `degree`
- `graduation_year`
- `status` (`ACTIVE`, `REVOKED`, possibly `PENDING`)
- `issued_at`
- `issuer_wallet_id`
- `schema_version`
- `policy_version`
- `credential_digest`
- `signature` or reference to signed payload
- `chain_id`, `contract_address`, `transaction_hash`, `anchoring_status` if blockchain anchoring is used
- `created_at`, `updated_at`

#### `credential_claims`
- `id`
- `credential_id`
- `claim_code`
- `claim_value` (Boolean for the current claim model)
- `policy_version`

#### `credential_import_tokens`
- `id`
- `credential_id`
- `token_hash` (unique)
- `expires_at`
- `consumed_at`
- `created_by_issuer_id`
- `created_at`

#### `credential_status_events`
- `id`
- `credential_id`
- `previous_status`
- `new_status`
- `actor_issuer_id`
- `reason` (optional)
- `event_time`
- `transaction_hash` (optional)

#### `audit_logs`
- `id`
- `university_id`
- `actor_id`
- `action`
- `resource_type`
- `resource_id`
- safe metadata (never raw secrets/tokens)
- `created_at`

### 6.2 Relationship overview

```mermaid
erDiagram
    UNIVERSITIES ||--o{ ISSUER_WALLETS : authorizes
    UNIVERSITIES ||--o{ STUDENTS : contains
    UNIVERSITIES ||--o{ CREDENTIALS : issues
    ISSUER_WALLETS ||--o{ CREDENTIALS : issues
    STUDENTS ||--o{ CREDENTIALS : receives
    CREDENTIALS ||--o{ CREDENTIAL_CLAIMS : contains
    CREDENTIALS ||--o{ CREDENTIAL_IMPORT_TOKENS : delivered_by
    CREDENTIALS ||--o{ CREDENTIAL_STATUS_EVENTS : changes
    UNIVERSITIES ||--o{ AUDIT_LOGS : records
```

### 6.3 Important integrity rules

- Every credential belongs to exactly one university issuer.
- Every protected endpoint derives issuer identity from authenticated server-side context.
- The request body must not be allowed to choose an arbitrary `university_id` to bypass tenant isolation.
- A credential ID must be globally unique.
- Import tokens must be high entropy, hashed at rest, expiring and one-time.
- Revocation must be durable and auditable.
- Status transitions must be validated by the backend.
- Repeated issuance requests should be protected against accidental duplicate creation (idempotency key).
- Use UTC timestamps in storage and ISO 8601 in API responses.
- Do not log GPA, raw import tokens, signatures' private material or unnecessary student data.

---

## 7. Proposed REST API contract

These routes are a suggested starting contract. Adjust the prefix and authentication mechanism to match the existing ProofPair backend.

Base path: `/api/v1/university`

| Method | Endpoint | Purpose |
|---|---|---|
| `GET` | `/session` | Get authenticated issuer and registration status |
| `POST` | `/auth/nonce` | Create a short-lived wallet challenge |
| `POST` | `/auth/verify` | Verify wallet signature and establish session |
| `POST` | `/auth/logout` | End issuer session |
| `GET` | `/dashboard` | Get issuer-scoped counts and status |
| `POST` | `/credentials` | Validate and issue a credential |
| `GET` | `/credentials` | List/search credentials with pagination |
| `GET` | `/credentials/:credentialId` | Get one credential's details |
| `POST` | `/credentials/:credentialId/revoke` | Revoke a credential |
| `GET` | `/credentials/:credentialId/download` | Get canonical signed credential JSON |
| `POST` | `/credentials/:credentialId/import-token` | Create a student import link if separate from issuance |
| `POST` | `/student/import/redeem` | Redeem one-time import token |
| `GET` | `/credentials/:credentialId/status` | Public or authenticated status check, according to product policy |
| `GET` | `/transactions/:transactionId` | Read blockchain transaction lifecycle |

### 7.1 Issue credential request — proposed

```json
{
  "studentRef": "STU-2026-001",
  "degree": "Computer Science",
  "graduationYear": 2026,
  "gpa": 7.6,
  "activeStudent": true,
  "idempotencyKey": "client-generated-unique-key"
}
```

The server should not trust any `claims` array supplied by the client. It calculates claims itself.

### 7.2 Issue credential response — proposed

```json
{
  "credential": {
    "id": "credential-uuid",
    "studentRef": "STU-2026-001",
    "degree": "Computer Science",
    "graduationYear": 2026,
    "issuedAt": "2026-12-21T08:30:00.000Z",
    "status": "ACTIVE",
    "claims": [
      { "code": "COMPUTER_SCIENCE_DEGREE", "label": "Computer Science degree", "allowed": true },
      { "code": "GPA_AT_LEAST_7", "label": "GPA ≥ 7.0", "allowed": true }
    ]
  },
  "import": {
    "url": "https://example.invalid/student/import/one-time-token",
    "expiresAt": "2026-12-21T08:40:00.000Z"
  },
  "anchoring": {
    "status": "NOT_SUBMITTED",
    "transactionHash": null
  }
}
```

`example.invalid` is a documentation placeholder, not a real URL. The production API must return the configured application origin.

### 7.3 List credentials — proposed

Example:

```http
GET /api/v1/university/credentials?q=STU-2026&status=ACTIVE&page=1&pageSize=20
```

Example response:

```json
{
  "items": [],
  "page": 1,
  "pageSize": 20,
  "total": 0
}
```

### 7.4 Revoke credential — proposed

```http
POST /api/v1/university/credentials/{credentialId}/revoke
Content-Type: application/json

{
  "reason": "Issued with incorrect academic details"
}
```

The backend should return the resulting status and revocation event identifier. If a blockchain transaction is required, return a separate anchoring/revocation transaction state rather than implying immediate confirmation.

### 7.5 Import redemption — proposed

```http
POST /api/v1/student/import/redeem
Content-Type: application/json

{
  "token": "one-time-token"
}
```

The backend must atomically check token hash, expiry and `consumed_at`, mark it consumed, and return only the data the student is authorized to import. A second redemption must fail.

---

## 8. Validation and business rules

These are rules observed in the frontend plus backend safeguards to add.

| Input/rule | Frontend rule | Backend requirement |
|---|---|---|
| Student reference | Required; max 60 characters | Trim, normalize, reject invalid characters according to institutional format, enforce issuer-scoped uniqueness where applicable |
| GPA | Numeric, 0–10, step 0.01 in UI | Validate numeric range and precision; reject NaN, infinity and malformed values |
| Degree | Select list | Validate against allowed institution programmes |
| Graduation year | 2024–2027 options | Validate permitted range and institutional policy |
| Active student | Boolean toggle | Verify against trusted enrolment records |
| Issuer registration | Local demo state | Verify server-side on every protected operation |
| Credential status | Active/Revoked | Enforce legal state transitions |
| Import token | UUID in browser | Generate securely server-side, hash, expire and consume once |

### Policy mismatch requiring a product decision

The current claim `Graduation year 2025–2026` returns false for the default year 2027. The form permits 2027. Decide whether:
- the claim intentionally applies only to 2025 and 2026; or
- it should be a different rule, such as a configurable graduation-year range.

Do not silently change this policy during backend implementation.

---

## 9. Security, privacy and trust requirements

1. **Wallet authentication:** Verify a signed, expiring, one-time nonce. Never trust a wallet address string from the client.
2. **Issuer authorization:** Resolve university and permissions from the authenticated session.
3. **Tenant isolation:** Every query and mutation must be scoped to the authenticated university.
4. **Student privacy:** Minimize collection and retention of GPA and student identifiers. Define whether GPA is transient, encrypted, or supplied by a trusted student-record source.
5. **Claims integrity:** Compute claims server-side and version the policy.
6. **Credential integrity:** Sign canonical credential content; use stable serialization and a documented signature scheme.
7. **Token security:** Use high-entropy random tokens; store hashes; enforce expiry, one-time redemption and rate limits.
8. **Revocation integrity:** Persist an immutable event trail and make verification consult authoritative revocation state.
9. **Auditability:** Record issuance, download where appropriate, import redemption, issuer changes and revocation.
10. **Secrets:** Keep private signing keys in an appropriate key-management system; never expose them to browser code or logs.
11. **Transport and session security:** Require HTTPS; use secure, HttpOnly, SameSite cookies or a carefully designed token mechanism.
12. **Abuse protection:** Rate-limit authentication, import redemption, search and sensitive actions.
13. **Error handling:** Return safe, stable error codes; do not expose database internals or secrets.
14. **Blockchain correctness:** Validate chain ID and contract address; wait for the required confirmations; handle reorgs and failed transactions if relevant.

---

## 10. Frontend-to-backend integration mapping

| Current frontend function/state | Proposed backend integration |
|---|---|
| `handleDemoConnect` | `POST /auth/nonce`, wallet signature, `POST /auth/verify` |
| `issuerRegistration` | `GET /session` or issuer status from verified session |
| `handleDisconnect` | `POST /auth/logout` plus client session cleanup |
| local-storage load/save effects | `GET /credentials` and API cache |
| `handleIssue` | `POST /credentials` |
| `claims` | Server policy evaluation; frontend may display returned claims |
| `getImportLink` | Use `import.url` returned by backend |
| `CredentialQR` | Continue rendering the backend-provided URL |
| `handleDownloadCredential` | Download canonical signed JSON from backend |
| `handleSendToStudent` | Continue Web Share API; optional delivery API |
| `handleTransaction` | Wallet/contract adapter and transaction status API |
| `handleRevoke` | `POST /credentials/:id/revoke` |
| `filteredCredentials` | `GET /credentials?q=...` for server search, or filter current page |
| `activeCount` / `revokedCount` | `GET /dashboard` |
| `TransactionStatus` | Display real transaction state returned by integration |

### Suggested client service modules

```text
src/
  services/
    university/
      universityApi.ts
      issuerAuthApi.ts
      credentialApi.ts
      credentialImportApi.ts
      transactionApi.ts
  types/
    university.ts
    credential.ts
  hooks/
    useIssuerSession.ts
    useUniversityCredentials.ts
  components/
    university/
      CredentialQR.tsx
      TransactionStatus.tsx
      UniversityEmptyState.tsx
```

This is a suggested organization, not a claim about the repository's current structure.

---

## 11. Suggested backend module organization

Adapt this to the backend framework already used by ProofPair. Do not create a second backend stack until the existing repository architecture has been checked.

```text
backend/
  src/
    modules/
      university/
        university.controller
        university.service
        university.repository
        university.dto
        university.policy
      issuer-auth/
        issuer-auth.controller
        issuer-auth.service
        wallet-signature.service
        nonce.repository
      credentials/
        credential.controller
        credential.service
        credential.repository
        credential-validator
        credential-signer
        credential-status.service
      credential-import/
        import.controller
        import.service
        import-token.repository
      blockchain/
        blockchain.service
        contract.adapter
        transaction.repository
      audit/
        audit.service
        audit.repository
    common/
      authentication/
      authorization/
      validation/
      errors/
      database/
```

Responsibilities:

- **Controller:** HTTP parsing, DTO validation and response mapping.
- **Service:** business workflow and transaction boundaries.
- **Repository:** database queries; always issuer-scoped.
- **Policy:** versioned claim rules.
- **Signer:** canonical payload signing; key access stays server-side or in a wallet flow.
- **Import service:** token creation and atomic redemption.
- **Blockchain adapter:** chain-specific calls and event confirmation.
- **Audit service:** durable event records.

---

## 12. Suggested implementation phases

### Phase 0 — Repository and architecture inspection

- Identify the existing backend framework, entry point and module conventions.
- Inspect current authentication and wallet integration.
- Inspect database, migrations and existing credential models.
- Identify existing blockchain contracts, network configuration and signing approach.
- Confirm whether student records are already available from another module.
- Reuse existing infrastructure instead of duplicating it.

**Exit criteria:** a verified map of current backend modules and a list of missing capabilities.

### Phase 1 — Issuer authentication and authorization

- Implement nonce creation and wallet signature verification.
- Resolve wallet to registered university issuer.
- Add session lifecycle and logout.
- Add issuer-scoped authorization middleware/guards.

**Exit criteria:** unregistered wallets cannot access issuer APIs; registered issuers can access only their own university data.

### Phase 2 — Credential persistence and listing

- Add or adapt university, issuer, student and credential tables.
- Add migrations and constraints.
- Implement credential list, details, search and dashboard statistics.
- Replace local-storage source of truth.

**Exit criteria:** records persist across browsers and are isolated by university.

### Phase 3 — Credential issuance and claims

- Implement request DTO and validation.
- Verify academic inputs against trusted records where available.
- Implement server-side claim policy with a version.
- Create signed credential payload and persist it.
- Add idempotency and audit logging.

**Exit criteria:** repeated or malformed requests cannot create inconsistent credentials; returned claims are server-calculated.

### Phase 4 — Import token and student redemption

- Generate secure one-time tokens.
- Hash tokens in storage.
- Enforce expiry and atomic redemption.
- Connect the student import page to the redemption API.

**Exit criteria:** expired and previously redeemed tokens are rejected.

### Phase 5 — Revocation and verification

- Implement authorized revocation.
- Record status events and audit logs.
- Update credential verification to check revocation.
- Define behavior while an on-chain revocation is pending.

**Exit criteria:** revoked credentials fail verification according to the agreed status policy.

### Phase 6 — Blockchain integration

- Confirm contract interface and deployed addresses.
- Add wallet/contract adapter.
- Submit real transactions only after explicit wallet confirmation.
- Persist transaction lifecycle and reconcile on-chain events.
- Test failures, retries and duplicate submissions.

**Exit criteria:** UI reports actual chain status and never treats a simulated delay as confirmation.

### Phase 7 — Hardening and release

- Add unit, integration and authorization tests.
- Add rate limits, monitoring and safe logging.
- Test migrations and backup/restore.
- Review privacy, retention and key management.
- Add API documentation and operational runbooks.

---

## 13. Test plan

### Authentication and issuer access
- No wallet/session cannot access issuer routes.
- Invalid signature is rejected.
- Expired or reused nonce is rejected.
- Unregistered or suspended issuer is denied.
- Issuer A cannot read or mutate University B records.
- Logout invalidates the session as designed.

### Credential issuance
- Empty student reference is rejected.
- Student reference over 60 characters is rejected.
- GPA below 0, above 10, non-numeric and infinite values are rejected.
- Unsupported degree and graduation year are rejected.
- Student record mismatch is rejected.
- Claims are calculated by the backend, not trusted from the request.
- Repeated idempotency key does not create duplicate credentials.
- Database failure does not leave a partially issued credential.

### Import flow
- Valid token redeems once.
- Expired token is rejected.
- Reused token is rejected.
- Random token is rejected.
- Concurrent redemption attempts result in only one success.
- Token does not appear in application logs.

### Listing and statistics
- Search matches the intended fields.
- Pagination and sorting are stable.
- Counts reflect persisted records.
- University scoping is enforced for list, details and counts.

### Revocation
- Only authorized issuer can revoke.
- Already revoked credential behavior is deterministic and idempotent.
- Revocation event is recorded.
- Verification rejects revoked credentials.
- Blockchain failure/pending state is not misreported as confirmed.

### Blockchain
- Wrong chain is rejected.
- Wrong contract address/configuration is rejected.
- User rejection is represented accurately.
- Pending, confirmed, failed and replaced transactions are handled.
- A transaction hash is displayed only when one exists.

---

## 14. Open product and architecture decisions

Resolve these before finalizing backend contracts:

1. **Student source of truth:** Does the university upload student records, does the backend integrate with a university SIS, or does an admin enter details manually?
2. **GPA handling:** Is GPA sent to the backend, checked against a trusted source, or used in a client-side proof flow? The current UI alone cannot establish privacy.
3. **Credential standard:** Is the output a custom ProofPair JSON credential, W3C Verifiable Credential, or another format?
4. **Issuer signing:** Is the credential signed by a university wallet, a server-held issuer key, or a managed key service?
5. **Blockchain role:** Which exact data is anchored on Base Sepolia? Full credential, digest, status registry, or revocation event?
6. **Issuance finality:** Can a student import a credential before blockchain anchoring is confirmed?
7. **Revocation finality:** Does the UI show revoked immediately in the database, after an on-chain confirmation, or both as separate states?
8. **Import token binding:** Is the link bound to a known student account, or is possession of the link sufficient?
9. **Claim policy:** Should the graduation-year claim include 2027? The current frontend rule does not.
10. **University administration:** Can multiple issuer wallets/admins represent one university? Who can add or revoke issuer wallets?
11. **Credential correction:** Should an incorrect credential be edited, revoked and reissued, or superseded?
12. **Retention:** How long are raw GPA and student reference data retained?

---

## 15. Known frontend issues and implementation notes

1. **All core operations are preview-only.** The code itself labels issuance and transaction behavior as preview/demo.
2. **Random credential IDs:** `Math.random()` is not a secure identifier generator and must not be used for authoritative IDs.
3. **Import token:** `crypto.randomUUID()` is generated in the browser. It is not backed by a server-side token record, expiry enforcement or one-time redemption.
4. **Local storage:** Browser storage is editable and not suitable as authoritative credential storage.
5. **Issuer status:** `issuerRegistration` is local state and can be changed by preview buttons.
6. **Wallet address:** `0x71C7...9A2F` is a placeholder, not a full verified address.
7. **Transaction flow:** Three delays simulate progress; the hash is explicitly set to an empty string.
8. **Claims policy:** Graduation year 2027 is an available/default option but fails the current 2025–2026 claim.
9. **Privacy claim:** The UI says GPA is not included in the credential, but no backend data flow is implemented in this component. The actual privacy guarantee remains to be designed and tested.
10. **Credential ID display:** The table truncates the ID for display. Keep the full ID in data and use the full ID for API calls.
11. **Date handling:** `issuedAt` is formatted locally for the table, while success details use ISO time. Standardize API storage and response dates as UTC ISO 8601.
12. **Clipboard errors:** Copy errors are handled in the browser; no backend work is necessary.
13. **Local storage write:** The save effect does not catch a storage quota/security exception. This matters less after moving persistence to the backend.
14. **Transaction retry:** The modal supports retry, but the current simulated handler has no idempotency or real transaction identity.

---

## 16. Backend developer handoff checklist

Use this as the implementation acceptance checklist.

### Before coding
- [ ] Inspect existing backend framework and module structure.
- [ ] Inspect current database models and migrations.
- [ ] Identify existing authentication/session strategy.
- [ ] Identify existing wallet and blockchain libraries/contracts.
- [ ] Confirm issuer registration data source.
- [ ] Confirm student academic data source.
- [ ] Resolve the open policy decisions in Section 14.

### Core API
- [ ] Wallet nonce endpoint.
- [ ] Wallet signature verification endpoint.
- [ ] Authenticated issuer session endpoint.
- [ ] Issuer authorization guard.
- [ ] Credential issuance endpoint.
- [ ] Credential list/search/detail endpoints.
- [ ] Dashboard statistics endpoint.
- [ ] Credential revocation endpoint.
- [ ] One-time import-token creation and redemption.
- [ ] Canonical credential download endpoint.

### Data and security
- [ ] Database migrations and indexes.
- [ ] University-level tenant isolation.
- [ ] Server-side validation and claims policy.
- [ ] Secure token hashing, expiry and one-time use.
- [ ] Audit trail.
- [ ] Key management and credential signing.
- [ ] Rate limiting and safe error responses.
- [ ] No sensitive values or raw tokens in logs.

### Integration and verification
- [ ] Replace demo wallet handler.
- [ ] Replace local-storage persistence.
- [ ] Connect issue form to API.
- [ ] Render server-returned claims.
- [ ] Connect student import route.
- [ ] Connect download to signed credential.
- [ ] Connect revocation to backend.
- [ ] Connect transaction UI to real transaction state, if blockchain is in scope.
- [ ] Add tests for cross-university access and replay attacks.

---

## 17. Source-to-document traceability

This documentation is based on the supplied `UniversityPage` source and its visible implementation:

- Types and preview seed records: `Credential`, `CredentialSuccess`, `TransactionState`, `initialCredentials`.
- UI helpers: `CredentialQR`, `TransactionStatus`, `UniversityEmptyState`.
- State and persistence: `UniversityPage` state declarations and local-storage effects.
- Claims: `claims` `useMemo` block.
- Issuance: `handleIssue`.
- Import and sharing: `getImportLink`, `handleCopy`, `handleSendToStudent`.
- Download: `handleDownloadCredential`.
- Transaction demo: `handleTransaction`.
- Revocation: `handleRevoke` and confirmation modal.
- Filtering and counts: `filteredCredentials`, `activeCount`, `revokedCount`.
- Rendered screens: wallet gate, unregistered issuer state, dashboard, issue tab, credentials tab and footer.

The supplied source does not include the backend, CSS implementation, student import page, database schema, wallet provider integration or smart-contract source. Those parts must be inspected separately before implementation.

---

## 18. Final implementation principle

Treat the current University Console as a frontend interaction specification. Preserve the user journey and visual behavior where appropriate, but move all security-sensitive decisions and authoritative data operations to the backend.

**The backend is the source of truth for issuer identity, registration, student validation, claims, credential issuance, credential status, import-token redemption and audit history.** The frontend should collect input, display server results and request user-authorized wallet actions; it must not independently declare a credential genuine, an issuer authorized, a token redeemed or a blockchain transaction confirmed.
