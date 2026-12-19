import Redis from "ioredis";

export type RateLimitResult = { ok: true } | { ok: false; retryAfter: number };

const globalForRedis = globalThis as typeof globalThis & {
  rateLimitRedis?: Redis;
};

function getRedis(): Redis {
  if (!globalForRedis.rateLimitRedis) {
    const url = process.env.REDIS_URL;
    if (!url) {
      throw new Error("REDIS_URL is not set");
    }

    // ioredis `rediss://` URL se TLS khud samajh leta hai.
    globalForRedis.rateLimitRedis = new Redis(url, {
      connectTimeout: 3_000,
      maxRetriesPerRequest: 1,
      enableOfflineQueue: false,
    });

    globalForRedis.rateLimitRedis.on("error", (error) => {
      console.error("Rate limiter Redis error:", error.message);
    });
  }

  return globalForRedis.rateLimitRedis;
}

// Fixed window: har window ke liye alag Redis key, purani keys apne aap expire.
export async function rateLimit(
  id: string,
  limit: number,
  windowSec = 60,
): Promise<RateLimitResult> {
  try {
    const client = getRedis();
    const nowSec = Math.floor(Date.now() / 1000);
    const key = `rl:${id}:${Math.floor(nowSec / windowSec)}`;

    const results = await client
      .multi()
      .incr(key)
      .expire(key, windowSec * 2)
      .exec();

    const count = Number(results?.[0]?.[1] ?? 0);
    if (count > limit) {
      return { ok: false, retryAfter: windowSec - (nowSec % windowSec) };
    }
    return { ok: true };
  } catch (error) {
    // Redis down ho to API band nahi karni; limiter fail-open hai.
    console.error("Rate limiter unavailable:", error);
    return { ok: true };
  }
}