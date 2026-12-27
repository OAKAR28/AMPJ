export interface RateLimitConfig {
  windowMs: number;
  maxRequests: number;
  maxTrackedKeys?: number;
}

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
}

interface BucketEntry {
  timestamps: number[];
}

export class SlidingWindowRateLimiter {
  private readonly buckets = new Map<string, BucketEntry>();
  private readonly windowMs: number;
  private readonly maxRequests: number;
  private readonly maxTrackedKeys: number;

  constructor(config: RateLimitConfig) {
    this.windowMs = config.windowMs;
    this.maxRequests = config.maxRequests;
    this.maxTrackedKeys = config.maxTrackedKeys ?? 2_000;
  }

  private pruneExpired(cutoff: number): void {
    for (const [key, entry] of this.buckets) {
      const remaining = entry.timestamps.filter((ts) => ts > cutoff);
      if (remaining.length === 0) {
        this.buckets.delete(key);
      } else if (remaining.length !== entry.timestamps.length) {
        this.buckets.set(key, { timestamps: remaining });
      }
    }
  }

  public check(key: string, nowMs = Date.now()): RateLimitResult {
    const cutoff = nowMs - this.windowMs;
    const existing = this.buckets.get(key);
    const active = existing
      ? existing.timestamps.filter((ts) => ts > cutoff)
      : [];

    if (active.length >= this.maxRequests) {
      const oldest = active[0] ?? nowMs;
      const retryAfterMs = Math.max(1_000, oldest + this.windowMs - nowMs);
      this.buckets.set(key, { timestamps: active });
      return {
        allowed: false,
        remaining: 0,
        retryAfterSeconds: Math.ceil(retryAfterMs / 1_000),
      };
    }

    if (!existing && this.buckets.size >= this.maxTrackedKeys) {
      this.pruneExpired(cutoff);
      if (this.buckets.size >= this.maxTrackedKeys) {
        const firstKey = this.buckets.keys().next().value;
        if (firstKey !== undefined) {
          this.buckets.delete(firstKey);
        }
      }
    }

    active.push(nowMs);
    this.buckets.set(key, { timestamps: active });

    return {
      allowed: true,
      remaining: Math.max(0, this.maxRequests - active.length),
      retryAfterSeconds: 0,
    };
  }

  public reset(): void {
    this.buckets.clear();
  }
}

/**
 * Extracts client IP preferring platform-verified proxy headers (Vercel /
 * Cloudflare) before falling back to the rightmost proxy-appended forwarded IP.
 */
export function extractClientKey(headers: Headers): string {
  const vercelIp = headers.get("x-vercel-forwarded-for")?.split(",")[0]?.trim();
  if (vercelIp) {
    return vercelIp;
  }
  const cfIp = headers.get("cf-connecting-ip")?.trim();
  if (cfIp) {
    return cfIp;
  }
  const realIp = headers.get("x-real-ip")?.trim();
  if (realIp) {
    return realIp;
  }
  const forwarded = headers.get("x-forwarded-for");
  if (forwarded) {
    const parts = forwarded
      .split(",")
      .map((item) => item.trim())
      .filter((item) => item.length > 0);
    const proxyIp = parts[parts.length - 1];
    if (proxyIp) {
      return proxyIp;
    }
  }
  return "local";
}

export const writeEndpointLimiter = new SlidingWindowRateLimiter({
  windowMs: 60_000,
  maxRequests: 12,
});

export const geocodeEndpointLimiter = new SlidingWindowRateLimiter({
  windowMs: 60_000,
  maxRequests: 45,
});

export const refreshEndpointLimiter = new SlidingWindowRateLimiter({
  windowMs: 15 * 60_000,
  maxRequests: 2,
});

export const liveMediaEndpointLimiter = new SlidingWindowRateLimiter({
  windowMs: 60_000,
  maxRequests: 30,
});

export const photoProxyEndpointLimiter = new SlidingWindowRateLimiter({
  windowMs: 60_000,
  maxRequests: 120,
});

export const adminAuthLimiter = new SlidingWindowRateLimiter({
  windowMs: 15 * 60_000,
  maxRequests: 5,
});

export const adminApiLimiter = new SlidingWindowRateLimiter({
  windowMs: 60_000,
  maxRequests: 60,
});

export const adminSyncLimiter = new SlidingWindowRateLimiter({
  windowMs: 15 * 60_000,
  maxRequests: 10,
});
