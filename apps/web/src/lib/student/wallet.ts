import {
  getStudentWallet,
  saveStudentWallet,
} from "./storage";

import type { StudentWalletKey } from "./models";

/**
 * Generate an ECDSA P-256 signing key pair.
 * The private key is non-extractable.
 */
async function generateWalletKey(): Promise<StudentWalletKey> {
  if (!globalThis.crypto?.subtle) {
    throw new Error(
      "Secure browser cryptography is unavailable. Use HTTPS or localhost."
    );
  }

  const keyPair = await crypto.subtle.generateKey(
    {
      name: "ECDSA",
      namedCurve: "P-256",
    },
    false,
    ["sign", "verify"]
  );

  return {
    publicKey: keyPair.publicKey,
    privateKey: keyPair.privateKey,
    createdAt: Date.now(),
  };
}

/**
 * Create a wallet on first visit, or return the existing wallet.
 */
export async function initializeStudentWallet(): Promise<StudentWalletKey> {
  const existingWallet = await getStudentWallet();

  if (existingWallet) {
    return existingWallet;
  }

  const wallet = await generateWalletKey();

  await saveStudentWallet(wallet);

  return wallet;
}

/**
 * Check whether a local wallet exists.
 */
export async function isStudentWalletInitialized(): Promise<boolean> {
  const wallet = await getStudentWallet();

  return Boolean(wallet);
}

/**
 * Convert input bytes into an ArrayBuffer-backed Uint8Array.
 */
function toCryptoBuffer(data: Uint8Array): Uint8Array<ArrayBuffer> {
  const copy = new Uint8Array(new ArrayBuffer(data.byteLength));
  copy.set(data);
  return copy;
}

/**
 * Sign data using the local private key.
 */
export async function signStudentData(
  data: Uint8Array
): Promise<ArrayBuffer> {
  const wallet = await getStudentWallet();

  if (!wallet) {
    throw new Error("Student wallet has not been initialized.");
  }

  return crypto.subtle.sign(
    {
      name: "ECDSA",
      hash: "SHA-256",
    },
    wallet.privateKey,
    toCryptoBuffer(data)
  );
}

/**
 * Verify a signature using the local public key.
 */
export async function verifyStudentSignature(
  data: Uint8Array,
  signature: ArrayBuffer
): Promise<boolean> {
  const wallet = await getStudentWallet();

  if (!wallet) {
    throw new Error("Student wallet has not been initialized.");
  }

  return crypto.subtle.verify(
    {
      name: "ECDSA",
      hash: "SHA-256",
    },
    wallet.publicKey,
    signature,
    toCryptoBuffer(data)
  );
}
