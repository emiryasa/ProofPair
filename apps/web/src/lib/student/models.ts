import type {
  ClaimKey,
  RequestedItem,
  Credential,
  VerificationRequest,
  RecruiterCheckResult,
  FirewallDecision,
  PrivacyWarning,
  DisclosureProof,
} from "@proofpair/core";

// Local signing key stored in the browser's IndexedDB.
export interface StudentWalletKey {
  publicKey: CryptoKey;
  privateKey: CryptoKey;
  createdAt: number;
}

// Credential stored in the student's local wallet.
export interface StoredCredential {
  id: string;
  universityName: string;
  issuedAt: number;
  credential: Credential;
  importedAt: number;
}

// Recruiter request loaded by its request ID.
export interface StudentRequest {
  id: string;
  request: VerificationRequest;
  companyName?: string;
  jobTitle?: string;
}

// Privacy receipt saved after a successful proof submission.
export interface PrivacyReceipt {
  id: string;
  requestId: string;
  companyName: string;
  jobTitle: string;
  /** Empty when the student declined. */
  sharedClaims: ClaimKey[];
  /** Asked for but not proven. The company sees these as missing. */
  notProvenClaims?: ClaimKey[];
  /** Milliseconds, like Date.now(). */
  sharedAt: number;
  /** The company's wallet, used by the Privacy History check. */
  company?: string;
  jobId?: string;
  transactionId?: string;
}

// A verified request the student opened but has not answered yet.
export interface PendingRequest {
  id: string;
  companyName: string;
  jobTitle: string;
  requested: RequestedItem[];
  /** Milliseconds, like Date.now(). */
  openedAt: number;
  expiresAt: number;
}

// Data returned by the privacy firewall for display.
export interface StudentFirewallResult {
  decision: FirewallDecision;
  warnings: PrivacyWarning[];
  shareableClaims: ClaimKey[];
  blockedItems: RequestedItem[];
  hasUsableCredential: boolean;
}

// Preview information returned when importing a credential.
export interface CredentialImportPreview {
  relayId: string;
  universityName: string;
  issuedAt: number;
  claims: ClaimKey[];
  credential: Credential;
}

// Four-step request flow state.
export type StudentRequestStep =
  | "recruiter-check"
  | "privacy-firewall"
  | "consent"
  | "done";

// IndexedDB storage keys.
export const STUDENT_STORAGE_KEYS = {
  walletKey: "pp.student.key",
  credentials: "pp.student.credentials",
  history: "pp.student.history",
  pending: "pp.student.pending",
} as const;

// Result of saving a credential.
export interface SaveCredentialResult {
  success: boolean;
  credentialId?: string;
  error?: string;
}

// Result of sending a proof.
export interface SendProofResult {
  success: boolean;
  receipt?: PrivacyReceipt;
  error?: string;
}

// What the pages need from the chain and the relay; see api-adapter.ts.
export interface StudentApi {
  isRevoked(credential: StoredCredential): Promise<boolean>;

  checkRecruiter(
    request: VerificationRequest
  ): Promise<RecruiterCheckResult>;

  evaluateRequest(
    request: VerificationRequest
  ): Promise<FirewallDecision>;

  checkHistory(
    company: string,
    claims: ClaimKey[]
  ): Promise<PrivacyWarning[]>;

  createProof(
    credential: StoredCredential,
    claims: ClaimKey[],
    request: VerificationRequest
  ): Promise<DisclosureProof>;

  sendProof(
    requestId: string,
    proof: DisclosureProof
  ): Promise<SendProofResult>;
}
