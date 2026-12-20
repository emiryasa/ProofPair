// Owner: Batuhan. Deployed contract addresses on Base Sepolia (chain id 84532).
// Fill in after `forge script script/Deploy.s.sol --broadcast`.
import type { Address } from "viem";

export const CHAIN_ID = 84532;

/** Shared by every ProofPair EIP-712 signature. */
export const EIP712_DOMAIN = { name: "ProofPair", version: "1", chainId: CHAIN_ID } as const;

export const CONTRACTS: Record<"issuerRegistry" | "jobPolicy" | "credentialRegistry", Address | undefined> = {
  issuerRegistry: undefined,
  jobPolicy: undefined,
  credentialRegistry: undefined,
};
