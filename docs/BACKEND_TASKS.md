# Backend task split: Emir and Batuhan (Dec 20–26)

Frontend work (Omm) is in [FRONTEND_SPEC.md](FRONTEND_SPEC.md). The overall plan is in [TASKS.md](TASKS.md).

**Status on Dec 20:** the UI pages exist (with data inside the pages). Contracts and `packages/core` are still stubs.

## 1. Agree first (1-hour call, Dec 20)

Settle these together so both of you can work in parallel without waiting:

1. **Claim bitmask order**, shared by Solidity and TypeScript:
   bit0 `degree_cs`, bit1 `gpa_gte_7`, bit2 `gpa_gte_8`, bit3 `grad_year_2025_2026`, bit4 `active_student`.
2. **EIP-712 domain:** name `"ProofPair"`, version `"1"`, chainId `84532`.
3. **`IIssuerRegistry` interface** used by the other contracts, e.g. `isActiveIssuer(address) returns (bool)`.
4. **`policyHash` formula**, e.g. `keccak256(abi.encode(title, claimsMask, version))`.
5. **Branches:** Emir `feat/contracts`, Batuhan `feat/core`. Everything goes to `main` through a PR that the other person reviews.

Write the decisions into `packages/core/src/types.ts` and `contracts/src/interfaces/` the same day.

## 2. Emir: onchain and integration

| # | Task | Files |
|---|---|---|
| E1 | **IssuerRegistry:** `addIssuer`, `setActive`, `rotateSigner`, `isActiveIssuer`, `getIssuer`, events, tests | `contracts/src/IssuerRegistry.sol`, `contracts/src/interfaces/IIssuerRegistry.sol` |
| E2 | **JobPolicy:** `createJob` (registered companies only), `publishNewVersion`, `authorizeRecruiter`, `revokeRecruiter`, `isRecruiterAuthorized`, `getPolicy`, tests | `contracts/src/JobPolicy.sol` |
| E3 | **Deploy and seed** to Base Sepolia, verify on Basescan. Seed: Yıldız Technical University, Nova Technologies, 2 jobs, 1 authorized and 1 unauthorized recruiter. Put addresses and ABIs in core. | `contracts/script/`, `packages/core/src/contracts.ts`, `packages/core/src/abi/` |
| E4 | **Chain readers** with viem (eth_call): `getIssuerStatus`, `listJobs`, `getPolicy`, `isRecruiterAuthorized`, `isRevoked`, `checkRecruiter` | `packages/core/src/chain.ts` |
| E5 | **Web integration:** `api.ts` facade, `real-api.ts`, wagmi write hooks (createJob, authorize, revoke). Replace the data inside Omm's pages with real calls, together with Omm. | `apps/web/src/lib/` |

## 3. Batuhan: crypto, privacy logic and relay

| # | Task | Files |
|---|---|---|
| B1 | **CredentialRegistry:** `revoke(statusId)` (issuing university only), `isRevoked`, events, tests | `contracts/src/CredentialRegistry.sol` |
| B2 | **Claims:** `deriveClaims(gpa, degree, year, active)`, ClaimKey ↔ bitmask conversion | `packages/core/src/claims.ts` |
| B3 | **Credentials:** `issueCredential` (Merkle tree, a random salt per claim, EIP-712 signature; it takes a signer because the university signs in the browser with wagmi), `createDisclosureProof`, `verifyDisclosureProof` | `packages/core/src/credential.ts` |
| B4 | **Recruiter requests:** EIP-712 typed data, `createVerificationRequest` (nonce + expiry), signature check, single-use check | `packages/core/src/request.ts` |
| B5 | **Privacy Firewall and Privacy History:** `evaluateRequest` (allowed / blocked / smaller proof, e.g. transcript → GPA ≥ 7), `checkCumulativeDisclosure` (warns when GPA answers narrow a range) | `packages/core/src/firewall.ts`, `packages/core/src/history.ts` |
| B6 | **Relay API** with Upstash Redis: `POST` (10-minute TTL), one-time `GET`, a proof slot per request | `apps/web/src/app/api/relay/` |
| B7 | **Vitest unit tests** for all of the above | `packages/core/src/__tests__/` |

## 4. Timeline

| Day | Emir | Batuhan |
|---|---|---|
| Dec 20 | Call, then IssuerRegistry + `IIssuerRegistry` | Call, then claims + Merkle |
| Dec 21 | JobPolicy + tests | EIP-712 (credential and request), CredentialRegistry |
| Dec 22 | Deploy, seed, ABIs, `chain.ts` | Firewall, history + tests |
| Dec 23 | `api.ts`, university and company screens wired up | Relay, end-to-end verification against the deployed contracts |
| Dec 24 | Student flow integration (together) | All 5 demo scenarios tested (together) |
| Dec 25 | Vercel environment variables, bug fixes | README, architecture diagram, bug fixes |
| Dec 26 | **Record the demo video and submit before noon** | |

## 5. Dependencies and risks

- `verifyDisclosureProof` (Batuhan) calls Emir's `chain.ts` readers. Until Dec 22, Batuhan uses mock readers with the same signatures.
- `CredentialRegistry` needs `IIssuerRegistry`. Emir pushes the interface to `main` on Dec 20.
- Out of scope for the MVP: the student signing with their own key. Single use is enforced with the request nonce.
- Talk to Omm about `api.ts` before Dec 23, so the pages are not rewritten on Dec 24.
- Testnet only. Never commit `.env` files or a key that holds real funds.
