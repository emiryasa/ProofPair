// The student's data. It stays in this browser (IndexedDB).
import type { Credential, DisclosureRecord } from "@proofpair/core";
import { get, set, update } from "idb-keyval";

const CREDENTIALS = "pp.student.credentials";
const HISTORY = "pp.student.history";

/** A declined request is kept with an empty claims list. */
export interface HistoryEntry extends DisclosureRecord {
  requestId: string;
  companyName: string;
  jobTitle: string;
}

export const getCredentials = async () => (await get<Credential[]>(CREDENTIALS)) ?? [];
export const getHistory = async () => (await get<HistoryEntry[]>(HISTORY)) ?? [];

export const saveCredential = (credential: Credential) =>
  update<Credential[]>(CREDENTIALS, (saved = []) => [
    credential,
    ...saved.filter((c) => c.statusId !== credential.statusId),
  ]);
export const addHistory = (entry: HistoryEntry) => update<HistoryEntry[]>(HISTORY, (saved = []) => [entry, ...saved]);
export const clearHistory = () => set(HISTORY, []);
