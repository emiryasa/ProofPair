// Owner: Emir. Deployed contract addresses on Base Sepolia (chain id 84532).
// Fill in after `forge script script/Deploy.s.sol --broadcast`.
import type { Address } from "viem";

export const CHAIN_ID = 84532;

export const CONTRACTS: Record<"issuerRegistry" | "jobPolicy" | "credentialRegistry", Address | undefined> = {
  issuerRegistry: undefined,
  jobPolicy: undefined,
  credentialRegistry: undefined,
};
