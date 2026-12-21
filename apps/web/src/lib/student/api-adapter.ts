import type {
  StudentApi,
  StoredCredential,
  CredentialImportPreview,
  StudentRequest,
} from "./models";

import type {
  ClaimKey,
  VerificationRequest,
} from "@proofpair/core";

export class StudentIntegrationPendingError extends Error {
  constructor(operation: string) {
    super(
      `${operation} is not available yet. Backend integration is pending.`
    );

    this.name = "StudentIntegrationPendingError";
  }
}

function pending(operation: string): never {
  throw new StudentIntegrationPendingError(operation);
}

/**
 * Student API adapter.
 *
 * These methods are integration placeholders.
 * They must be connected to real backend endpoints before production use.
 */
export const studentApi: StudentApi = {
  async isRevoked(
    _credential: StoredCredential
  ): Promise<boolean> {
    return pending("Credential revocation check");
  },

  async checkRecruiter(
    _request: VerificationRequest
  ) {
    return pending("Recruiter verification");
  },

  async evaluateRequest(
    _request: VerificationRequest
  ) {
    return pending("Privacy firewall evaluation");
  },

  async checkHistory(
    _company: string,
    _claims: ClaimKey[]
  ) {
    return pending("Disclosure history check");
  },

  async createProof(
    _credential: StoredCredential,
    _claims: ClaimKey[],
    _request: VerificationRequest
  ) {
    return pending("Proof generation");
  },

  async sendProof(
    _requestId: string,
    _proof
  ) {
    return pending("Proof submission");
  },
};

/**
 * Identify integration-pending errors in the UI.
 */
export function isIntegrationPendingError(
  error: unknown
): error is StudentIntegrationPendingError {
  return error instanceof StudentIntegrationPendingError;
}

/**
 * Retrieve a one-time credential relay item.
 * Backend relay integration is pending.
 */
export async function getCredentialImportPreview(
  relayId: string
): Promise<CredentialImportPreview> {
  if (!relayId.trim()) {
    throw new Error("Invalid credential import link.");
  }

  throw new StudentIntegrationPendingError(
    "Credential relay retrieval"
  );
}

export async function getStudentRequest(
  requestId: string
): Promise<StudentRequest> {
  if (!requestId.trim()) {
    throw new Error("Invalid verification request ID.");
  }

  throw new StudentIntegrationPendingError(
    "Verification request retrieval"
  );
}
