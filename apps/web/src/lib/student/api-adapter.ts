import {
  checkCumulativeDisclosure,
  checkRecruiter,
  createDisclosureProof,
  evaluateRequest,
  verifyCredential,
  type ClaimKey,
  type Credential,
  type VerificationRequest,
} from "@proofpair/core";
import type { Address } from "viem";
import { chain, getRequest, receiveCredential, sendAnswer } from "@/lib/api";
import { getStudentHistory } from "./storage";
import type { CredentialImportPreview, StoredCredential, StudentApi, StudentRequest } from "./models";

export const studentApi: StudentApi = {
  isRevoked: ({ credential }) => chain().isRevoked(credential.statusId, credential.issuer),

  checkRecruiter: (request) => checkRecruiter(request, chain()),

  async evaluateRequest(request) {
    const check = await checkRecruiter(request, chain());
    if (check.status !== "verified") throw new Error("The recruiter is not verified.");
    return evaluateRequest(request, check.policy);
  },

  async checkHistory(company, claims) {
    const history = (await getStudentHistory())
      .filter((receipt) => receipt.company)
      .map((receipt) => ({
        company: receipt.company as Address,
        jobId: BigInt(receipt.jobId ?? 0),
        claims: receipt.sharedClaims,
        notProven: receipt.notProvenClaims,
        at: Math.floor(receipt.sharedAt / 1000),
      }));
    const warning = checkCumulativeDisclosure(history, company as Address, claims);
    return warning ? [warning] : [];
  },

  async createProof(stored, claims, request) {
    return createDisclosureProof(stored.credential, claims, request);
  },

  async sendProof(requestId, proof) {
    await sendAnswer(requestId, proof);
    return { success: true };
  },
};

/** Tells the recruiter the student said no. */
export const declineRequest = (requestId: string) => sendAnswer(requestId, { declined: true });

/** Checks the signature, the issuer and revocation, and returns what the wallet stores. */
export async function checkCredential(credential: Credential): Promise<StoredCredential> {
  const [{ valid }, issuer] = await Promise.all([
    verifyCredential(credential, chain()),
    chain().getIssuerStatus(credential.issuer),
  ]);
  if (!valid || !issuer.registered) {
    throw new Error("This credential is not valid. It was revoked, changed, or not signed by a registered university.");
  }
  return {
    id: credential.statusId,
    universityName: issuer.name,
    issuedAt: credential.issuedAt * 1000,
    credential,
    importedAt: Date.now(),
  };
}

// The relay hands a credential out once, so a second render must not fetch it again.
const previews = new Map<string, Promise<CredentialImportPreview>>();

/** Downloads the credential behind a one-time link and checks it against the chain. */
export function getCredentialImportPreview(relayId: string): Promise<CredentialImportPreview> {
  if (!relayId.trim()) return Promise.reject(new Error("Invalid credential import link."));
  if (!previews.has(relayId)) {
    previews.set(
      relayId,
      receiveCredential(relayId)
        .then(checkCredential)
        .then((stored) => ({
          relayId,
          universityName: stored.universityName,
          issuedAt: stored.issuedAt,
          claims: stored.credential.claims.filter((claim) => claim.value).map((claim) => claim.key as ClaimKey),
          credential: stored.credential,
        })),
    );
  }
  return previews.get(relayId)!;
}

export async function getStudentRequest(requestId: string): Promise<StudentRequest> {
  if (!requestId.trim()) throw new Error("Invalid verification request ID.");
  const request: VerificationRequest = await getRequest(requestId);
  return { id: requestId, request };
}
