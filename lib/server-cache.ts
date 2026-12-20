/**
 * Small in-memory TTL cache for server-side reads. Each server instance keeps
 * its own entries, so it is a short-lived speed layer and never the source of
 * truth. Concurrent reads for the same key share one loader call.
 */
export type TtlCacheOptions = {
  maxEntries?: number;
  now?: () => number;
};

type CacheEntry<T> = {
  value: T;
  expiresAt: number;
};

export class TtlCache<T = unknown> {
  private readonly entries = new Map<string, CacheEntry<T>>();
  private readonly inflight = new Map<string, Promise<T>>();
  private readonly maxEntries: number;
  private readonly now: () => number;

  constructor(options: TtlCacheOptions = {}) {
    const maxEntries = options.maxEntries ?? 400;
    this.maxEntries = Math.max(1, Math.floor(maxEntries));
    this.now = options.now ?? Date.now;
  }

  get size(): number {
    return this.entries.size;
  }

  get(key: string): T | undefined {
    const entry = this.entries.get(key);
    if (!entry) return undefined;
    if (entry.expiresAt <= this.now()) {
      this.entries.delete(key);
      return undefined;
    }
    // Move a hit to the end so the oldest unused entry is evicted first.
    this.entries.delete(key);
    this.entries.set(key, entry);
    return entry.value;
  }

  set(key: string, value: T, ttlMs: number): void {
    if (ttlMs <= 0) return;
    this.entries.delete(key);
    this.entries.set(key, { value, expiresAt: this.now() + ttlMs });
    this.evict();
  }

  deletePrefix(prefix: string): void {
    for (const key of [...this.entries.keys()]) {
      if (key.startsWith(prefix)) this.entries.delete(key);
    }
    for (const key of [...this.inflight.keys()]) {
      if (key.startsWith(prefix)) this.inflight.delete(key);
    }
  }

  clear(): void {
    this.entries.clear();
    this.inflight.clear();
  }

  /**
   * Return a cached value or load it. A bypass skips both the cached value
   * and any in-flight read, then stores the fresh result for later reads.
   */
  async getOrLoad(
    key: string,
    ttlMs: number,
    loader: () => Promise<T>,
    options: { bypass?: boolean } = {},
  ): Promise<T> {
    if (!options.bypass) {
      const cached = this.get(key);
      if (cached !== undefined) return cached;
      const pending = this.inflight.get(key);
      if (pending) return pending;
    }

    const request = loader().then((value) => {
      this.set(key, value, ttlMs);
      return value;
    });

    if (!options.bypass) {
      this.inflight.set(key, request);
      const cleanup = () => {
        if (this.inflight.get(key) === request) this.inflight.delete(key);
      };
      request.then(cleanup, cleanup);
    }

    return request;
  }

  private evict(): void {
    if (this.entries.size <= this.maxEntries) return;
    const now = this.now();
    for (const [key, entry] of this.entries) {
      if (entry.expiresAt <= now) this.entries.delete(key);
    }
    while (this.entries.size > this.maxEntries) {
      const oldest = this.entries.keys().next().value;
      if (oldest === undefined) break;
      this.entries.delete(oldest);
    }
  }
}
