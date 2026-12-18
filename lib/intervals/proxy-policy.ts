import { isValidActivityId } from "@/lib/activity-id";
import {
  diffDays,
  isValidDateKey,
  MAX_DATE_KEY,
  MIN_DATE_KEY,
} from "@/lib/date-keys";

export type ProxyResource =
  | "athlete"
  | "activities"
  | "events"
  | "wellness"
  | "activityDetail"
  | "activityIntervals"
  | "activityStreams"
  | "activitiesAround";

export type ProxyTarget = {
  resource: ProxyResource;
  upstreamPath: string;
  query?: Record<string, string>;
};

/** Range requests are capped to protect upstream quota and response size. */
const MAX_RANGE_DAYS = 366 * 40;

/** Streams requested for activity detail. Fixed server-side so clients cannot widen it. */
export const REQUESTED_ACTIVITY_STREAM_TYPES = [
  "time",
  "watts",
  "heartrate",
  "velocity_smooth",
  "cadence",
  "distance",
  "altitude",
  "fixed_altitude",
  "temp",
  "latlng",
] as const;

const AROUND_LIMIT = "30";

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

  // M2: neighbouring activities for previous/next navigation.
  if (
    segments.length === 4 &&
    segments[0] === "athlete" &&
    segments[1] === "0" &&
    segments[2] === "activities-around" &&
    isValidActivityId(segments[3]) &&
    !hasQuery(searchParams)
  ) {
    const activityId = segments[3];
    return {
      resource: "activitiesAround",
      upstreamPath: `/athlete/${session.athleteId}/activities-around`,
      query: { activity_id: activityId, limit: AROUND_LIMIT },
    };
  }

  // M2: activity detail, intervals, and streams for one validated activity id.
  if (segments[0] === "activity" && isValidActivityId(segments[1])) {
    const activityId = segments[1];
    if (hasQuery(searchParams)) return null;

    if (segments.length === 2) {
      return {
        resource: "activityDetail",
        upstreamPath: `/activity/${activityId}`,
      };
    }
    if (segments.length === 3 && segments[2] === "intervals") {
      return {
        resource: "activityIntervals",
        upstreamPath: `/activity/${activityId}/intervals`,
      };
    }
    if (segments.length === 3 && segments[2] === "streams") {
      return {
        resource: "activityStreams",
        upstreamPath: `/activity/${activityId}/streams.json`,
        query: {
          types: REQUESTED_ACTIVITY_STREAM_TYPES.join(","),
        },
      };
    }
  }

  return null;
}
