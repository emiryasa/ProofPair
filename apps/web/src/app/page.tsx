import Link from "next/link";

const roles = [
  { href: "/university", title: "University", text: "Issue and revoke student credentials." },
  { href: "/company", title: "Company / Recruiter", text: "Lock job policies and request proofs." },
  { href: "/student", title: "Student", text: "Check recruiters and share only what matters." },
];

export default function Home() {
  return (
    <main className="mx-auto max-w-4xl px-6 py-20">
      <h1 className="text-5xl font-bold">ProofPair</h1>
      <p className="mt-4 text-xl text-neutral-300">Prove eligibility. Protect identity.</p>
      <div className="mt-12 grid gap-4 sm:grid-cols-3">
        {roles.map((r) => (
          <Link key={r.href} href={r.href} className="rounded-xl border border-neutral-800 p-5 hover:border-emerald-500">
            <h2 className="font-semibold">{r.title}</h2>
            <p className="mt-2 text-sm text-neutral-400">{r.text}</p>
          </Link>
        ))}
      </div>
    </main>
  );
}
