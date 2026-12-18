import { describe, expect, it } from "vitest";
import {
  SlidingWindowRateLimiter,
  getClientIp,
} from "@/lib/security/rate-limit";

describe("SlidingWindowRateLimiter", () => {
  it("allows requests up to the limit, then blocks until the window moves", () => {
    const limiter = new SlidingWindowRateLimiter(2, 1_000);

    expect(limiter.check("session-a", 0)).toMatchObject({
      allowed: true,
      remaining: 1,
    });
    expect(limiter.check("session-a", 100)).toMatchObject({
      allowed: true,
      remaining: 0,
    });
    expect(limiter.check("session-a", 200)).toMatchObject({
      allowed: false,
      remaining: 0,
    });
    expect(limiter.check("session-a", 200).retryAfterSeconds).toBe(1);

    // At t=1000 the first hit (t=0) has left the window.
    expect(limiter.check("session-a", 1_000)).toMatchObject({
      allowed: true,
    });
  });

  it("keeps separate buckets for separate sessions", () => {
    const limiter = new SlidingWindowRateLimiter(1, 1_000);

    expect(limiter.check("a", 0).allowed).toBe(true);
    expect(limiter.check("b", 0).allowed).toBe(true);
    expect(limiter.check("a", 1).allowed).toBe(false);
    expect(limiter.check("b", 1).allowed).toBe(false);
  });

  it("reports whole seconds for Retry-After", () => {
    const limiter = new SlidingWindowRateLimiter(1, 1_500);
    expect(limiter.check("key", 0).allowed).toBe(true);
    expect(limiter.check("key", 400)).toMatchObject({
      allowed: false,
      retryAfterSeconds: 2,
    });
  });

  it("evicts stale or oldest buckets when the key cap is reached", () => {
    const limiter = new SlidingWindowRateLimiter(1, 1_000, 2);

    expect(limiter.check("a", 0).allowed).toBe(true);
    expect(limiter.check("b", 1).allowed).toBe(true);
    expect(limiter.check("c", 2).allowed).toBe(true);
    expect(limiter.size).toBe(2);

    // "a" was evicted, so it gets a fresh window.
    expect(limiter.check("a", 3).allowed).toBe(true);
  });

  it("rejects invalid construction values", () => {
    expect(() => new SlidingWindowRateLimiter(0, 1_000)).toThrow();
    expect(() => new SlidingWindowRateLimiter(1, 0)).toThrow();
  });
});

describe("getClientIp", () => {
  it("reads the first forwarded address", () => {
    const request = new Request("https://app.example", {
      headers: { "x-forwarded-for": "203.0.113.9, 10.0.0.2" },
    });
    expect(getClientIp(request)).toBe("203.0.113.9");
  });

  it("falls back to Cloudflare and real IP headers", () => {
    expect(
      getClientIp(
        new Request("https://app.example", {
          headers: { "cf-connecting-ip": "198.51.100.4" },
        }),
      ),
    ).toBe("198.51.100.4");
    expect(
      getClientIp(
        new Request("https://app.example", {
          headers: { "x-real-ip": "198.51.100.7" },
        }),
      ),
    ).toBe("198.51.100.7");
  });

  it("uses a shared unknown bucket when no header is present", () => {
    expect(getClientIp(new Request("https://app.example"))).toBe("unknown");
  });
});
