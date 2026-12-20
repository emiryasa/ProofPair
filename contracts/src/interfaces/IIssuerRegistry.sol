// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

interface IIssuerRegistry {
    enum IssuerType {
        University,
        Company
    }

    struct Issuer {
        IssuerType kind;
        bool active;
        address signer;
        string name;
    }

    /// @notice Issuer id of a current signer, or 0 if the address is not a signer.
    function issuerIdOf(address signer) external view returns (uint256);

    /// @notice Unknown ids return an empty, inactive issuer.
    function getIssuer(uint256 issuerId) external view returns (Issuer memory);

    function isActiveIssuer(address signer) external view returns (bool);
}
