// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {Test} from "forge-std/Test.sol";
import {CredentialRegistry} from "../src/CredentialRegistry.sol";

contract CredentialRegistryTest is Test {
    CredentialRegistry registry = new CredentialRegistry();
    address university = makeAddr("university");
    address attacker = makeAddr("attacker");
    bytes32 constant STATUS_ID = keccak256("status");

    function test_revoke() public {
        assertFalse(registry.isRevoked(STATUS_ID, university));
        vm.expectEmit();
        emit CredentialRegistry.CredentialRevoked(university, STATUS_ID);
        vm.prank(university);
        registry.revoke(STATUS_ID);
        assertTrue(registry.isRevoked(STATUS_ID, university));
        assertFalse(registry.isRevoked(keccak256("another"), university));
    }

    function test_othersCannotRevokeAUniversitysCredential() public {
        vm.prank(attacker);
        registry.revoke(STATUS_ID);
        assertFalse(registry.isRevoked(STATUS_ID, university));
    }
}
