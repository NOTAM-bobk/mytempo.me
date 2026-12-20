import { describe, expect, it, vi } from "vitest";
import {
  clearIntervalsSessionCache,
  intervalsCacheKey,
  intervalsCacheTtlMs,
  intervalsResponseCache,
} from "@/lib/intervals/cache";
import { TtlCache } from "@/lib/server-cache";

describe("TtlCache", () => {
  it("returns cached values until the TTL expires", async () => {
    let now = 1_000;
    const cache = new TtlCache<number>({ now: () => now });
    const loader = vi.fn(async () => 42);

    expect(await cache.getOrLoad("key", 5_000, loader)).toBe(42);
    now += 4_999;
    expect(await cache.getOrLoad("key", 5_000, loader)).toBe(42);
    expect(loader).toHaveBeenCalledTimes(1);

    now += 2;
    expect(await cache.getOrLoad("key", 5_000, loader)).toBe(42);
    expect(loader).toHaveBeenCalledTimes(2);
  });

  it("shares one loader call between concurrent reads", async () => {
    const cache = new TtlCache<string>();
    let resolve: (value: string) => void = () => undefined;
    const loader = vi.fn(
      () =>
        new Promise<string>((done) => {
          resolve = done;
        }),
    );

    const first = cache.getOrLoad("key", 1_000, loader);
    const second = cache.getOrLoad("key", 1_000, loader);
    resolve("fresh");
    expect(await Promise.all([first, second])).toEqual(["fresh", "fresh"]);
    expect(loader).toHaveBeenCalledTimes(1);
  });

  it("bypasses the cached value and stores the fresh result", async () => {
    const cache = new TtlCache<number>();
    cache.set("key", 1, 60_000);

    const fresh = await cache.getOrLoad("key", 60_000, async () => 2, {
      bypass: true,
    });
    expect(fresh).toBe(2);
    expect(cache.get("key")).toBe(2);
  });

  it("clears entries by prefix and keeps other entries", () => {
    const cache = new TtlCache<number>();
    cache.set("sid-a\0athlete", 1, 60_000);
    cache.set("sid-b\0athlete", 2, 60_000);
    cache.deletePrefix("sid-a\0");
    expect(cache.get("sid-a\0athlete")).toBeUndefined();
    expect(cache.get("sid-b\0athlete")).toBe(2);
  });

  it("evicts the oldest entry when full", () => {
    const cache = new TtlCache<number>({ maxEntries: 2 });
    cache.set("a", 1, 60_000);
    cache.set("b", 2, 60_000);
    cache.get("a");
    cache.set("c", 3, 60_000);
    expect(cache.get("b")).toBeUndefined();
    expect(cache.get("a")).toBe(1);
    expect(cache.get("c")).toBe(3);
  });
});

describe("intervals response cache keys", () => {
  it("sorts query parameters so the same read shares one entry", () => {
    expect(intervalsCacheKey("sid", "/path", { b: "2", a: "1" })).toBe(
      intervalsCacheKey("sid", "/path", { a: "1", b: "2" }),
    );
  });

  it("keeps sessions apart and expires lists sooner than profile data", () => {
    expect(intervalsCacheKey("one", "/athlete/i1")).not.toBe(
      intervalsCacheKey("two", "/athlete/i1"),
    );
    expect(intervalsCacheTtlMs("athlete")).toBeGreaterThan(
      intervalsCacheTtlMs("activities"),
    );
    expect(intervalsCacheTtlMs("activityDetail")).toBeGreaterThan(
      intervalsCacheTtlMs("events"),
    );

    intervalsResponseCache.clear();
    intervalsResponseCache.set("sid-x\0a", 1, 60_000);
    intervalsResponseCache.set("sid-y\0a", 2, 60_000);
    clearIntervalsSessionCache("sid-x");
    expect(intervalsResponseCache.get("sid-x\0a")).toBeUndefined();
    expect(intervalsResponseCache.get("sid-y\0a")).toBe(2);
    intervalsResponseCache.clear();
  });
});
