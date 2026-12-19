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
  | "wellnessRange"
  | "activityDetail"
  | "activityIntervals"
  | "activityStreams"
  | "activitiesAround"
  | "activityZones"
  | "sportSettings"
  | "athleteCurves";

export type ProxyCurveKind = "power" | "pace";

export type ProxyTarget = {
  resource: ProxyResource;
  upstreamPath: string;
  query?: Record<string, string>;
  /** Set only for athlete curve requests. */
  curveKind?: ProxyCurveKind;
};

export type EventMutationMethod = "POST" | "PUT" | "DELETE";

export type EventMutationTarget = {
  method: EventMutationMethod;
  /** Null for creating a new event; the numeric upstream id otherwise. */
  eventId: string | null;
  upstreamPath: string;
  query?: Record<string, string>;
};

/** Range requests are capped to protect upstream quota and response size. */
const MAX_RANGE_DAYS = 366 * 40;

/** At most two curves per request: the main period and one comparison. */
export const MAX_CURVE_SPECS = 2;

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

/**
 * Fixed activity fields requested for range zone aggregation. Clients cannot
 * add or change fields, and every returned object is rebuilt from allowlists.
 */
export const ACTIVITY_ZONE_FIELDS = [
  "id",
  "start_date_local",
  "start_date",
  "type",
  "icu_hr_zones",
  "icu_hr_zone_times",
  "icu_zone_times",
  "icu_power_zones",
  "icu_ftp",
  "pace_zones",
  "threshold_pace",
  "pace_zone_times",
  "gap_zone_times",
  "use_gap_zone_times",
] as const;

/**
 * Fixed wellness fields requested for range charts. Sensitive comments,
 * menstrual phase, blood glucose, and other unrelated fields are never
 * requested, and the sanitizer still allowlists the response.
 */
export const WELLNESS_RANGE_FIELDS = [
  "id",
  "ctl",
  "atl",
  "rampRate",
  "weight",
  "restingHR",
  "hrv",
  "sleepSecs",
  "sleepScore",
  "readiness",
  "steps",
] as const;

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

function isEventId(value: string | undefined): value is string {
  if (!value || !/^[1-9]\d{0,15}$/.test(value)) return false;
  return Number.isSafeInteger(Number(value));
}

/**
 * Curve specs follow the intervals.icu format: `all` or a date range
 * `r.YYYY-MM-DD.YYYY-MM-DD`. Presets are expanded to explicit ranges by the
 * app so only these two forms can reach upstream.
 */
export function isCurveSpec(value: string): boolean {
  if (value === "all") return true;
  const match = /^r\.(\d{4}-\d{2}-\d{2})\.(\d{4}-\d{2}-\d{2})$/.exec(value);
  if (!match) return false;
  const oldest = match[1];
  const newest = match[2];
  if (!isAllowedDate(oldest ?? null) || !isAllowedDate(newest ?? null)) {
    return false;
  }
  if (oldest! > newest!) return false;
  return diffDays(newest!, oldest!) <= MAX_RANGE_DAYS;
}

function parseCurveSpecs(
  params: URLSearchParams | undefined,
): string[] | null {
  if (!params) return null;
  const keys = [...params.keys()];
  if (keys.length !== 1 || keys[0] !== "curves") return null;
  if (params.getAll("curves").length !== 1) return null;
  const raw = params.get("curves");
  if (!raw) return null;
  const specs = raw.split(",");
  if (specs.length < 1 || specs.length > MAX_CURVE_SPECS) return null;
  if (new Set(specs).size !== specs.length) return null;
  if (!specs.every(isCurveSpec)) return null;
  return specs;
}

/**
 * Write routes are separate from the read allowlist. Only calendar events can
 * be created, updated, or deleted, always for the athlete in the session.
 * Clients cannot pass query parameters on writes.
 */
export function resolveEventMutationTarget(
  method: string,
  segments: readonly string[],
  session: { athleteId: string },
  searchParams?: URLSearchParams,
): EventMutationTarget | null {
  const upper = method.toUpperCase();
  if (upper !== "POST" && upper !== "PUT" && upper !== "DELETE") return null;
  if (hasQuery(searchParams)) return null;
  if (
    segments.length !== 3 &&
    segments.length !== 4
  ) {
    return null;
  }
  if (
    segments[0] !== "athlete" ||
    segments[1] !== "0" ||
    segments[2] !== "events"
  ) {
    return null;
  }

  if (segments.length === 3 && upper === "POST") {
    return {
      method: "POST",
      eventId: null,
      upstreamPath: `/athlete/${session.athleteId}/events`,
      // Marked required by the official OpenAPI document. We never send a uid,
      // so false simply creates a new event.
      query: { upsertOnUid: "false" },
    };
  }

  if (segments.length === 4 && (upper === "PUT" || upper === "DELETE")) {
    const eventId = segments[3];
    if (!isEventId(eventId)) return null;
    return {
      method: upper,
      eventId,
      upstreamPath: `/athlete/${session.athleteId}/events/${eventId}`,
    };
  }

  return null;
}

/**
 * The browser may only call the routes listed here. Later milestones add
 * more routes behind this function.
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

  // M3: wellness records for a validated date range.
  if (
    segments.length === 3 &&
    segments[0] === "athlete" &&
    segments[1] === "0" &&
    segments[2] === "wellness"
  ) {
    const query = parseRange(searchParams);
    if (!query) return null;
    return {
      resource: "wellnessRange",
      upstreamPath: `/athlete/${session.athleteId}/wellness`,
      query: {
        ...query,
        fields: WELLNESS_RANGE_FIELDS.join(","),
      },
    };
  }

  // M3: per-activity zone summaries for a validated date range with fixed fields.
  if (
    segments.length === 3 &&
    segments[0] === "athlete" &&
    segments[1] === "0" &&
    segments[2] === "activity-zones"
  ) {
    const query = parseRange(searchParams);
    if (!query) return null;
    return {
      resource: "activityZones",
      upstreamPath: `/athlete/${session.athleteId}/activities`,
      query: {
        ...query,
        fields: ACTIVITY_ZONE_FIELDS.join(","),
      },
    };
  }

  // M5: sport settings and training zones for the athlete.
  if (
    segments.length === 3 &&
    segments[0] === "athlete" &&
    segments[1] === "0" &&
    segments[2] === "sport-settings" &&
    !hasQuery(searchParams)
  ) {
    return {
      resource: "sportSettings",
      upstreamPath: `/athlete/${session.athleteId}/sport-settings`,
    };
  }

  // M5: athlete power or pace curves for one or two validated periods.
  if (
    segments.length === 4 &&
    segments[0] === "athlete" &&
    segments[1] === "0" &&
    segments[2] === "curves" &&
    (segments[3] === "power" || segments[3] === "pace")
  ) {
    const curveKind = segments[3];
    const specs = parseCurveSpecs(searchParams);
    if (!specs) return null;
    return {
      resource: "athleteCurves",
      curveKind,
      upstreamPath: `/athlete/${session.athleteId}/${curveKind}-curves.json`,
      query: {
        type: curveKind === "power" ? "Ride" : "Run",
        curves: specs.join(","),
      },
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
