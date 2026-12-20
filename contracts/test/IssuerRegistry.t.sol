// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {Test} from "forge-std/Test.sol";
import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";
import {IssuerRegistry} from "../src/IssuerRegistry.sol";
import {IIssuerRegistry} from "../src/interfaces/IIssuerRegistry.sol";

contract IssuerRegistryTest is Test {
    IssuerRegistry registry = new IssuerRegistry();
    address signer = makeAddr("signer");
    address other = makeAddr("other");
    uint256 id;

    function setUp() public {
        id = registry.addIssuer(IIssuerRegistry.IssuerType.Company, "Nova", signer);
    }

    function test_addIssuer() public view {
        IIssuerRegistry.Issuer memory issuer = registry.getIssuer(registry.issuerIdOf(signer));
        assertEq(issuer.name, "Nova");
        assertEq(issuer.signer, signer);
        assertTrue(issuer.kind == IIssuerRegistry.IssuerType.Company);
        assertTrue(registry.isActiveIssuer(signer));
        assertFalse(registry.isActiveIssuer(other));
        assertFalse(registry.isActiveIssuer(address(0)));
    }

    function test_signerMustBeUnusedAndNonZero() public {
        vm.expectRevert(IssuerRegistry.InvalidSigner.selector);
        registry.addIssuer(IIssuerRegistry.IssuerType.University, "Copy", signer);
        vm.expectRevert(IssuerRegistry.InvalidSigner.selector);
        registry.rotateSigner(id, address(0));
        vm.expectRevert(IssuerRegistry.InvalidSigner.selector);
        registry.rotateSigner(id, signer);
    }

    function test_setActive() public {
        registry.setActive(id, false);
        assertFalse(registry.isActiveIssuer(signer));
        registry.setActive(id, true);
        assertTrue(registry.isActiveIssuer(signer));
    }

    function test_rotateSigner() public {
        registry.rotateSigner(id, other);
        assertFalse(registry.isActiveIssuer(signer));
        assertEq(registry.issuerIdOf(other), id);
        assertEq(registry.getIssuer(id).signer, other);
    }

    function test_unknownIssuerReverts() public {
        vm.expectRevert(IssuerRegistry.UnknownIssuer.selector);
        registry.setActive(99, true);
        vm.expectRevert(IssuerRegistry.UnknownIssuer.selector);
        registry.rotateSigner(0, other);
    }

    function test_onlyOwner() public {
        bytes memory err =
            abi.encodeWithSelector(Ownable.OwnableUnauthorizedAccount.selector, other);
        vm.startPrank(other);
        vm.expectRevert(err);
        registry.addIssuer(IIssuerRegistry.IssuerType.Company, "Fake", other);
        vm.expectRevert(err);
        registry.setActive(id, false);
        vm.expectRevert(err);
        registry.rotateSigner(id, other);
    }
}
