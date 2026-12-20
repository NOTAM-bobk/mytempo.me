import type { ProxyResource } from "@/lib/intervals/proxy-policy";
import { TtlCache } from "@/lib/server-cache";

const SECOND = 1_000;

/**
 * Reads that rarely change (profile, zones, finished activity details) stay
 * cached longer. Lists that sync from new sessions use a short window. Any
 * write from the same session clears its entries.
 */
const RESOURCE_TTL_MS: Record<ProxyResource, number> = {
  athlete: 10 * 60 * SECOND,
  sportSettings: 10 * 60 * SECOND,
  athleteCurves: 5 * 60 * SECOND,
  activityDetail: 10 * 60 * SECOND,
  activityIntervals: 10 * 60 * SECOND,
  activityStreams: 10 * 60 * SECOND,
  activitiesAround: 2 * 60 * SECOND,
  activities: 60 * SECOND,
  events: 60 * SECOND,
  wellness: 60 * SECOND,
  wellnessRange: 60 * SECOND,
  activityZones: 60 * SECOND,
};

export const intervalsResponseCache = new TtlCache<unknown>({
  maxEntries: 400,
});

export function intervalsCacheTtlMs(resource: ProxyResource): number {
  return RESOURCE_TTL_MS[resource];
}

export function intervalsCacheKey(
  sessionId: string,
  upstreamPath: string,
  query?: Record<string, string>,
): string {
  const queryKey = query
    ? Object.keys(query)
        .sort()
        .map((key) => `${key}=${query[key] ?? ""}`)
        .join("&")
    : "";
  return `${sessionId}\0${upstreamPath}\0${queryKey}`;
}

/** Clear every cached response for one session after a write. */
export function clearIntervalsSessionCache(sessionId: string): void {
  intervalsResponseCache.deletePrefix(`${sessionId}\0`);
}

/** True when the client asked to skip cached data (manual refresh). */
export function wantsFreshData(request: Request): boolean {
  return request.headers.get("x-skip-cache") === "1";
}

/** Tests stub repeated upstream calls directly, so the cache stays off there. */
export function isServerCacheEnabled(): boolean {
  return process.env.NODE_ENV !== "test";
}
