# Frontend spec (apps/web)

Owner: **Omm**. Integration help: **Emir** (contracts, hooks) and **Batuhan** (`@proofpair/core`).

This document lists every page, input, button and state the web app needs for the ChainShift demo.
Build everything against mock data first. The real functions get plugged in on Dec 23–24.

---

## 0. Ground rules

### Stack
- Next.js 15 App Router, TypeScript, Tailwind CSS v4
- **shadcn/ui** for components: run `pnpm dlx shadcn@latest init` in `apps/web`, then add:
  `button card input label select checkbox switch dialog alert-dialog tabs badge table sonner tooltip separator skeleton form calendar popover`
- `wagmi` + `viem` for wallets (already configured in `src/lib/wagmi.ts`)
- `qrcode.react` to show QR codes, `idb-keyval` for student storage (already installed)
- Add a QR **scanner**: `pnpm add @yudiel/react-qr-scanner`
- Forms: `react-hook-form` + `zod` (`pnpm add react-hook-form @hookform/resolvers`)

### Look and feel
- Dark theme only: background `neutral-950`, text `neutral-100`, accent **emerald** (`emerald-500`).
- Status colors: verified/allowed = emerald, blocked/unverified = red, replaced/warning = amber.
- Match the mockups in the pitch deck (Privacy Firewall card, Recruiter Check badge).
- The **student** pages are **mobile first**: they must look right at 375px width.
- Company and university pages are desktop first, but must not break on mobile.
- Show a small `Testnet demo · Base Sepolia` badge in the header on every page.

### One API facade (important)
Create `src/lib/api.ts`. **Every page calls only this file**, never mocks or core directly.

```ts
// src/lib/api.ts
const USE_MOCKS = process.env.NEXT_PUBLIC_USE_MOCKS === "true";
export const api = USE_MOCKS ? mockApi : realApi;
```

- `mockApi` lives in `src/mocks/api.ts`: returns fake data after a short delay (`await sleep(600)`) so loading states are visible.
- `realApi` lives in `src/lib/real-api.ts`: Emir and Batuhan fill it in during integration.
- Both must implement the same TypeScript interface (section 6). Use the types from `@proofpair/core`.

### Every async action has 4 states
`idle → loading → success → error`. Never leave a button clickable while it is loading.
For blockchain transactions use 5 states: `idle → waiting for wallet → pending tx → confirmed → error`,
and show the Basescan link once there is a tx hash: `https://sepolia.basescan.org/tx/<hash>`.

### Privacy rules the UI must follow
- Never show or store the student's exact GPA after the credential is issued.
- Never put personal data in URLs or query strings.
- Shorten addresses: `0x12ab…9f3c`.

---

## 1. Shared layout and components

### `src/app/layout.tsx`
- Header: ProofPair logo/wordmark (links to `/`), nav links **University · Company · Student**, testnet badge, and on university and company pages only, a **Connect wallet** button.
- `<Toaster />` from sonner for notifications.

### Components to build (`src/components/`)

| Component | Props | What it does |
|---|---|---|
| `ConnectWalletButton` | — | Uses wagmi `useConnect` (injected). Connected state: shortened address + "Disconnect" in a dropdown. Shows a warning if the wallet is not on Base Sepolia, with a "Switch network" button (`useSwitchChain`). |
| `IssuerStatusBadge` | `address` | "Registered university ✓" / "Registered company ✓" (emerald) or "Not registered" (red). Data: `api.getIssuerStatus(address)`. |
| `ClaimChip` | `claim: ClaimKey`, `state?: "allowed" \| "blocked" \| "replaced"` | Human label + colored chip. |
| `TxButton` | `label`, `onSubmit: () => Promise<Hex>` | Button that handles the 5 tx states, spinner text ("Confirm in wallet…", "Waiting for confirmation…") and Basescan link toast. |
| `QrShare` | `value: string`, `title` | QR code (256px) + "Copy link" + "Download QR (png)". |
| `QrScanner` | `onResult(text)` | Camera scanner in a dialog + fallback textarea "Paste link instead". |
| `AddressInput` | form field | Validates with viem `isAddress`, error text "Not a valid address". |
| `StatusBadge` | `status` | Active / Revoked / Waiting / Proof received / Declined / Expired. |
| `EmptyState` | `title`, `text`, `action?` | Used for every empty list. |
| `Stepper` | `steps`, `current` | Used in the student request flow. |

### Claim labels (`src/lib/claims.ts`)
One place that maps `ClaimKey` and `RequestedItem` to text:

| Key | Label |
|---|---|
| `degree_cs` | Computer Science degree |
| `gpa_gte_7` | GPA ≥ 7.0 |
| `gpa_gte_8` | GPA ≥ 8.0 |
| `grad_year_2025_2026` | Graduated 2025–2026 |
| `active_student` | Active student |
| `full_transcript` | Full academic transcript |
| `exact_gpa` | Exact GPA |
| `date_of_birth` | Date of birth |
| `home_address` | Home address |

---

## 2. Landing page `/`

- **Hero:** "ProofPair", subtitle "Prove eligibility. Protect identity.", one sentence: "Employers prove their authority before candidates prove their eligibility."
- **Three role cards** (already scaffolded): University, Company / Recruiter, Student. Each card is a link.
- **How it works:** 3 steps with icons:
  1. Universities issue signed credentials.
  2. Companies lock what each job may ask for, onchain.
  3. Students check the recruiter and share only what the job needs.
- **Footer:** "Built for ChainShift 2026 · Testnet demo", GitHub link.

Done when: responsive at 375px and 1280px, all three cards navigate.

---

## 3. University console `/university`

Requires a connected wallet. If not connected: `EmptyState` "Connect the university wallet to continue" + `ConnectWalletButton`.
Top of page: university name + `IssuerStatusBadge`. If not registered, disable everything and show "This wallet is not a registered university."

Two tabs (`Tabs`): **Issue credential** and **Issued credentials**.

### Tab: Issue credential
Form inputs:

| Field | Type | Validation |
|---|---|---|
| Student reference | text | Required, max 60 chars. **Local only** (helps the university find it in the list). Helper text: "Stored only in this browser, never onchain." |
| Degree | select: Computer Science, Electrical Engineering, Mathematics, Other | Required |
| GPA | number, 0.00–10.00, step 0.01 | Required |
| Graduation year | select: 2024, 2025, 2026, 2027 | Required |
| Active student | switch | — |

**Live preview card** "Provable facts" under the form: list of derived claims as `ClaimChip`s, for example GPA 7.6 → `GPA ≥ 7.0 ✓`, `GPA ≥ 8.0 ✗`.
Note under it: "The exact GPA is not stored in the credential. Only these yes/no facts are."

Button: **Issue & sign credential** → `api.issueCredential(...)`.

Success panel:
- Status id (shortened) and Merkle root (shortened) with copy buttons
- **Download credential (.json)** button
- **Send to student wallet** → `api.relayPut("credential", credential)` returns a one-time id → `QrShare` with link `/student/import/<id>`
- Text: "This link works once and expires in 10 minutes."

### Tab: Issued credentials
Table, stored in `localStorage` (key `pp.university.issued`):

| Column | |
|---|---|
| Student reference | |
| Issued at | date |
| Status id | shortened |
| Status | `StatusBadge` (Active / Revoked), read with `api.isRevoked(statusId)` |
| Action | **Revoke** button → `AlertDialog` "Revoke this credential? Every proof made from it will fail. This cannot be undone." → `TxButton` → `api.revokeCredential(statusId)` |

Empty state: "No credentials issued yet."

---

## 4. Company and recruiter dashboard `/company`

Requires a connected wallet. Two possible roles for the same page:
- **Company admin** (wallet is a registered company signer): can create jobs and authorize recruiters.
- **Recruiter** (wallet is authorized for at least one job): can create requests and see proofs.

Show tabs based on role: **Jobs** (company admin), **Requests** (recruiter). If both, show both.
Header: company name + `IssuerStatusBadge` or "Authorized recruiter for N jobs".

### 4.1 Jobs list (`/company`, tab Jobs)
- Button **Create job** (top right).
- Job cards: title, `v1` version badge, **🔒 Policy locked** badge, allowed claims as `ClaimChip`s, number of authorized recruiters, "Open" link to job detail.
- Empty state: "No jobs yet. Create your first job policy."

### 4.2 Create job `/company/jobs/new`
| Field | Type | Validation |
|---|---|---|
| Job title | text | Required, max 80 |
| Description | textarea | Optional, offchain only |
| Requirements | checkbox list of `ClaimKey`s with labels | At least 1 |

- Right side preview "Candidates will only ever be asked for:" with chips.
- Warning box (amber): "After locking, these requirements cannot be changed. You can only publish a new version. Unanswered requests then stop working and must be sent again."
- Button: **Lock policy & publish** → `TxButton` → `api.createJob(...)` → redirect to the job detail page.

### 4.3 Job detail `/company/jobs/[jobId]`
- Title, current version, locked date, policy hash (shortened, copy).
- **Version history** list (v1, v2, …) with their claims.
- Button **Publish new version** → same form as create, prefilled.
- **Recruiters panel:**
  - Inputs: `AddressInput` "Recruiter wallet address", date picker "Access expires on" (default +30 days)
  - Button **Authorize recruiter** → `TxButton` → `api.authorizeRecruiter(jobId, address, expiry)`
  - Table: address, expires on, status (Active / Expired / Revoked), **Revoke** button with confirm dialog → `api.revokeRecruiter(...)`

### 4.4 New verification request (`/company`, tab Requests → button **New request**)
Dialog or page `/company/requests/new`:

| Field | Type | Notes |
|---|---|---|
| Job | select | Only jobs this wallet is authorized for |
| Requested items | checkbox list of **all** `RequestedItem`s | Items outside the job policy get an amber "Outside job policy" chip. They are still selectable on purpose, so we can demo the Privacy Firewall. |
| Request expires in | select: 15 minutes, 1 hour, 24 hours | Default 1 hour |

Button **Sign & create request** → wallet signature (no gas) → `api.createRequest(...)`.
Success: `QrShare` with the request link `/student/request/<id>` + text "Show this QR to the candidate."

### 4.5 Requests list (`/company`, tab Requests)
Stored in `localStorage` (key `pp.company.requests.<address>`), status refreshed with polling every 5s (`api.getProofForRequest(id)`).

| Column | |
|---|---|
| Created | time |
| Job | title |
| Requested | chips |
| Status | Waiting / Proof received / Declined / Expired |
| Action | **View result** (when received) |

### 4.6 Proof result (dialog or `/company/requests/[id]`)
Verification checklist, each line with ✓ or ✗ (from `api.verifyProof(...)`):
- Issuer is a registered university (show university name)
- Credential not revoked
- University signature valid
- Merkle proofs valid
- Proof made for this request (nonce matches)

Then **Proven facts**: chips such as "Computer Science degree ✓", "GPA ≥ 7.0 ✓".
Footer text: "No documents or exact values were shared."
Button **Verify again**.

---

## 5. Student wallet `/student` (mobile first, no wallet needed)

All student data stays in IndexedDB (`idb-keyval`):
`pp.student.key` (local signing key, created on first visit), `pp.student.credentials`, `pp.student.history`.

### 5.1 First visit
Small card: "Your wallet lives only in this browser. Clearing browser data deletes it." Button **Get started** (creates the local key).

### 5.2 Home `/student`
- Section **My credentials**: cards with university name, issued date, claim chips, `StatusBadge` (Active / Revoked via `api.isRevoked`).
- Button **Import credential** → dialog with 3 options: Scan QR, Paste link, Upload .json.
- Big primary button at the bottom (sticky on mobile): **Scan recruiter request** → `QrScanner`.
- Link: **Privacy History** → `/student/history`.
- Empty state: "No credentials yet. Ask your university for one."

### 5.3 Import `/student/import/[id]`
Reads the one-time relay item, shows a preview (university, claims) and buttons **Save to my wallet** / **Cancel**.
Errors: "This link expired or was already used."

### 5.4 Request flow `/student/request/[id]`
`Stepper` with 4 steps. Each step is a full screen on mobile.

**Step 1: Recruiter Check** (`api.checkRecruiter(request)`)
- Verified: large emerald card "✓ Verified recruiter", company name, job title, "Policy v1 locked on <date>", "Authorized until <date>". Button **Continue**.
- Unverified: large red card "✗ Unverified recruiter. Do not share anything." Reason text by code:
  - `unknown_company`: "This company is not registered."
  - `not_authorized`: "This person is not authorized by the company for this job."
  - `outdated_policy`: "This request uses an old version of the job policy. Ask the recruiter to send a new one."
  - `expired`: "This request has expired."
  - `bad_signature`: "The request signature is invalid."
  Only button: **Close**. There is no way to continue.

**Step 2: Privacy Firewall** (`api.evaluateRequest(request)` + `api.checkHistory(...)`)
- Title: "<Company> requested:"
- One row per requested item:
  - Allowed: emerald "Allowed by job policy"
  - Blocked: red "Not part of this job's policy"
  - Replaced: amber, "Full transcript → GPA ≥ 7.0", text "Exact grades remain private"
- If `checkHistory` returns a warning: amber banner "Additional disclosure detected. You already shared GPA ≥ 7.0 with this company. Combining answers may reveal a narrower range of your GPA." (copy the deck mockup).
- Buttons: **Share minimal proof** (primary) and **Decline request** (secondary, confirm dialog).
- If the student has no credential that can prove the allowed claims: "You don't have a credential that can answer this request."

**Step 3: Consent**
- "You will share:" chips. "You will NOT share:" exact GPA, transcript, name, student number.
- Checkbox "I agree to share these facts with <Company> for <Job>".
- Button **Confirm & send** (disabled until checked) → `api.createProof(...)` then `api.sendProof(requestId, proof)`.

**Step 4: Done**
- "✓ Proof sent to <Company>"
- Receipt: time, company, job, shared claims. Saved to Privacy History.
- Button **Back to wallet**.

### 5.5 Privacy History `/student/history`
- Timeline grouped by company: date, job title, shared claims as chips.
- Button **Export receipts (.json)**.
- Button **Clear history** → confirm dialog "This deletes your local history. Future warnings will not know what you shared before."
- Empty state: "Nothing shared yet."

---

## 6. API interface (`src/lib/api.ts`)

Implement this interface twice: `mockApi` now, `realApi` during integration.
Types come from `@proofpair/core`.

```ts
export interface ProofPairApi {
  // issuers
  getIssuerStatus(address: Address): Promise<{ registered: boolean; kind?: "university" | "company"; name?: string }>;

  // university
  issueCredential(input: { degree: string; gpa: number; gradYear: number; activeStudent: boolean }): Promise<Credential>;
  revokeCredential(statusId: Hex): Promise<Hex>; // tx hash
  isRevoked(statusId: Hex): Promise<boolean>;

  // company
  listJobs(company: Address): Promise<JobPolicyView[]>;
  getJob(jobId: bigint): Promise<{ current: JobPolicyView; versions: JobPolicyView[] }>;
  createJob(input: { title: string; allowedClaims: ClaimKey[] }): Promise<{ jobId: bigint; txHash: Hex }>;
  publishNewVersion(jobId: bigint, allowedClaims: ClaimKey[]): Promise<Hex>;
  listRecruiters(jobId: bigint): Promise<Array<{ address: Address; expiresAt: number; active: boolean }>>;
  authorizeRecruiter(jobId: bigint, recruiter: Address, expiresAt: number): Promise<Hex>;
  revokeRecruiter(jobId: bigint, recruiter: Address): Promise<Hex>;

  // recruiter
  listAuthorizedJobs(recruiter: Address): Promise<JobPolicyView[]>;
  createRequest(input: { jobId: bigint; requested: RequestedItem[]; expiresInSec: number }): Promise<{ id: string; request: VerificationRequest }>;
  getProofForRequest(id: string): Promise<{ status: "waiting" | "received" | "declined" | "expired"; proof?: DisclosureProof }>;
  verifyProof(proof: DisclosureProof, request: VerificationRequest): Promise<ProofCheckResult>;

  // student
  getRequest(id: string): Promise<VerificationRequest>;
  checkRecruiter(request: VerificationRequest): Promise<RecruiterCheckResult>;
  evaluateRequest(request: VerificationRequest): Promise<FirewallDecision>;
  checkHistory(company: Address, claims: ClaimKey[]): Promise<PrivacyWarning | null>;
  createProof(credential: Credential, claims: ClaimKey[], request: VerificationRequest): Promise<DisclosureProof>;
  sendProof(requestId: string, proof: DisclosureProof): Promise<void>;
  declineRequest(requestId: string): Promise<void>;

  // relay (one-time items)
  relayPut(kind: "credential" | "request" | "proof", payload: unknown): Promise<string>;
  relayGet<T>(id: string): Promise<T>;
}
```

`FirewallDecision` in core has three shapes. For the UI, compute one row per requested item:
`allowed` if it is in the policy, `replaced` if it is in `suggested`, otherwise `blocked`.
If this needs a change in `packages/core/src/types.ts`, ask Batuhan first.

### Mock data needed in `src/mocks/`
Make the mocks cover every demo case (section 8), so the full demo can be clicked through with `NEXT_PUBLIC_USE_MOCKS=true`:
- 1 university (Yıldız Technical University), 1 company (Nova Technologies)
- 2 jobs: "Junior Frontend Developer" (degree_cs, gpa_gte_7, grad_year_2025_2026) and "Data Intern" (degree_cs, gpa_gte_8)
- 1 credential with GPA 7.6 (so gpa_gte_7 true, gpa_gte_8 false)
- Requests: fake recruiter, verified with full transcript, verified asking gpa_gte_8 on job 1, verified on job 2
- 1 revoked credential

---

## 7. Daily plan for Omm

| Day | Deliverable |
|---|---|
| Dec 18 | shadcn init, layout + header + theme, `claims.ts`, `api.ts` facade with mock skeleton |
| Dec 19 | Landing page, shared components (`TxButton`, `QrShare`, `QrScanner`, `ClaimChip`, badges) |
| Dec 20 | University console (both tabs) on mocks |
| Dec 21 | Company: jobs list, create job, job detail, recruiters |
| Dec 22 | Recruiter requests + proof result; student home + import |
| Dec 23 | Student request flow (4 steps) + Privacy History; start integration with Emir |
| Dec 24 | Integration: replace mocks page by page, fix bugs |
| Dec 25 | Polish: loading/empty/error states, mobile check at 375px, Vercel deploy |
| Dec 26 | Demo recording support, final fixes only |

Open a PR per page (`feat/web-university`, `feat/web-company`, …). Emir or Batuhan reviews.

---

## 8. Demo checklist (must work end to end)

1. Fake recruiter request → student sees **Unverified** and cannot continue.
2. Verified recruiter asks for the full transcript → Firewall shows **Replaced: GPA ≥ 7.0** → student shares → recruiter sees verified facts only.
3. Same job asks for GPA ≥ 8 → **Blocked**: not in the job policy.
4. Another job at the same company asks for GPA ≥ 8 → **Privacy History warning** appears.
5. University revokes the credential → recruiter's "Verify again" shows **✗ Credential revoked**.

## 9. Definition of done for each page
- Works on mocks with loading, empty and error states
- No TypeScript or ESLint errors (`pnpm typecheck`, `pnpm lint`)
- Student pages look right at 375px
- No personal data in URLs, no exact GPA shown after issuing
