# Task split and timeline (build week: Dec 18–26)

## Owners

| Area | Owner | Folder |
|---|---|---|
| IssuerRegistry, JobPolicy, deploy, seed data, onchain reads, integration | Emir | `contracts/`, `packages/core/src/contracts.ts`, `apps/web/src/hooks/` |
| CredentialRegistry, credentials, EIP-712, Merkle proofs, Privacy Firewall, Privacy History, relay API | Batuhan | `contracts/src/CredentialRegistry.sol`, `packages/core/`, `apps/web/src/app/api/relay/` |
| All screens in Next.js | Omm | `apps/web/src/app/`, `apps/web/src/components/` |

## Rule of thumb

`packages/core/src/types.ts` is the contract between frontend and backend. Agree on changes in the team chat before editing it.
Omm builds with `apps/web/src/mocks/data.ts` until the real functions are ready.

## Timeline

| Day | Emir | Batuhan | Omm |
|---|---|---|---|
| Dec 18 | Agree on types and function signatures together | ← same meeting | Layout, theme, shadcn/ui, page skeletons |
| Dec 19–21 | IssuerRegistry + JobPolicy + tests | Core library: Merkle, EIP-712, firewall | All screens with mock data |
| Dec 22 | Deploy to Base Sepolia, verify, seed script | CredentialRegistry deploy, relay API | Finish screens, mobile layout |
| Dec 23–24 | Integration: hooks into screens | End-to-end tests, bug fixes | Integration with Emir |
| Dec 25 | Full demo rehearsal | README, architecture diagram | UI polish, Vercel deploy |
| Dec 26 | Record demo video and submit before noon | | |
| Dec 27 | Pitch | | |

## Demo scenario

1. Fake recruiter → student sees **Unverified**.
2. Real recruiter asks for the full transcript → Privacy Firewall blocks it and suggests **GPA ≥ 7**.
3. Same job asks for GPA ≥ 8 → rejected, the policy is locked.
4. Another job at the same company asks a new threshold → Privacy History warning.
5. University revokes the credential → the proof is no longer valid.

## Out of scope (future versions)

DNS domain verification, ZK range proofs, W3C Bitstring Status List, per-credential holder keys.
