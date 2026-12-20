# contracts

Foundry project for the ProofPair smart contracts on Base Sepolia.

| Contract | Purpose | Owner |
|---|---|---|
| `IssuerRegistry.sol` | Trusted universities and companies, and their signing keys | Batuhan |
| `JobPolicy.sol` | Job Policy Lock, versions and recruiter authorization | Batuhan |
| `CredentialRegistry.sol` | Credential revocation by random status id | Batuhan |

```bash
git submodule update --init --recursive   # first time only
forge build
forge test -vv
cp .env.example .env                      # testnet keys only, fill in every value
forge script script/Deploy.s.sol --rpc-url base_sepolia --broadcast --verify
```

The script also seeds one university, one company, two jobs and one recruiter. It prints three `NEXT_PUBLIC_…`
lines: put them in `apps/web/.env.local` and in the Vercel project, or the addresses in `packages/core/src/contracts.ts`.

After changing a contract, regenerate `packages/core/src/abi.ts` from this folder (needs `jq`):

```bash
forge build
{ echo "// Generated from contracts/out. Regenerate after changing a contract: see contracts/README.md."
  for c in issuerRegistry:IssuerRegistry jobPolicy:JobPolicy credentialRegistry:CredentialRegistry; do
    printf '\nexport const %sAbi = %s as const;\n' "${c%%:*}" "$(jq .abi out/${c##*:}.sol/${c##*:}.json)"
  done; } > ../packages/core/src/abi.ts
```
