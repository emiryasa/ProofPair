import { get, set, del } from "idb-keyval";

import {
  STUDENT_STORAGE_KEYS,
  type StudentWalletKey,
  type StoredCredential,
  type PrivacyReceipt,
} from "./models";

// Check whether the student has completed wallet setup.
export async function hasStudentWallet(): Promise<boolean> {
  const wallet = await get<StudentWalletKey>(
    STUDENT_STORAGE_KEYS.walletKey
  );

  return Boolean(wallet);
}

// Save the locally generated wallet key.
export async function saveStudentWallet(
  wallet: StudentWalletKey
): Promise<void> {
  await set(STUDENT_STORAGE_KEYS.walletKey, wallet);
}

// Retrieve the local wallet key.
export async function getStudentWallet(): Promise<StudentWalletKey | undefined> {
  return get<StudentWalletKey>(STUDENT_STORAGE_KEYS.walletKey);
}

// Retrieve all locally stored credentials.
export async function getStudentCredentials(): Promise<StoredCredential[]> {
  return (
    (await get<StoredCredential[]>(
      STUDENT_STORAGE_KEYS.credentials
    )) ?? []
  );
}

// Save or update a credential.
export async function saveStudentCredential(
  credential: StoredCredential
): Promise<void> {
  const credentials = await getStudentCredentials();

  const updated = [
    ...credentials.filter((item) => item.id !== credential.id),
    credential,
  ];

  await set(STUDENT_STORAGE_KEYS.credentials, updated);
}

// Remove a credential from the local wallet.
export async function removeStudentCredential(
  credentialId: string
): Promise<void> {
  const credentials = await getStudentCredentials();

  await set(
    STUDENT_STORAGE_KEYS.credentials,
    credentials.filter((item) => item.id !== credentialId)
  );
}

// Retrieve privacy history.
export async function getStudentHistory(): Promise<PrivacyReceipt[]> {
  return (
    (await get<PrivacyReceipt[]>(
      STUDENT_STORAGE_KEYS.history
    )) ?? []
  );
}

// Save a privacy receipt after successful proof submission.
export async function saveStudentReceipt(
  receipt: PrivacyReceipt
): Promise<void> {
  const history = await getStudentHistory();

  await set(STUDENT_STORAGE_KEYS.history, [
    receipt,
    ...history.filter((item) => item.id !== receipt.id),
  ]);
}

// Clear local privacy history.
export async function clearStudentHistory(): Promise<void> {
  await del(STUDENT_STORAGE_KEYS.history);
}

// Export privacy history as a JSON file.
export async function exportStudentHistory(): Promise<string> {
  const history = await getStudentHistory();

  return JSON.stringify(history, null, 2);
}
