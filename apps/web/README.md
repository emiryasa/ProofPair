# web

Next.js 15 (App Router) + TypeScript + Tailwind CSS. Owner: Omm.

| Route | Screen |
|---|---|
| `/` | Landing and role picker |
| `/university` | Issue and revoke credentials |
| `/company` | Job Policy Lock, recruiter authorization, requests, received proofs |
| `/student` | Recruiter Check, Privacy Firewall, consent, Privacy History (mobile first) |
| `/api/relay` | Relay for signed requests and proofs |

Build screens with `src/mocks/data.ts` first. During integration, swap mocks for `@proofpair/core`.

```bash
pnpm install          # from the repo root
cp .env.example .env.local
pnpm dev              # http://localhost:3000
```

UI kit: run `pnpm dlx shadcn@latest init` in this folder, then add components as needed.
