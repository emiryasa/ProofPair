// Relay for credentials on their way to the student, signed requests and disclosure proofs.
// Never raw documents. Ids are random, so knowing the link is what grants access.
//   POST { kind: "credential" | "request", payload } -> { id }
//   POST { kind: "answer", id, payload }             -> one answer per request, 409 after that
//   GET ?kind=...&id=...                             -> { payload }, a credential can be read once
import { z } from "zod";
import { getStore } from "./store";

const CREDENTIAL_TTL = 10 * 60;
const MAX_REQUEST_TTL = 24 * 60 * 60;
const MAX_BODY_LENGTH = 20_000;

const payload = z.record(z.string(), z.unknown());
const id = z.string().regex(/^[0-9a-f]{32}$/);
const postBody = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("credential"), payload }),
  z.object({ kind: z.literal("request"), payload: z.looseObject({ expiresAt: z.number().int() }) }),
  z.object({ kind: z.literal("answer"), id, payload }),
]);
const getQuery = z.object({ kind: z.enum(["credential", "request", "answer"]), id });

const fail = (status: number, error: string) => Response.json({ error }, { status });

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

export async function POST(request: Request) {
  const store = getStore();
  if (!store) return fail(503, "The relay is not configured.");

  const text = await request.text();
  if (text.length > MAX_BODY_LENGTH) return fail(413, "Payload too large.");
  const body = postBody.safeParse(parseJson(text));
  if (!body.success) return fail(400, "Invalid relay message.");
  const message = body.data;
  const value = JSON.stringify(message.payload);

  if (message.kind === "answer") {
    if ((await store.get(`request:${message.id}`)) === null) return fail(404, "This request expired.");
    const created = await store.create(`answer:${message.id}`, value, MAX_REQUEST_TTL);
    return created ? Response.json({ id: message.id }) : fail(409, "This request was already answered.");
  }

  const ttl =
    message.kind === "credential"
      ? CREDENTIAL_TTL
      : Math.min(message.payload.expiresAt - Math.floor(Date.now() / 1000), MAX_REQUEST_TTL);
  if (ttl <= 0) return fail(400, "This request expired.");

  const newId = crypto.randomUUID().replaceAll("-", "");
  await store.create(`${message.kind}:${newId}`, value, ttl);
  return Response.json({ id: newId });
}

export async function GET(request: Request) {
  const store = getStore();
  if (!store) return fail(503, "The relay is not configured.");

  const query = getQuery.safeParse(Object.fromEntries(new URL(request.url).searchParams));
  if (!query.success) return fail(400, "Invalid relay link.");
  const key = `${query.data.kind}:${query.data.id}`;

  const value = query.data.kind === "credential" ? await store.take(key) : await store.get(key);
  if (value === null) return fail(404, "This link expired or was already used.");
  return Response.json({ payload: JSON.parse(value) }, { headers: { "Cache-Control": "no-store" } });
}
