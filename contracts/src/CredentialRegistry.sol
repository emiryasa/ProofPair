// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

/// @title CredentialRegistry
/// @notice Revocation status of issued credentials, keyed by issuer and a random status id.
/// @dev Owner: Batuhan. No names, student numbers or other personal data onchain.
///      Anyone may call `revoke`, but it only affects credentials signed by the caller, so a
///      university's credentials can be revoked by that university alone.
///      Future: W3C Bitstring Status List.
contract CredentialRegistry {
    mapping(address issuer => mapping(bytes32 statusId => bool)) private _revoked;

    event CredentialRevoked(address indexed issuer, bytes32 indexed statusId);

    function revoke(bytes32 statusId) external {
        _revoked[msg.sender][statusId] = true;
        emit CredentialRevoked(msg.sender, statusId);
    }

    function isRevoked(bytes32 statusId, address issuer) external view returns (bool) {
        return _revoked[issuer][statusId];
    }
}
