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

## How it works

```mermaid
sequenceDiagram
    participant U as University
    participant S as Student (browser)
    participant R as Recruiter
    participant L as Relay
    participant C as Base Sepolia

    U->>U: Derive yes/no claims, build Merkle tree, sign root (EIP-712)
    U->>L: Credential (read once, 10 minutes)
    L->>S: Credential, kept in IndexedDB
    R->>L: Signed request (job, items, nonce, expiry)
    L->>S: Request, opened from a QR code
    S->>C: Recruiter Check: company, authorization, locked policy
    S->>S: Privacy Firewall and Privacy History
    S->>L: Proof with only the approved claims
    L->>R: Proof (one answer per request)
    R->>C: Is the university registered? Is the credential revoked?
```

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

### Run the whole app locally

1. Start a local copy of Base Sepolia: `anvil --fork-url https://sepolia.base.org --chain-id 84532`.
   A fork is needed because the app batches its reads through the Multicall3 contract.
2. Deploy and seed it as described in [contracts/README.md](contracts/README.md), with `--rpc-url http://127.0.0.1:8545`
   and without `--verify`. Use keys printed by anvil.
3. Copy `apps/web/.env.example` to `apps/web/.env.local`. Set the three printed addresses and
   `NEXT_PUBLIC_RPC_URL=http://127.0.0.1:8545`. Leave the Upstash values empty.
4. Run `pnpm dev` and point the browser wallet at the local node.

### Demo scenarios

| # | Do this | Expected |
|---|---|---|
| 1 | Recruiter signs a request, the company revokes the recruiter, the student opens the link | Unverified, no way to continue |
| 2 | Ask for the full transcript on "Junior Frontend Developer" | Replaced by GPA ≥ 7.0 |
| 3 | Ask for GPA ≥ 8.0 on the same job | Blocked |
| 4 | After scenario 2, ask for GPA ≥ 8.0 on "Data Intern" | Privacy History warning |
| 5 | The university revokes the credential, the recruiter opens the result again | Proof not valid |

## Known limits

- The student does not sign proofs, so someone who gets hold of a proof can attach it to another request.
- Issuers are approved by the registry owner. There is no DNS domain verification yet.
- The relay has no rate limiting.
- Rotating a university's key invalidates the credentials signed with the old key.

## Privacy rules for this codebase

- No personal data onchain. Only issuer keys, job policies, recruiter authorizations and random revocation ids.
- Credentials and Privacy History stay on the student's device.
- Never commit `.env` files or private keys. Use a testnet-only deployer key.

## Status

Contracts, core library, relay and all screens work together. The contracts are live on Base Sepolia:

| Contract | Address |
|---|---|
| IssuerRegistry | [`0x22BAdDc29841B634B29877e73e68e3421e46d463`](https://sepolia.basescan.org/address/0x22BAdDc29841B634B29877e73e68e3421e46d463) |
| JobPolicy | [`0x4653750cADA4a2Ea1DF5dAf5779294c942B66Cad`](https://sepolia.basescan.org/address/0x4653750cADA4a2Ea1DF5dAf5779294c942B66Cad) |
| CredentialRegistry | [`0xF311701F5D1094B5896d60F39d9cA9987DdA92A4`](https://sepolia.basescan.org/address/0xF311701F5D1094B5896d60F39d9cA9987DdA92A4) |

Live demo: https://proofpair-delta.vercel.app
