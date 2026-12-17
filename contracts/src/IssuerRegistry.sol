// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

/// @title IssuerRegistry
/// @notice Onchain list of trusted universities and companies and their signing keys.
/// @dev Owner: Emir. MVP: entries are approved by the owner (a Safe multisig later).
///      DNS-based domain verification is a future version.
///
/// TODO (build week):
///  - struct Issuer { IssuerType kind; string name; string domain; address signer; bool active; }
///  - addIssuer, deactivateIssuer, rotateSigner
///  - view: isActiveIssuer(signer), getIssuer(id)
///  - events for every change
contract IssuerRegistry {
    enum IssuerType {
        University,
        Company
    }
}
