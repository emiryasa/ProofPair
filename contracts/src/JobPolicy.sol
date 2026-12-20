// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {EnumerableMap} from "@openzeppelin/contracts/utils/structs/EnumerableMap.sol";
import {IIssuerRegistry} from "./interfaces/IIssuerRegistry.sol";

/// @title JobPolicy
/// @notice Job Policy Lock: each job's allowed data requests are fixed onchain before it is
///         published, and recruiters are authorized per job.
/// @dev Owner: Batuhan. Jobs belong to an issuer id, so they survive a signer rotation.
contract JobPolicy {
    using EnumerableMap for EnumerableMap.AddressToUintMap;

    struct Job {
        uint256 companyId;
        uint32 latestVersion;
        string title;
    }

    struct Policy {
        /// Bit order is defined by CLAIM_KEYS in packages/core/src/claims.ts.
        uint32 claimsMask;
        uint64 lockedAt;
        bytes32 policyHash;
    }

    IIssuerRegistry public immutable issuerRegistry;

    /// @notice Job ids run from 1 to jobCount.
    uint256 public jobCount;
    mapping(uint256 jobId => Job) private _jobs;
    mapping(uint256 jobId => mapping(uint32 version => Policy)) private _policies;
    /// Recruiter to expiry time. 0 means revoked.
    mapping(uint256 jobId => EnumerableMap.AddressToUintMap) private _recruiters;

    event JobCreated(uint256 indexed jobId, uint256 indexed companyId, string title);
    event PolicyPublished(
        uint256 indexed jobId, uint32 version, uint32 claimsMask, bytes32 policyHash
    );
    event RecruiterAuthorized(uint256 indexed jobId, address indexed recruiter, uint64 expiresAt);
    event RecruiterRevoked(uint256 indexed jobId, address indexed recruiter);

    error NotActiveCompany();
    error NotJobOwner();
    error EmptyPolicy();
    error InvalidExpiry();
    error UnknownRecruiter();
    error UnknownPolicy();

    constructor(IIssuerRegistry registry) {
        issuerRegistry = registry;
    }

    modifier onlyJobOwner(uint256 jobId) {
        if (_activeCompanyId() != _jobs[jobId].companyId) revert NotJobOwner();
        _;
    }

    function createJob(string calldata title, uint32 claimsMask) external returns (uint256 jobId) {
        uint256 companyId = _activeCompanyId();
        jobId = ++jobCount;
        _jobs[jobId] = Job({companyId: companyId, latestVersion: 0, title: title});
        emit JobCreated(jobId, companyId, title);
        _publish(jobId, claimsMask);
    }

    /// @notice Earlier versions stay readable and unchanged.
    function publishNewVersion(uint256 jobId, uint32 claimsMask) external onlyJobOwner(jobId) {
        _publish(jobId, claimsMask);
    }

    /// @notice Calling this again for the same recruiter replaces the expiry.
    function authorizeRecruiter(uint256 jobId, address recruiter, uint64 expiresAt)
        external
        onlyJobOwner(jobId)
    {
        if (expiresAt <= block.timestamp) revert InvalidExpiry();
        _recruiters[jobId].set(recruiter, expiresAt);
        emit RecruiterAuthorized(jobId, recruiter, expiresAt);
    }

    function revokeRecruiter(uint256 jobId, address recruiter) external onlyJobOwner(jobId) {
        if (!_recruiters[jobId].contains(recruiter)) revert UnknownRecruiter();
        _recruiters[jobId].set(recruiter, 0);
        emit RecruiterRevoked(jobId, recruiter);
    }

    /// @notice False as soon as the company itself is deactivated.
    function isRecruiterAuthorized(uint256 jobId, address recruiter) external view returns (bool) {
        (, uint256 expiresAt) = _recruiters[jobId].tryGet(recruiter);
        return
            expiresAt > block.timestamp && issuerRegistry.getIssuer(_jobs[jobId].companyId).active;
    }

    /// @notice Every recruiter ever authorized for the job. An expiry of 0 means revoked.
    function getRecruiters(uint256 jobId)
        external
        view
        returns (address[] memory recruiters, uint256[] memory expiries)
    {
        recruiters = _recruiters[jobId].keys();
        expiries = new uint256[](recruiters.length);
        for (uint256 i = 0; i < recruiters.length; i++) {
            expiries[i] = _recruiters[jobId].get(recruiters[i]);
        }
    }

    /// @notice Unknown jobs return companyId 0.
    function getJob(uint256 jobId) external view returns (Job memory) {
        return _jobs[jobId];
    }

    function getPolicy(uint256 jobId, uint32 version) external view returns (Policy memory policy) {
        policy = _policies[jobId][version];
        if (policy.lockedAt == 0) revert UnknownPolicy();
    }

    function _publish(uint256 jobId, uint32 claimsMask) private {
        if (claimsMask == 0) revert EmptyPolicy();
        Job storage job = _jobs[jobId];
        uint32 version = ++job.latestVersion;
        bytes32 policyHash = keccak256(abi.encode(job.title, claimsMask, version));
        _policies[jobId][version] = Policy({
            claimsMask: claimsMask, lockedAt: uint64(block.timestamp), policyHash: policyHash
        });
        emit PolicyPublished(jobId, version, claimsMask, policyHash);
    }

    function _activeCompanyId() private view returns (uint256 companyId) {
        companyId = issuerRegistry.issuerIdOf(msg.sender);
        IIssuerRegistry.Issuer memory issuer = issuerRegistry.getIssuer(companyId);
        if (!issuer.active || issuer.kind != IIssuerRegistry.IssuerType.Company) {
            revert NotActiveCompany();
        }
    }
}
