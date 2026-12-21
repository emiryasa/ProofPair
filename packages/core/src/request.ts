// Owner: Batuhan. Signed recruiter requests. Single use is enforced by the relay, which keeps
// one answer per request, and by the nonce that verifyDisclosureProof compares.
import { verifyTypedData, type Address, type Hex } from "viem";
import type { ChainReader } from "./chain";
import { EIP712_DOMAIN } from "./contracts";
import { nowSeconds, randomBytes32 } from "./util";
import type { RecruiterCheckResult, VerificationRequest } from "./types";

type UnsignedRequest = Omit<VerificationRequest, "signature">;

function requestTypedData({ jobId, policyVersion, recruiter, requested, nonce, expiresAt }: UnsignedRequest) {
  return {
    domain: EIP712_DOMAIN,
    types: {
      VerificationRequest: [
        { name: "jobId", type: "uint256" },
        { name: "policyVersion", type: "uint32" },
        { name: "recruiter", type: "address" },
        { name: "requested", type: "string[]" },
        { name: "nonce", type: "bytes32" },
        { name: "expiresAt", type: "uint64" },
      ],
    },
    primaryType: "VerificationRequest",
    message: { jobId, policyVersion, recruiter, requested, nonce, expiresAt: BigInt(expiresAt) },
  } as const;
}

export interface RequestSigner {
  address: Address;
  signTypedData(data: ReturnType<typeof requestTypedData>): Promise<Hex>;
}

export async function createVerificationRequest(
  input: Omit<UnsignedRequest, "nonce" | "recruiter">,
  signer: RequestSigner,
): Promise<VerificationRequest> {
  const unsigned = { ...input, recruiter: signer.address, nonce: randomBytes32() };
  return { ...unsigned, signature: await signer.signTypedData(requestTypedData(unsigned)) };
}

/** The request is untrusted input: malformed data is reported as unverified, only chain read errors throw. */
export async function checkRecruiter(
  request: VerificationRequest,
  chain: Pick<ChainReader, "getIssuerStatus" | "getPolicy" | "isRecruiterAuthorized">,
): Promise<RecruiterCheckResult> {
  if (!(await signatureOk(request))) return { status: "unverified", reason: "bad_signature" };
  if (request.expiresAt <= nowSeconds()) return { status: "unverified", reason: "expired" };

  const [policy, latest] = await Promise.all([
    chain.getPolicy(request.jobId, request.policyVersion),
    chain.getPolicy(request.jobId),
  ]);
  if (!policy || !latest) return { status: "unverified", reason: "unknown_job" };

  const [company, authorized] = await Promise.all([
    chain.getIssuerStatus(policy.company),
    chain.isRecruiterAuthorized(request.jobId, request.recruiter),
  ]);
  if (!company.registered) return { status: "unverified", reason: "unknown_company" };
  if (!authorized) return { status: "unverified", reason: "not_authorized" };
  // Otherwise a recruiter could keep asking under an older, looser policy.
  if (policy.version !== latest.version) return { status: "unverified", reason: "outdated_policy" };
  return { status: "verified", companyName: company.name, policy };
}

async function signatureOk(request: VerificationRequest): Promise<boolean> {
  try {
    return await verifyTypedData({
      ...requestTypedData(request),
      address: request.recruiter,
      signature: request.signature,
    });
  } catch {
    return false;
  }
}
