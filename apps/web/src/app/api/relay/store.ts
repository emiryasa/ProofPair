// Key-value store with expiry: Upstash Redis, or process memory during local development.
export interface RelayStore {
  /** False if the key already exists. */
  create(key: string, value: string, ttlSeconds: number): Promise<boolean>;
  get(key: string): Promise<string | null>;
  /** Reads and deletes in one step, so two readers can never both get the value. */
  take(key: string): Promise<string | null>;
}

export function memoryStore(): RelayStore {
  const items = new Map<string, { value: string; expiresAt: number }>();
  const read = (key: string) => {
    const item = items.get(key);
    return item && item.expiresAt > Date.now() ? item.value : null;
  };
  return {
    async create(key, value, ttlSeconds) {
      if (read(key) !== null) return false;
      items.set(key, { value, expiresAt: Date.now() + ttlSeconds * 1000 });
      return true;
    },
    async get(key) {
      return read(key);
    },
    async take(key) {
      const value = read(key);
      items.delete(key);
      return value;
    },
  };
}

export function upstashStore(url: string, token: string): RelayStore {
  const run = async (...command: (string | number)[]): Promise<string | null> => {
    const response = await fetch(url, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` },
      body: JSON.stringify(command),
      cache: "no-store",
    });
    if (!response.ok) throw new Error(`Upstash answered ${response.status}`);
    return (await response.json()).result;
  };
  return {
    create: async (key, value, ttlSeconds) => (await run("SET", key, value, "EX", ttlSeconds, "NX")) === "OK",
    get: (key) => run("GET", key),
    take: (key) => run("GETDEL", key),
  };
}

// Next can load this module more than once in development, so the memory store lives on globalThis.
const shared = globalThis as { proofpairRelay?: RelayStore };

/** Null if the relay is not configured. Memory is not shared between serverless instances, so never in production. */
export function getStore(): RelayStore | null {
  const { UPSTASH_REDIS_REST_URL: url, UPSTASH_REDIS_REST_TOKEN: token, NODE_ENV } = process.env;
  if (url && token) return upstashStore(url, token);
  if (NODE_ENV === "production") return null;
  return (shared.proofpairRelay ??= memoryStore());
}
