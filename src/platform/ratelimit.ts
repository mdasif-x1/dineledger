import { RateLimiterMongo, RateLimiterRes } from "rate-limiter-flexible";
import { connectDb } from "./db";
import { AppError } from "./errors";

export interface RateLimitRule {
  name: string;
  points: number;
  durationSeconds: number;
}

export interface RateLimitResult {
  allowed: boolean;
  retryAfterSeconds: number;
  remainingPoints: number;
}

const limiterCache = new Map<string, RateLimiterMongo>();

/**
 * Extracts a single client IP string cleanly from proxy headers.
 * Behind a single reverse proxy (Render), the rightmost entry in X-Forwarded-For
 * is the one appended by the proxy and cannot be spoofed by the client header prefix.
 * NOTE: Re-verify proxy hop count on Render staging during T9 launch prep (TRD §6).
 */
export function getClientIp(request: Request): string {
  const xff = request.headers.get("x-forwarded-for");
  if (xff) {
    const hops = xff
      .split(",")
      .map((s) => s.trim())
      .filter((s) => s.length > 0);
    const rightmost = hops.at(-1);
    if (rightmost && rightmost.length <= 64) {
      return rightmost;
    }
  }
  const realIp = request.headers.get("x-real-ip")?.trim();
  if (realIp && realIp.length <= 64) return realIp;
  return "127.0.0.1";
}

async function getLimiter(rule: RateLimitRule): Promise<RateLimiterMongo> {
  const cacheKey = `${rule.name}:${rule.points}:${rule.durationSeconds}`;
  const existing = limiterCache.get(cacheKey);
  if (existing) return existing;

  const mongooseInstance = await connectDb();
  const db = mongooseInstance.connection.db;
  if (!db) {
    throw new Error("MongoDB handle unavailable while initializing rate limiter");
  }

  const limiter = new RateLimiterMongo({
    storeClient: mongooseInstance.connection.getClient(),
    dbName: db.databaseName,
    tableName: "rateLimits",
    keyPrefix: rule.name,
    points: rule.points,
    duration: rule.durationSeconds,
  });
  limiterCache.set(cacheKey, limiter);
  return limiter;
}

export function resetRateLimiterCacheForTests(): void {
  limiterCache.clear();
}

export async function checkRateLimit(rule: RateLimitRule, scopedKey: string): Promise<RateLimitResult> {
  const limiter = await getLimiter(rule);
  try {
    const res = await limiter.consume(scopedKey, 1);
    return {
      allowed: true,
      retryAfterSeconds: 0,
      remainingPoints: res.remainingPoints,
    };
  } catch (err) {
    if (err instanceof RateLimiterRes) {
      const retryAfterSeconds = Math.max(1, Math.ceil(err.msBeforeNext / 1000));
      return {
        allowed: false,
        retryAfterSeconds,
        remainingPoints: 0,
      };
    }
    throw err;
  }
}

export async function enforceRateLimit(rule: RateLimitRule, scopedKey: string): Promise<void> {
  const result = await checkRateLimit(rule, scopedKey);
  if (!result.allowed) {
    throw new AppError(
      "RATE_LIMITED",
      "Too many requests. Please try again shortly.",
      { retryAfterSeconds: result.retryAfterSeconds },
    );
  }
}
