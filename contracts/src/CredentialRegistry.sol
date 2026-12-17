// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

/// @title CredentialRegistry
/// @notice Revocation status of issued credentials, keyed by a random status id.
/// @dev Owner: Batuhan. No names, student numbers or other personal data onchain.
///
/// TODO (build week):
///  - revoke(statusId): only the issuing university's signer
///  - view: isRevoked(statusId)
///  - future: W3C Bitstring Status List
contract CredentialRegistry {}
