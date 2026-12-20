// Owner: Batuhan. Credential issuing and selective disclosure (Merkle + EIP-712).
import { StandardMerkleTree } from "@openzeppelin/merkle-tree";
import { verifyTypedData, type Address, type Hex } from "viem";
import type { ChainReader } from "./chain";
import { CLAIM_KEYS } from "./claims";
import { EIP712_DOMAIN } from "./contracts";
import { nowSeconds, randomBytes32 } from "./util";
import type { ClaimKey, Credential, DisclosureProof, ProofCheckResult, VerificationRequest } from "./types";

const LEAF_ENCODING = ["string", "bool", "bytes32"];

type Claim = Credential["claims"][number];
const toLeaf = ({ key, value, salt }: Claim) => [key, value, salt];

function credentialTypedData(message: { issuer: Address; statusId: Hex; merkleRoot: Hex }) {
  return {
    domain: EIP712_DOMAIN,
    types: {
      Credential: [
        { name: "issuer", type: "address" },
        { name: "statusId", type: "bytes32" },
        { name: "merkleRoot", type: "bytes32" },
      ],
    },
    primaryType: "Credential",
    message,
  } as const;
}

/** A viem account fits as is. With wagmi, pass the address and `signTypedDataAsync`. */
export interface CredentialSigner {
  address: Address;
  signTypedData(data: ReturnType<typeof credentialTypedData>): Promise<Hex>;
}

export async function issueCredential(input: {
  claims: Record<ClaimKey, boolean>;
  signer: CredentialSigner;
}): Promise<Credential> {
  // The salts stop a verifier from guessing the claims that were not disclosed.
  const claims = CLAIM_KEYS.map((key) => ({ key, value: input.claims[key], salt: randomBytes32() }));
  const signed = {
    issuer: input.signer.address,
    statusId: randomBytes32(),
    merkleRoot: StandardMerkleTree.of(claims.map(toLeaf), LEAF_ENCODING).root as Hex,
  };
  const signature = await input.signer.signTypedData(credentialTypedData(signed));
  return { ...signed, claims, signature, issuedAt: nowSeconds() };
}

/** Throws if the credential cannot prove one of the claims. */
export function createDisclosureProof(
  credential: Credential,
  claims: ClaimKey[],
  request: Pick<VerificationRequest, "nonce">,
): DisclosureProof {
  const tree = StandardMerkleTree.of(credential.claims.map(toLeaf), LEAF_ENCODING);
  return {
    credentialIssuer: credential.issuer,
    statusId: credential.statusId,
    merkleRoot: credential.merkleRoot,
    credentialSignature: credential.signature,
    disclosed: claims.map((key) => {
      const claim = credential.claims.find((c) => c.key === key);
      if (!claim?.value) throw new Error(`Credential cannot prove ${key}`);
      return { ...claim, proof: tree.getProof(toLeaf(claim)) as Hex[] };
    }),
    requestNonce: request.nonce,
  };
}

/**
 * The proof is untrusted input: malformed data is reported as invalid, only chain read errors throw.
 * `claims` in the result lists only the facts that were proven true.
 */
export async function verifyDisclosureProof(
  proof: DisclosureProof,
  request: Pick<VerificationRequest, "nonce">,
  chain: Pick<ChainReader, "getIssuerStatus" | "isRevoked">,
): Promise<ProofCheckResult> {
  // shortcut: the student does not sign the nonce, so a leaked proof can be re-bound to another
  // request. Add a holder key signature when that leaves "out of scope".
  if (proof.requestNonce !== request.nonce) return { valid: false, reason: "nonce_mismatch" };

  const { credentialIssuer: issuer, statusId, merkleRoot } = proof;
  const signatureOk = await verifyTypedData({
    ...credentialTypedData({ issuer, statusId, merkleRoot }),
    address: issuer,
    signature: proof.credentialSignature,
  }).catch(() => false);
  if (!signatureOk) return { valid: false, reason: "bad_signature" };

  if (!merkleProofsOk(proof)) return { valid: false, reason: "bad_merkle_proof" };

  const [status, revoked] = await Promise.all([chain.getIssuerStatus(issuer), chain.isRevoked(statusId, issuer)]);
  if (!status.registered || status.kind !== "university") return { valid: false, reason: "bad_issuer" };
  if (revoked) return { valid: false, reason: "revoked" };

  return { valid: true, claims: proof.disclosed.filter((d) => d.value === true).map((d) => d.key) };
}

/** For the student, before saving a credential: the same checks a recruiter would run on all its true claims. */
export async function verifyCredential(
  credential: Credential,
  chain: Pick<ChainReader, "getIssuerStatus" | "isRevoked">,
): Promise<ProofCheckResult> {
  const claims = credential.claims.filter((c) => c.value).map((c) => c.key);
  const request = { nonce: randomBytes32() };
  return verifyDisclosureProof(createDisclosureProof(credential, claims, request), request, chain);
}

function merkleProofsOk({ merkleRoot, disclosed }: DisclosureProof): boolean {
  try {
    return disclosed.every((d) => StandardMerkleTree.verify(merkleRoot, LEAF_ENCODING, toLeaf(d), d.proof));
  } catch {
    return false;
  }
}
