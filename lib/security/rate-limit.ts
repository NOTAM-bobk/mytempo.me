export type RateLimitResult = {
  allowed: boolean;
  limit: number;
  remaining: number;
  retryAfterSeconds: number;
};

/**
 * Small in-memory sliding-window limiter. In serverless environments each
 * instance keeps its own window, so this is a quota guard, not a hard global
 * limit. It still stops a single client from looping requests on one instance.
 */
export class SlidingWindowRateLimiter {
  private readonly buckets = new Map<string, number[]>();

  constructor(
    private readonly limit: number,
    private readonly windowMs: number,
    private readonly maxKeys = 5_000,
  ) {
    if (limit < 1 || windowMs < 1) {
      throw new Error("Rate limiter limit and window must be positive.");
    }
  }

  check(key: string, now = Date.now()): RateLimitResult {
    const cutoff = now - this.windowMs;
    const previous = this.buckets.get(key) ?? [];
    const hits = previous.filter((timestamp) => timestamp > cutoff);

    if (hits.length >= this.limit) {
      this.buckets.delete(key);
      this.buckets.set(key, hits);
      const retryMs = (hits[0] ?? now) + this.windowMs - now;
      return {
        allowed: false,
        limit: this.limit,
        remaining: 0,
        retryAfterSeconds: Math.max(1, Math.ceil(retryMs / 1_000)),
      };
    }

    hits.push(now);
    this.buckets.delete(key);
    this.buckets.set(key, hits);
    this.evictIfNeeded(now);

    return {
      allowed: true,
      limit: this.limit,
      remaining: Math.max(0, this.limit - hits.length),
      retryAfterSeconds: 0,
    };
  }

  get size(): number {
    return this.buckets.size;
  }

  private evictIfNeeded(now: number): void {
    if (this.buckets.size <= this.maxKeys) return;

    const cutoff = now - this.windowMs;
    for (const [key, hits] of this.buckets) {
      const newest = hits[hits.length - 1];
      if (newest === undefined || newest <= cutoff) {
        this.buckets.delete(key);
      }
    }

    while (this.buckets.size > this.maxKeys) {
      const oldest = this.buckets.keys().next().value;
      if (oldest === undefined) break;
      this.buckets.delete(oldest);
    }
  }
}

/** Each session can make 120 proxied requests per minute. */
export const proxyRateLimiter = new SlidingWindowRateLimiter(120, 60_000);

/** Calendar edits are tighter: 30 creates, updates, or deletes per session per minute. */
export const eventWriteRateLimiter = new SlidingWindowRateLimiter(30, 60_000);

/** AI chat requests are limited per session: 20 messages per minute. */
export const aiRateLimiter = new SlidingWindowRateLimiter(20, 60_000);

/** AI chat sustained guard: 60 messages per session per hour. */
export const aiChatHourlyLimiter = new SlidingWindowRateLimiter(
  60,
  60 * 60_000,
);

/** AI chat daily ceiling: 200 messages per session per day. */
export const aiChatDailyLimiter = new SlidingWindowRateLimiter(
  200,
  24 * 60 * 60_000,
);

/** Sending or adding chat messages is limited per session: 20 writes per minute. */
export const messageWriteLimiter = new SlidingWindowRateLimiter(20, 60_000);

/** Coach writes (requests, responses, planned activities, workouts) per account: 60 per minute. */
export const coachWriteLimiter = new SlidingWindowRateLimiter(60, 60_000);

/** Garmin MCP workout writes are limited per session: 20 per minute. */
export const workoutWriteRateLimiter = new SlidingWindowRateLimiter(
  20,
  60_000,
);

/** AI web searches are limited per session: 20 per minute. */
export const webSearchRateLimiter = new SlidingWindowRateLimiter(20, 60_000);

/** Weather lookups are limited per session: 30 per minute. */
export const weatherRateLimiter = new SlidingWindowRateLimiter(30, 60_000);

/** Google Tasks writes and Google Calendar syncs, per session: 30 per minute. */
export const googleWriteRateLimiter = new SlidingWindowRateLimiter(30, 60_000);

/** Strava automation scans are limited per session: 10 per minute. */
export const stravaAutomationRateLimiter = new SlidingWindowRateLimiter(
  10,
  60_000,
);

/** Activity file uploads, deletes, and downloads, per session: 30 per minute. */
export const activityFileLimiter = new SlidingWindowRateLimiter(30, 60_000);

/** Custom metric result lookups, per session: 60 per minute. */
export const activityMetricLimiter = new SlidingWindowRateLimiter(60, 60_000);

/** Custom metric runs (server formula compute), per session: 30 per minute. */
export const activityMetricRunLimiter = new SlidingWindowRateLimiter(30, 60_000);

/** Connection attempts are limited per client IP. */
export const connectRateLimiter = new SlidingWindowRateLimiter(
  10,
  10 * 60_000,
);

/** Demo starts use their own bucket so they never spend real key attempts. */
export const demoSessionLimiter = new SlidingWindowRateLimiter(
  60,
  10 * 60_000,
);

/** New email/password account attempts, per client IP. */
export const signupRateLimiter = new SlidingWindowRateLimiter(
  10,
  10 * 60_000,
);

/** Login attempts, per client IP. */
export const loginRateLimiter = new SlidingWindowRateLimiter(
  20,
  10 * 60_000,
);

/** Account profile edits, per account. */
export const accountProfileLimiter = new SlidingWindowRateLimiter(
  30,
  60_000,
);

/** Backend data sync writes, per account. */
export const accountSyncLimiter = new SlidingWindowRateLimiter(
  120,
  60_000,
);

/** Update checks, per session: 30 per minute. */
export const appUpdateCheckLimiter = new SlidingWindowRateLimiter(
  30,
  60_000,
);

/** Update requests (start a deploy), per session: 5 per 10 minutes. */
export const appUpdateRateLimiter = new SlidingWindowRateLimiter(
  5,
  10 * 60_000,
);

function firstHeaderValue(value: string | null): string | null {
  if (!value) return null;
  const first = value.split(",")[0]?.trim();
  return first || null;
}

export function getClientIp(request: Request): string {
  // Trust platform-set headers first. Cloudflare overwrites cf-connecting-ip
  // and Vercel adds a trusted forwarded header, so a client cannot rotate the
  // bucket key by spoofing X-Forwarded-For.
  return (
    firstHeaderValue(request.headers.get("cf-connecting-ip")) ??
    firstHeaderValue(request.headers.get("x-vercel-forwarded-for")) ??
    firstHeaderValue(request.headers.get("x-real-ip")) ??
    firstHeaderValue(request.headers.get("x-forwarded-for")) ??
    "unknown"
  );
}
