"use client";

import { QRCodeSVG } from "qrcode.react";
import { useState } from "react";

export function QrShare({ path, title }: { path: string; title: string }) {
  const [copied, setCopied] = useState(false);
  const link = `${window.location.origin}${path}`;
  return (
    <div className="my-4! flex flex-col items-center gap-3">
      <QRCodeSVG value={link} size={208} marginSize={2} title={title} />
      <code className="text-[11px] break-all text-neutral-400">{link}</code>
      <button
        type="button"
        className="cursor-pointer rounded-md border border-emerald-700 px-3! py-2! text-xs text-emerald-300"
        onClick={async () => {
          await navigator.clipboard.writeText(link);
          setCopied(true);
        }}
      >
        {copied ? "Copied" : "Copy link"}
      </button>
    </div>
  );
}
