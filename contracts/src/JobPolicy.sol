// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

/// @title JobPolicy
/// @notice Job Policy Lock: each job's allowed data requests are fixed onchain before it is
///         published, and recruiters are authorized per job.
/// @dev Owner: Emir.
///
/// TODO (build week):
///  - createJob(companyId, policyHash, allowedClaims) -> jobId, version 1
///  - publishNewVersion(jobId, policyHash, allowedClaims): old applications stay on the old version
///  - authorizeRecruiter(jobId, recruiter, expiry) / revokeRecruiter(jobId, recruiter)
///  - view: getPolicy(jobId, version), isRecruiterAuthorized(jobId, recruiter)
///  - only the company's registered signer (IssuerRegistry) may manage its jobs
contract JobPolicy {}
