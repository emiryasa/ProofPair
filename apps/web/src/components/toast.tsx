"use client";

import { useEffect, useState } from "react";
import type { Hex } from "viem";

type Message = { text: string; hash?: Hex };

export function useToast() {
  const [message, setMessage] = useState<Message | null>(null);
  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(() => setMessage(null), 8000);
    return () => clearTimeout(timer);
  }, [message]);

  const toast = (
    <div
      role="status"
      className={
        message
          ? "fixed right-6 bottom-6 z-300 rounded-lg border border-emerald-800 bg-emerald-950 px-5! py-3! text-xs text-emerald-200"
          : ""
      }
    >
      {message?.text}{" "}
      {message?.hash && (
        <a
          className="underline!"
          href={`https://sepolia.basescan.org/tx/${message.hash}`}
          target="_blank"
          rel="noreferrer"
        >
          View on Basescan
        </a>
      )}
    </div>
  );
  return { toast, notify: (text: string, hash?: Hex) => setMessage({ text, hash }) };
}
