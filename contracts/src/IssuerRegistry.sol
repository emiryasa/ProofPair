// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";
import {IIssuerRegistry} from "./interfaces/IIssuerRegistry.sol";

/// @title IssuerRegistry
/// @notice Onchain list of trusted universities and companies and their signing keys.
/// @dev Owner: Batuhan. MVP: entries are approved by the owner (a Safe multisig later).
///      DNS-based domain verification is a future version.
contract IssuerRegistry is IIssuerRegistry, Ownable {
    uint256 public issuerCount;
    mapping(uint256 issuerId => Issuer) private _issuers;
    mapping(address signer => uint256 issuerId) public issuerIdOf;

    event IssuerAdded(
        uint256 indexed issuerId, IssuerType kind, string name, address indexed signer
    );
    event IssuerActiveSet(uint256 indexed issuerId, bool active);
    event SignerRotated(
        uint256 indexed issuerId, address indexed oldSigner, address indexed newSigner
    );

    error InvalidSigner();
    error UnknownIssuer();

    constructor() Ownable(msg.sender) {}

    function addIssuer(IssuerType kind, string calldata name, address signer)
        external
        onlyOwner
        returns (uint256 issuerId)
    {
        issuerId = ++issuerCount;
        _claimSigner(issuerId, signer);
        _issuers[issuerId] = Issuer({kind: kind, active: true, signer: signer, name: name});
        emit IssuerAdded(issuerId, kind, name, signer);
    }

    function setActive(uint256 issuerId, bool active) external onlyOwner {
        _existing(issuerId).active = active;
        emit IssuerActiveSet(issuerId, active);
    }

    /// @notice Credentials signed with the old key stop verifying and must be issued again.
    function rotateSigner(uint256 issuerId, address newSigner) external onlyOwner {
        Issuer storage issuer = _existing(issuerId);
        address oldSigner = issuer.signer;
        _claimSigner(issuerId, newSigner);
        delete issuerIdOf[oldSigner];
        issuer.signer = newSigner;
        emit SignerRotated(issuerId, oldSigner, newSigner);
    }

    function getIssuer(uint256 issuerId) external view returns (Issuer memory) {
        return _issuers[issuerId];
    }

    function isActiveIssuer(address signer) external view returns (bool) {
        return _issuers[issuerIdOf[signer]].active;
    }

    function _claimSigner(uint256 issuerId, address signer) private {
        if (signer == address(0) || issuerIdOf[signer] != 0) revert InvalidSigner();
        issuerIdOf[signer] = issuerId;
    }

    function _existing(uint256 issuerId) private view returns (Issuer storage issuer) {
        issuer = _issuers[issuerId];
        if (issuer.signer == address(0)) revert UnknownIssuer();
    }
}
