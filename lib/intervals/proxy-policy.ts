import {
  diffDays,
  isValidDateKey,
  MAX_DATE_KEY,
  MIN_DATE_KEY,
} from "@/lib/date-keys";
import {
  ACTIVITY_STREAM_TYPES,
  type ActivityStreamType,
} from "@/lib/intervals/types";

export type ProxyResource =
  | "athlete"
  | "activities"
  | "events"
  | "wellness"
  | "activity"
  | "activity_intervals"
  | "activity_streams";

export type ProxyTarget = {
  resource: ProxyResource;
  upstreamPath: string;
  query?: { oldest: string; newest: string } | { types: string };
};

/** Range requests are capped to protect upstream quota and response size. */
const MAX_RANGE_DAYS = 366 * 40;

const ACTIVITY_ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9_-]{0,79}$/;

const ALLOWED_STREAM_TYPES: ReadonlySet<string> = new Set(ACTIVITY_STREAM_TYPES);

/** Activity IDs are short opaque strings such as i203735252. */
export function isValidActivityId(value: unknown): value is string {
  return typeof value === "string" && ACTIVITY_ID_PATTERN.test(value);
}

export function isAllowedStreamType(value: unknown): value is ActivityStreamType {
  return typeof value === "string" && ALLOWED_STREAM_TYPES.has(value);
}

function isAllowedDate(value: string | null): value is string {
  return (
    value !== null &&
    isValidDateKey(value) &&
    value >= MIN_DATE_KEY &&
    value <= MAX_DATE_KEY
  );
}

function hasQuery(params: URLSearchParams | undefined): boolean {
  if (!params) return false;
  for (const _key of params.keys()) return true;
  return false;
}

function parseRange(
  params: URLSearchParams | undefined,
): { oldest: string; newest: string } | null {
  if (!params) return null;

  const keys = [...params.keys()];
  if (
    keys.length !== 2 ||
    !keys.includes("oldest") ||
    !keys.includes("newest") ||
    params.getAll("oldest").length !== 1 ||
    params.getAll("newest").length !== 1
  ) {
    return null;
  }

  const oldest = params.get("oldest");
  const newest = params.get("newest");
  if (!isAllowedDate(oldest) || !isAllowedDate(newest)) return null;
  if (oldest > newest) return null;
  if (diffDays(newest, oldest) > MAX_RANGE_DAYS) return null;

  return { oldest, newest };
}

/**
 * Streams requests take exactly one `types` parameter with a comma-separated
 * list of allowlisted stream names, without duplicates.
 */
function parseStreamTypes(
  params: URLSearchParams | undefined,
): { types: string } | null {
  if (!params) return null;
  const keys = [...new Set([...params.keys()])];
  if (keys.length !== 1 || keys[0] !== "types") return null;
  const values = params.getAll("types");
  if (values.length !== 1) return null;
  const raw = values[0] ?? "";
  const types = raw.split(",").map((part) => part.trim());
  if (types.length === 0 || types.length > ACTIVITY_STREAM_TYPES.length) {
    return null;
  }
  const seen = new Set<string>();
  for (const type of types) {
    if (!isAllowedStreamType(type) || seen.has(type)) return null;
    seen.add(type);
  }
  return { types: types.join(",") };
}

/**
 * The browser may only call the routes listed here. Later milestones add
 * more calendar, activity, wellness and curve routes behind this function.
 */
export function resolveProxyTarget(
  method: string,
  segments: readonly string[],
  session: { athleteId: string },
  searchParams?: URLSearchParams,
): ProxyTarget | null {
  if (method.toUpperCase() !== "GET") return null;

  // M0: connected athlete profile.
  if (
    segments.length === 2 &&
    segments[0] === "athlete" &&
    segments[1] === "0"
  ) {
    if (hasQuery(searchParams)) return null;
    return {
      resource: "athlete",
      upstreamPath: `/athlete/${session.athleteId}`,
    };
  }

  // M1: activities and calendar events for a validated date range.
  if (
    segments.length === 3 &&
    segments[0] === "athlete" &&
    segments[1] === "0" &&
    (segments[2] === "activities" || segments[2] === "events")
  ) {
    const query = parseRange(searchParams);
    if (!query) return null;
    return {
      resource: segments[2],
      upstreamPath: `/athlete/${session.athleteId}/${segments[2]}`,
      query,
    };
  }

  // M1: wellness record for one local day.
  if (
    segments.length === 4 &&
    segments[0] === "athlete" &&
    segments[1] === "0" &&
    segments[2] === "wellness" &&
    isAllowedDate(segments[3] ?? null) &&
    !hasQuery(searchParams)
  ) {
    return {
      resource: "wellness",
      upstreamPath: `/athlete/${session.athleteId}/wellness/${segments[3]}`,
    };
  }

  // M2: one activity, its intervals, and its streams.
  if (segments[0] === "activity" && isValidActivityId(segments[1])) {
    const activityId = encodeURIComponent(segments[1]);

    if (segments.length === 2) {
      if (hasQuery(searchParams)) return null;
      return {
        resource: "activity",
        upstreamPath: `/activity/${activityId}`,
      };
    }

    if (segments.length === 3 && segments[2] === "intervals") {
      if (hasQuery(searchParams)) return null;
      return {
        resource: "activity_intervals",
        upstreamPath: `/activity/${activityId}/intervals`,
      };
    }

    if (segments.length === 3 && segments[2] === "streams") {
      const query = parseStreamTypes(searchParams);
      if (!query) return null;
      return {
        resource: "activity_streams",
        upstreamPath: `/activity/${activityId}/streams.json`,
        query,
      };
    }
  }

  return null;
}
