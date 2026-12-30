import { Redis } from "@upstash/redis";
import { Ratelimit } from "@upstash/ratelimit";

type Bucket = "rpc" | "api";

const LIMITS: Record<Bucket, { max: number; windowSec: number }> = {
  rpc: { max: 600, windowSec: 60 },
  api: { max: 60, windowSec: 60 },
};

let redisClient: Redis | null | undefined;
let limiters: Record<Bucket, Ratelimit> | null = null;

export function getRedis(): Redis | null {
  if (redisClient !== undefined) return redisClient;
  const url = process.env.UPSTASH_REDIS_REST_URL?.trim();
  const token = process.env.UPSTASH_REDIS_REST_TOKEN?.trim();
  if (!url || !token) {
    redisClient = null;
    return null;
  }
  redisClient = new Redis({ url, token });
  limiters = {
    rpc: new Ratelimit({
      redis: redisClient,
      limiter: Ratelimit.slidingWindow(LIMITS.rpc.max, "60 s"),
      prefix: "offbook:rl:rpc",
    }),
    api: new Ratelimit({
      redis: redisClient,
      limiter: Ratelimit.slidingWindow(LIMITS.api.max, "60 s"),
      prefix: "offbook:rl:api",
    }),
  };
  return redisClient;
}

// Local in-memory fallback when Upstash Redis env vars are not yet configured.
const MAX_MEM_ENTRIES = 1000;
const memWindows = new Map<string, number[]>();
const memCache = new Map<string, { value: unknown; expiresAt: number }>();
const memLocks = new Map<string, number>();

function pruneMap<V>(map: Map<string, V>, isExpired: (v: V) => boolean) {
  if (map.size < MAX_MEM_ENTRIES) return;
  for (const [k, v] of map) {
    if (isExpired(v)) map.delete(k);
  }
  while (map.size >= MAX_MEM_ENTRIES) {
    const oldest = map.keys().next().value;
    if (oldest === undefined) break;
    map.delete(oldest);
  }
}

export type RateLimitResult = {
  allowed: boolean;
  limit: number;
  remaining: number;
  reset: number;
  headers: Record<string, string>;
};

export function clientIdentifier(req: Request): string {
  const fwd = req.headers.get("x-forwarded-for");
  if (fwd) return fwd.split(",")[0]!.trim();
  return req.headers.get("x-real-ip")?.trim() || "anonymous";
}

export async function checkRateLimit(bucket: Bucket, identifier: string): Promise<RateLimitResult> {
  const redis = getRedis();
  if (redis && limiters) {
    try {
      const res = await limiters[bucket].limit(identifier);
      const resetSec = Math.ceil(res.reset / 1000);
      return {
        allowed: res.success,
        limit: res.limit,
        remaining: res.remaining,
        reset: resetSec,
        headers: {
          "X-RateLimit-Limit": String(res.limit),
          "X-RateLimit-Remaining": String(res.remaining),
          "X-RateLimit-Reset": String(resetSec),
        },
      };
    } catch {
      // Fall through to in-memory limiter if Upstash is momentarily unreachable
    }
  }

  const cfg = LIMITS[bucket];
  const now = Date.now();
  const windowMs = cfg.windowSec * 1000;
  const key = `${bucket}:${identifier}`;
  const hits = (memWindows.get(key) ?? []).filter((t) => now - t < windowMs);
  const allowed = hits.length < cfg.max;
  if (allowed) hits.push(now);
  pruneMap(memWindows, (arr) => arr.length === 0 || now - arr[arr.length - 1]! >= windowMs);
  memWindows.set(key, hits);
  const remaining = Math.max(0, cfg.max - hits.length);
  const reset = Math.ceil((now + windowMs) / 1000);
  return {
    allowed,
    limit: cfg.max,
    remaining,
    reset,
    headers: {
      "X-RateLimit-Limit": String(cfg.max),
      "X-RateLimit-Remaining": String(remaining),
      "X-RateLimit-Reset": String(reset),
    },
  };
}

export async function cacheGet<T>(key: string): Promise<T | null> {
  const redis = getRedis();
  if (redis) {
    try {
      const v = await redis.get<T>(key);
      return v ?? null;
    } catch {
      // Fallback below
    }
  }
  const hit = memCache.get(key);
  if (!hit) return null;
  if (Date.now() > hit.expiresAt) {
    memCache.delete(key);
    return null;
  }
  return hit.value as T;
}

export async function cacheSet(key: string, value: unknown, ttlSeconds: number): Promise<void> {
  const redis = getRedis();
  if (redis) {
    try {
      await redis.set(key, value, { ex: ttlSeconds });
      return;
    } catch {
      // Fallback below
    }
  }
  const now = Date.now();
  pruneMap(memCache, (e) => now > e.expiresAt);
  memCache.set(key, { value, expiresAt: now + ttlSeconds * 1000 });
}

/** Distributed mutex lock via Redis SET NX EX (with in-memory fallback). */
export async function acquireLock(key: string, ttlSeconds: number): Promise<boolean> {
  const redis = getRedis();
  if (redis) {
    try {
      const res = await redis.set(key, "1", { nx: true, ex: ttlSeconds });
      return res === "OK";
    } catch {
      // Fallback below
    }
  }
  const now = Date.now();
  const exp = memLocks.get(key);
  if (exp && exp > now) return false;
  pruneMap(memLocks, (expAt) => expAt <= now);
  memLocks.set(key, now + ttlSeconds * 1000);
  return true;
}

export type RedisHealth = {
  connected: boolean;
  mode: "upstash" | "in-memory-fallback";
  latencyMs?: number;
  note?: string;
};

export async function redisHealth(): Promise<RedisHealth> {
  const redis = getRedis();
  if (!redis) {
    return {
      connected: false,
      mode: "in-memory-fallback",
      note: "Set UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN to enable distributed Upstash Redis",
    };
  }
  const started = Date.now();
  try {
    await redis.ping();
    return { connected: true, mode: "upstash", latencyMs: Date.now() - started };
  } catch (e) {
    return {
      connected: false,
      mode: "in-memory-fallback",
      latencyMs: Date.now() - started,
      note: e instanceof Error ? e.message : String(e),
    };
  }
}
