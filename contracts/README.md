# contracts

Foundry project for the ProofPair smart contracts on Base Sepolia.

| Contract | Purpose | Owner |
|---|---|---|
| `IssuerRegistry.sol` | Trusted universities and companies, and their signing keys | Emir |
| `JobPolicy.sol` | Job Policy Lock, versions and recruiter authorization | Emir |
| `CredentialRegistry.sol` | Credential revocation by random status id | Batuhan |

```bash
git submodule update --init --recursive   # first time only
forge build
forge test -vv
cp .env.example .env                      # testnet key only
forge script script/Deploy.s.sol --rpc-url base_sepolia --broadcast --verify
```

After deploying, copy the addresses and ABIs into `apps/web/src/lib/contracts/`.
