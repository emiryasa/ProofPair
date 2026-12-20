import type { Credential } from "@proofpair/core";
import { useQuery } from "@tanstack/react-query";
import { useCallback, useEffect, useState } from "react";
import type { Address, Hex } from "viem";
import { chain } from "./api";
import { errorMessage } from "./format";

export function useIssuer(address: Address | undefined) {
  return useQuery({
    queryKey: ["issuer", address],
    queryFn: () => chain().getIssuerStatus(address!),
    enabled: !!address,
  });
}

/** The status ids that are revoked onchain. */
export function useRevoked(credentials: Pick<Credential, "statusId" | "issuer">[]) {
  return useQuery({
    queryKey: ["revoked", credentials.map((c) => c.statusId)],
    queryFn: async () => {
      const revoked = await Promise.all(credentials.map((c) => chain().isRevoked(c.statusId, c.issuer)));
      return new Set<Hex>(credentials.filter((_, i) => revoked[i]).map((c) => c.statusId));
    },
  });
}

/** Runs one async action at a time. `busy` is the text to show on the button meanwhile. */
export function useAction() {
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const run = async (label: string, action: (setLabel: (label: string) => void) => Promise<void>) => {
    setBusy(label);
    setError("");
    try {
      await action(setBusy);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy("");
    }
  };
  return { busy, error, setError, run };
}

/** A list in localStorage. Keep `key` specific to the wallet when the data belongs to one. */
export function useStoredList<T>(key: string) {
  const [items, setItems] = useState<T[]>([]);
  useEffect(() => setItems(readList<T>(key)), [key]);
  const update = useCallback(
    (change: (items: T[]) => T[]) => {
      const next = change(readList<T>(key));
      localStorage.setItem(key, JSON.stringify(next));
      setItems(next);
    },
    [key],
  );
  return [items, update] as const;
}

function readList<T>(key: string): T[] {
  try {
    const saved = JSON.parse(localStorage.getItem(key) ?? "[]");
    return Array.isArray(saved) ? saved : [];
  } catch {
    return [];
  }
}
