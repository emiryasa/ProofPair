// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {Script} from "forge-std/Script.sol";

/// @notice Deploys all ProofPair contracts to Base Sepolia.
/// Run: forge script script/Deploy.s.sol --rpc-url base_sepolia --broadcast --verify
contract Deploy is Script {
    function run() external {
        vm.startBroadcast(vm.envUint("DEPLOYER_PRIVATE_KEY"));
        // TODO: deploy IssuerRegistry, JobPolicy, CredentialRegistry and log their addresses
        vm.stopBroadcast();
    }
}
