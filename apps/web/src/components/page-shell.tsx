import Link from "next/link";
import type { ReactNode } from "react";

export function PageShell({ title, owner, children }: { title: string; owner: string; children?: ReactNode }) {
  return (
    <main className="mx-auto max-w-3xl px-6 py-12">
      <Link href="/" className="text-sm text-emerald-400 hover:underline">
        ← ProofPair
      </Link>
      <h1 className="mt-4 text-3xl font-semibold">{title}</h1>
      <p className="mt-2 text-sm text-neutral-400">Owner: {owner}. Work in progress.</p>
      <div className="mt-8">{children}</div>
    </main>
  );
}
