// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {Test} from "forge-std/Test.sol";
import {IssuerRegistry} from "../src/IssuerRegistry.sol";
import {JobPolicy} from "../src/JobPolicy.sol";
import {IIssuerRegistry} from "../src/interfaces/IIssuerRegistry.sol";

contract JobPolicyTest is Test {
    IssuerRegistry registry = new IssuerRegistry();
    JobPolicy policy = new JobPolicy(registry);

    address company = makeAddr("company");
    address rival = makeAddr("rival");
    address university = makeAddr("university");
    address stranger = makeAddr("stranger");
    address recruiter = makeAddr("recruiter");

    uint32 constant MASK = 11; // degree_cs, gpa_gte_7, grad_year_2025_2026
    uint256 companyId;
    uint256 jobId;
    uint64 expiry = uint64(block.timestamp + 30 days);

    function setUp() public {
        companyId = registry.addIssuer(IIssuerRegistry.IssuerType.Company, "Nova", company);
        registry.addIssuer(IIssuerRegistry.IssuerType.Company, "Rival", rival);
        registry.addIssuer(IIssuerRegistry.IssuerType.University, "YTU", university);
        vm.prank(company);
        jobId = policy.createJob("Frontend", MASK);
    }

    function test_createJob() public view {
        JobPolicy.Job memory job = policy.getJob(jobId);
        assertEq(job.companyId, companyId);
        assertEq(job.title, "Frontend");
        assertEq(job.latestVersion, 1);
        JobPolicy.Policy memory p = policy.getPolicy(jobId, 1);
        assertEq(p.claimsMask, MASK);
        assertEq(p.lockedAt, block.timestamp);
        assertEq(p.policyHash, keccak256(abi.encode("Frontend", uint256(MASK), uint256(1))));
    }

    function test_onlyActiveCompaniesCreateJobs() public {
        registry.setActive(companyId, false);
        address[3] memory callers = [stranger, university, company];
        for (uint256 i = 0; i < callers.length; i++) {
            vm.prank(callers[i]);
            vm.expectRevert(JobPolicy.NotActiveCompany.selector);
            policy.createJob("Nope", MASK);
        }
    }

    function test_emptyPolicyReverts() public {
        vm.prank(company);
        vm.expectRevert(JobPolicy.EmptyPolicy.selector);
        policy.createJob("Empty", 0);
    }

    function test_newVersionKeepsTheOldOne() public {
        vm.prank(company);
        policy.publishNewVersion(jobId, 5);
        assertEq(policy.getJob(jobId).latestVersion, 2);
        assertEq(policy.getPolicy(jobId, 1).claimsMask, MASK);
        assertEq(policy.getPolicy(jobId, 2).claimsMask, 5);
    }

    function test_unknownPolicyReverts() public {
        vm.expectRevert(JobPolicy.UnknownPolicy.selector);
        policy.getPolicy(jobId, 2);
        vm.expectRevert(JobPolicy.UnknownPolicy.selector);
        policy.getPolicy(99, 1);
    }

    function test_onlyTheJobsCompanyManagesIt() public {
        vm.startPrank(rival);
        vm.expectRevert(JobPolicy.NotJobOwner.selector);
        policy.publishNewVersion(jobId, 1);
        vm.expectRevert(JobPolicy.NotJobOwner.selector);
        policy.authorizeRecruiter(jobId, recruiter, expiry);
        vm.expectRevert(JobPolicy.NotJobOwner.selector);
        policy.revokeRecruiter(jobId, recruiter);
        vm.stopPrank();

        // A stranger has company id 0, and so does a job that does not exist.
        vm.prank(stranger);
        vm.expectRevert(JobPolicy.NotActiveCompany.selector);
        policy.publishNewVersion(99, 1);
    }

    function test_recruiterLifecycle() public {
        assertFalse(policy.isRecruiterAuthorized(jobId, recruiter));
        vm.startPrank(company);
        policy.authorizeRecruiter(jobId, recruiter, expiry);
        assertTrue(policy.isRecruiterAuthorized(jobId, recruiter));
        assertFalse(policy.isRecruiterAuthorized(jobId + 1, recruiter));

        policy.revokeRecruiter(jobId, recruiter);
        assertFalse(policy.isRecruiterAuthorized(jobId, recruiter));

        policy.authorizeRecruiter(jobId, recruiter, expiry);
        (address[] memory recruiters, uint256[] memory expiries) = policy.getRecruiters(jobId);
        assertEq(recruiters.length, 1);
        assertEq(recruiters[0], recruiter);
        assertEq(expiries[0], expiry);

        vm.warp(expiry);
        assertFalse(policy.isRecruiterAuthorized(jobId, recruiter));
    }

    function test_invalidRecruiterInput() public {
        vm.startPrank(company);
        vm.expectRevert(JobPolicy.InvalidExpiry.selector);
        policy.authorizeRecruiter(jobId, recruiter, uint64(block.timestamp));
        vm.expectRevert(JobPolicy.UnknownRecruiter.selector);
        policy.revokeRecruiter(jobId, recruiter);
    }

    function test_deactivatedCompanyLosesItsRecruiters() public {
        vm.prank(company);
        policy.authorizeRecruiter(jobId, recruiter, expiry);
        registry.setActive(companyId, false);
        assertFalse(policy.isRecruiterAuthorized(jobId, recruiter));
    }

    function test_jobsSurviveSignerRotation() public {
        registry.rotateSigner(companyId, stranger);
        vm.prank(company);
        vm.expectRevert(JobPolicy.NotActiveCompany.selector);
        policy.publishNewVersion(jobId, 1);
        vm.prank(stranger);
        policy.publishNewVersion(jobId, 1);
        assertEq(policy.getJob(jobId).latestVersion, 2);
    }
}
