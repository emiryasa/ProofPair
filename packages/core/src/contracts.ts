// Owner: Batuhan. Deployed contract addresses on Base Sepolia (chain id 84532).
// Update after every `forge script script/Deploy.s.sol --broadcast`.
import type { Address } from "viem";

export const CHAIN_ID = 84532;

/** Shared by every ProofPair EIP-712 signature. */
export const EIP712_DOMAIN = { name: "ProofPair", version: "1", chainId: CHAIN_ID } as const;

export const CONTRACTS: Record<"issuerRegistry" | "jobPolicy" | "credentialRegistry", Address | undefined> = {
  issuerRegistry: "0x22BAdDc29841B634B29877e73e68e3421e46d463",
  jobPolicy: "0x4653750cADA4a2Ea1DF5dAf5779294c942B66Cad",
  credentialRegistry: "0xF311701F5D1094B5896d60F39d9cA9987DdA92A4",
};
