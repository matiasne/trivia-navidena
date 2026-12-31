import { Redis } from "@upstash/redis";

/**
 * Interfaz clave/valor mínima que usa el juego. Usa Upstash Redis en
 * producción y un mapa en memoria para desarrollo local.
 */
export interface Store {
  get(key: string): Promise<string | null>;
  set(key: string, value: string, opts?: { nx?: boolean; ex?: number }): Promise<boolean>;
  del(...keys: string[]): Promise<void>;
  hget(key: string, field: string): Promise<string | null>;
  hgetall(key: string): Promise<Record<string, string>>;
  hset(key: string, values: Record<string, string>): Promise<void>;
  hsetnx(key: string, field: string, value: string): Promise<boolean>;
  hdel(key: string, field: string): Promise<void>;
  hlen(key: string): Promise<number>;
  expire(key: string, seconds: number): Promise<void>;
}

function redisStore(url: string, token: string): Store {
  const redis = new Redis({
    url,
    token,
    automaticDeserialization: false,
    enableAutoPipelining: true,
  });
  return {
    get: (key) => redis.get<string>(key),
    async set(key, value, opts) {
      const res = opts?.nx
        ? opts.ex
          ? await redis.set(key, value, { nx: true, ex: opts.ex })
          : await redis.set(key, value, { nx: true })
        : opts?.ex
          ? await redis.set(key, value, { ex: opts.ex })
          : await redis.set(key, value);
      return res === "OK";
    },
    async del(...keys) {
      if (keys.length) await redis.del(...keys);
    },
    hget: (key, field) => redis.hget<string>(key, field),
    async hgetall(key) {
      return (await redis.hgetall<Record<string, string>>(key)) ?? {};
    },
    async hset(key, values) {
      if (Object.keys(values).length) await redis.hset(key, values);
    },
    async hsetnx(key, field, value) {
      return (await redis.hsetnx(key, field, value)) === 1;
    },
    async hdel(key, field) {
      await redis.hdel(key, field);
    },
    hlen: (key) => redis.hlen(key),
    async expire(key, seconds) {
      await redis.expire(key, seconds);
    },
  };
}

function memoryStore(): Store {
  const g = globalThis as unknown as {
    __triviaMem?: { kv: Map<string, string>; hashes: Map<string, Map<string, string>> };
  };
  g.__triviaMem ??= { kv: new Map(), hashes: new Map() };
  const { kv, hashes } = g.__triviaMem;
  const hash = (key: string) => {
    let h = hashes.get(key);
    if (!h) hashes.set(key, (h = new Map()));
    return h;
  };
  return {
    async get(key) {
      return kv.get(key) ?? null;
    },
    async set(key, value, opts) {
      if (opts?.nx && kv.has(key)) return false;
      kv.set(key, value);
      return true;
    },
    async del(...keys) {
      for (const k of keys) {
        kv.delete(k);
        hashes.delete(k);
      }
    },
    async hget(key, field) {
      return hashes.get(key)?.get(field) ?? null;
    },
    async hgetall(key) {
      return Object.fromEntries(hashes.get(key) ?? []);
    },
    async hset(key, values) {
      const h = hash(key);
      for (const [f, v] of Object.entries(values)) h.set(f, v);
    },
    async hsetnx(key, field, value) {
      const h = hash(key);
      if (h.has(field)) return false;
      h.set(field, value);
      return true;
    },
    async hdel(key, field) {
      hashes.get(key)?.delete(field);
    },
    async hlen(key) {
      return hashes.get(key)?.size ?? 0;
    },
    async expire() {},
  };
}

let store: Store | undefined;

export function getStore(): Store {
  if (store) return store;
  // La integración de Upstash del Marketplace de Vercel define KV_REST_API_*;
  // una configuración directa de Upstash usa UPSTASH_REDIS_REST_*.
  const url = process.env.KV_REST_API_URL ?? process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.KV_REST_API_TOKEN ?? process.env.UPSTASH_REDIS_REST_TOKEN;
  if (url && token) {
    store = redisStore(url, token);
  } else if (process.env.VERCEL) {
    throw new Error(
      "Redis no está configurado. Agregá una base Upstash Redis a este proyecto de Vercel (pestaña Storage).",
    );
  } else {
    console.warn("[trivia] Sin Redis configurado, usando memoria (solo para desarrollo local).");
    store = memoryStore();
  }
  return store;
}
