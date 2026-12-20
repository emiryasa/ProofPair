import { afterEach, describe, expect, it, vi } from "vitest";
import { GET, POST } from "./route";

const post = async (body: unknown) => {
  const response = await POST(new Request("http://x/api/relay", { method: "POST", body: JSON.stringify(body) }));
  return { status: response.status, body: await response.json() };
};
const get = async (kind: string, id: string) => {
  const response = await GET(new Request(`http://x/api/relay?kind=${kind}&id=${id}`));
  return { status: response.status, body: await response.json() };
};
const inSeconds = (s: number) => Math.floor(Date.now() / 1000) + s;

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

describe("relay", () => {
  it("hands a credential out once", async () => {
    const { body } = await post({ kind: "credential", payload: { a: 1 } });
    expect(await get("credential", body.id)).toEqual({ status: 200, body: { payload: { a: 1 } } });
    expect((await get("credential", body.id)).status).toBe(404);
  });

  it("drops a credential after 10 minutes", async () => {
    vi.useFakeTimers();
    const { body } = await post({ kind: "credential", payload: {} });
    vi.advanceTimersByTime(10 * 60 * 1000);
    expect((await get("credential", body.id)).status).toBe(404);
  });

  it("keeps a request readable and accepts one answer", async () => {
    const { body } = await post({ kind: "request", payload: { expiresAt: inSeconds(60) } });
    expect((await get("request", body.id)).status).toBe(200);
    expect((await get("request", body.id)).status).toBe(200);
    expect((await get("answer", body.id)).status).toBe(404);
    expect((await post({ kind: "answer", id: body.id, payload: { n: 1 } })).status).toBe(200);
    expect((await post({ kind: "answer", id: body.id, payload: { n: 2 } })).status).toBe(409);
    expect((await get("answer", body.id)).body).toEqual({ payload: { n: 1 } });
  });

  it("refuses answers once the request expired", async () => {
    vi.useFakeTimers();
    const { body } = await post({ kind: "request", payload: { expiresAt: inSeconds(60) } });
    vi.advanceTimersByTime(61_000);
    expect((await post({ kind: "answer", id: body.id, payload: {} })).status).toBe(404);
  });

  it("rejects bad input", async () => {
    expect((await post({ kind: "other", payload: {} })).status).toBe(400);
    expect((await post({ kind: "request", payload: { expiresAt: 1 } })).status).toBe(400);
    expect((await post({ kind: "credential", payload: { a: "x".repeat(20_000) } })).status).toBe(413);
    expect((await get("credential", "../x")).status).toBe(400);
  });

  it("does not fall back to memory in production", async () => {
    vi.stubEnv("NODE_ENV", "production");
    expect((await post({ kind: "credential", payload: {} })).status).toBe(503);
  });

  it("uses atomic Redis commands", async () => {
    vi.stubEnv("UPSTASH_REDIS_REST_URL", "http://redis");
    vi.stubEnv("UPSTASH_REDIS_REST_TOKEN", "t");
    const fetchMock = vi.fn<typeof fetch>(async () => Response.json({ result: "OK" }));
    vi.stubGlobal("fetch", fetchMock);
    const { body } = await post({ kind: "credential", payload: {} });
    fetchMock.mockResolvedValueOnce(Response.json({ result: "{}" }));
    await get("credential", body.id);
    const commands = fetchMock.mock.calls.map(([, init]) => JSON.parse(init!.body as string));
    expect(commands).toEqual([
      ["SET", `credential:${body.id}`, "{}", "EX", 600, "NX"],
      ["GETDEL", `credential:${body.id}`],
    ]);
    vi.unstubAllGlobals();
  });
});
