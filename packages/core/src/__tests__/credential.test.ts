import { StandardMerkleTree } from "@openzeppelin/merkle-tree";
import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";
import { beforeAll, describe, expect, it } from "vitest";
import {
  createDisclosureProof,
  deriveClaims,
  issueCredential,
  verifyCredential,
  verifyDisclosureProof,
  type Credential,
  type DisclosureProof,
  type ChainReader,
  type VerificationRequest,
} from "../index";

const university = privateKeyToAccount(generatePrivateKey());
const request: VerificationRequest = {
  jobId: 1n,
  policyVersion: 1,
  recruiter: "0x0000000000000000000000000000000000000001",
  requested: ["degree_cs", "gpa_gte_7"],
  nonce: "0x01",
  expiresAt: 0,
  signature: "0x",
};
const chain: Pick<ChainReader, "getIssuerStatus" | "isRevoked"> = {
  getIssuerStatus: async (address) => ({ registered: address === university.address, kind: "university", name: "YTU" }),
  isRevoked: async () => false,
};

let credential: Credential;
let proof: DisclosureProof;

beforeAll(async () => {
  const claims = deriveClaims({ degree: "Computer Science", gpa: 7.6, gradYear: 2026, activeStudent: true });
  credential = await issueCredential({ claims, signer: university });
  proof = createDisclosureProof(credential, ["degree_cs", "gpa_gte_7"], request);
});

const check = (p: DisclosureProof, c = chain) => verifyDisclosureProof(p, request, c);

describe("credential", () => {
  it("proves the disclosed claims, also after a JSON round trip", async () => {
    expect(await check(JSON.parse(JSON.stringify(proof)))).toEqual({ valid: true, claims: ["degree_cs", "gpa_gte_7"] });
  });

  it("does not leak undisclosed claims or their salts", () => {
    const sent = JSON.stringify(proof);
    for (const c of credential.claims.filter((c) => !["degree_cs", "gpa_gte_7"].includes(c.key))) {
      expect(sent).not.toContain(c.key);
      expect(sent).not.toContain(c.salt);
    }
  });

  it("refuses to prove a false claim", () => {
    expect(() => createDisclosureProof(credential, ["gpa_gte_8"], request)).toThrow("gpa_gte_8");
  });

  it("never reports a validly signed false claim as proven", async () => {
    const forged = createDisclosureProof(credential, ["degree_cs"], request);
    const tree = StandardMerkleTree.of(
      credential.claims.map((c) => [c.key, c.value, c.salt]),
      ["string", "bool", "bytes32"],
    );
    const gpa8 = credential.claims.find((c) => c.key === "gpa_gte_8")!;
    forged.disclosed.push({ ...gpa8, proof: tree.getProof([gpa8.key, gpa8.value, gpa8.salt]) as `0x${string}`[] });
    expect(await check(forged)).toEqual({ valid: true, claims: ["degree_cs"] });
  });

  it("checks a whole credential before it is saved", async () => {
    expect((await verifyCredential(credential, chain)).valid).toBe(true);
    const claims = credential.claims.map((c) => ({ ...c, value: true }));
    expect(await verifyCredential({ ...credential, claims }, chain)).toEqual({
      valid: false,
      reason: "bad_merkle_proof",
    });
  });

  it("rejects tampered claims", async () => {
    const [first, ...rest] = proof.disclosed;
    expect(await check({ ...proof, disclosed: [{ ...first, key: "gpa_gte_8" }, ...rest] })).toEqual({
      valid: false,
      reason: "bad_merkle_proof",
    });
  });

  it("rejects another signer, another nonce and malformed data", async () => {
    const other = privateKeyToAccount(generatePrivateKey()).address;
    expect(await check({ ...proof, credentialIssuer: other })).toEqual({ valid: false, reason: "bad_signature" });
    expect(await check({ ...proof, credentialSignature: "0x12" })).toEqual({ valid: false, reason: "bad_signature" });
    expect(await check({ ...proof, requestNonce: "0x02" })).toEqual({ valid: false, reason: "nonce_mismatch" });
    expect(await check({ ...proof, disclosed: [{ ...proof.disclosed[0], salt: "0x12" }] })).toEqual({
      valid: false,
      reason: "bad_merkle_proof",
    });
  });

  it("rejects unregistered issuers, companies and revoked credentials", async () => {
    expect(await check(proof, { ...chain, getIssuerStatus: async () => ({ registered: false }) })).toEqual({
      valid: false,
      reason: "bad_issuer",
    });
    expect(
      await check(proof, { ...chain, getIssuerStatus: async () => ({ registered: true, kind: "company", name: "Nova" }) }),
    ).toEqual({ valid: false, reason: "bad_issuer" });
    expect(await check(proof, { ...chain, isRevoked: async () => true })).toEqual({ valid: false, reason: "revoked" });
  });
});
