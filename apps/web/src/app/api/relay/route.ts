// Relay for signed requests and disclosure proofs (Upstash Redis).
// Only signed requests and proofs pass through here, never raw documents.
// TODO (Batuhan): POST stores a message by id with a short TTL, GET reads it once.
export async function GET() {
  return Response.json({ error: "not implemented" }, { status: 501 });
}

export async function POST() {
  return Response.json({ error: "not implemented" }, { status: 501 });
}
