# ProofPair

**Prove eligibility. Protect identity.**

Mutual verification for hiring: employers prove their authority before candidates prove their eligibility.
Built for the ChainShift 2026 Web3 Hackathon (track: Identity, privacy and credentials).

## Repository layout

```
proofpair/
├── contracts/          Foundry: IssuerRegistry, JobPolicy, CredentialRegistry (Base Sepolia)
├── packages/core/      Shared TypeScript: types, EIP-712 signing, Merkle disclosure, Privacy Firewall
├── apps/web/           Next.js app: university, company/recruiter and student screens
└── docs/               Architecture notes and task split
```

## Tech stack

- **Chain:** Base Sepolia (testnet only)
- **Contracts:** Solidity 0.8.28, Foundry, OpenZeppelin Contracts v5
- **Crypto:** EIP-712 signatures, `@openzeppelin/merkle-tree` for selective disclosure, viem `readContract` (eth_call) for checks
- **Web:** Next.js 15, TypeScript, Tailwind CSS, wagmi + viem, TanStack Query, IndexedDB (`idb-keyval`), `qrcode.react`
- **Relay:** Next.js API route + Upstash Redis (signed requests and proofs only, never raw documents)

## Getting started

Requirements: Node 20+, pnpm 10 (`corepack enable`), Foundry.

```bash
git clone --recurse-submodules https://github.com/emiryasa/ProofPair.git
cd ProofPair
pnpm install
pnpm dev                 # web app on http://localhost:3000
pnpm contracts:build
pnpm test                # core unit tests + forge tests
```

If you cloned without `--recurse-submodules`: `git submodule update --init --recursive`.

## Privacy rules for this codebase

- No personal data onchain. Only issuer keys, job policies, recruiter authorizations and random revocation ids.
- Credentials and Privacy History stay on the student's device.
- Never commit `.env` files or private keys. Use a testnet-only deployer key.

## Status

Scaffold only. What is built, mocked or planned is tracked in [docs/TASKS.md](docs/TASKS.md).
