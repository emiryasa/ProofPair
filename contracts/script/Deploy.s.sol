// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {Script, console} from "forge-std/Script.sol";
import {CredentialRegistry} from "../src/CredentialRegistry.sol";
import {IssuerRegistry} from "../src/IssuerRegistry.sol";
import {JobPolicy} from "../src/JobPolicy.sol";
import {IIssuerRegistry} from "../src/interfaces/IIssuerRegistry.sol";

/// @notice Deploys all ProofPair contracts and seeds the demo data.
/// Run: forge script script/Deploy.s.sol --rpc-url base_sepolia --broadcast --verify
/// The deployer and the company wallet both need testnet ETH.
contract Deploy is Script {
    function run() external {
        uint256 companyKey = vm.envUint("COMPANY_PRIVATE_KEY");
        address university = vm.envAddress("UNIVERSITY_ADDRESS");
        address recruiter = vm.envAddress("RECRUITER_ADDRESS");

        vm.startBroadcast(vm.envUint("DEPLOYER_PRIVATE_KEY"));
        IssuerRegistry issuers = new IssuerRegistry();
        JobPolicy jobs = new JobPolicy(issuers);
        CredentialRegistry credentials = new CredentialRegistry();
        issuers.addIssuer(
            IIssuerRegistry.IssuerType.University,
            unicode"Yıldız Technical University",
            university
        );
        issuers.addIssuer(
            IIssuerRegistry.IssuerType.Company, "Nova Technologies", vm.addr(companyKey)
        );
        vm.stopBroadcast();

        // Masks follow CLAIM_KEYS in packages/core/src/claims.ts.
        vm.startBroadcast(companyKey);
        uint64 expiresAt = uint64(block.timestamp + 30 days);
        // degree_cs, gpa_gte_7, grad_year_2025_2026
        jobs.authorizeRecruiter(
            jobs.createJob("Junior Frontend Developer", 1 | 2 | 8), recruiter, expiresAt
        );
        // degree_cs, gpa_gte_8
        jobs.authorizeRecruiter(jobs.createJob("Data Intern", 1 | 4), recruiter, expiresAt);
        vm.stopBroadcast();

        console.log("NEXT_PUBLIC_ISSUER_REGISTRY=%s", address(issuers));
        console.log("NEXT_PUBLIC_JOB_POLICY=%s", address(jobs));
        console.log("NEXT_PUBLIC_CREDENTIAL_REGISTRY=%s", address(credentials));
    }
}
