import { getSecondaryMetric } from "@/lib/activities";
import { describeToolCall } from "@/lib/ai/chat-events";
import { getActivityDateKey } from "@/lib/calendar";
import { addDays, startOfWeekKey, type DateKey } from "@/lib/date-keys";
import { intervalsGet } from "@/lib/intervals/server";
import {
  toPublicActivities,
  toPublicEvents,
  toPublicSportSettings,
  toPublicWellnessList,
} from "@/lib/intervals/sanitize";
import type {
  ActivitySummary,
  CalendarEventSummary,
  SportZoneGroup,
  WellnessDay,
} from "@/lib/intervals/types";
import type { SessionPayload } from "@/lib/session";
import { getSportGroup } from "@/lib/sports";
import {
  RACE_TARGETS,
  buildSplits,
  formatRaceTime,
  riegelTime,
  type RaceTargetId,
} from "@/lib/tools";
import {
  formatDistanceShort,
  formatDurationShort,
  formatElevation,
  formatPace,
  formatSpeed,
  formatSwimPace,
  type UnitSystem,
} from "@/lib/units";

export type LocalAiToolContext = {
  session: SessionPayload;
  today: DateKey;
  units: UnitSystem;
  signal?: AbortSignal;
};

export type LocalAiTool = {
  name: string;
  description: string;
  /** JSON schema for the tool arguments. */
  parameters: Record<string, unknown>;
  /** Short, plain-language label shown while the tool runs. */
  label: (args: Record<string, unknown>) => string;
  /** Runs the tool and returns plain text for the model. */
  execute: (
    args: Record<string, unknown>,
    ctx: LocalAiToolContext,
  ) => Promise<string>;
};

const INTERVALS_TIMEOUT_MS = 15_000;
const DEFAULT_RECENT_DAYS = 21;
const MAX_RECENT_DAYS = 90;
const DEFAULT_RECENT_LIMIT = 15;
const MAX_RECENT_LIMIT = 40;
const DEFAULT_WELLNESS_DAYS = 14;
const MAX_WELLNESS_DAYS = 31;
const DEFAULT_EVENTS_DAYS = 21;
const MAX_EVENTS_DAYS = 90;
const DETAIL_LOOKBACK_DAYS = 365;
const MAX_SPLIT_ROWS_IN_RESULT = 20;

/* -------------------------------------------------------------------------- */
/* Argument helpers                                                           */
/* -------------------------------------------------------------------------- */

function readNumber(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim() !== "") {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return null;
}

function argNumber(
  args: Record<string, unknown>,
  key: string,
  options: { min: number; max: number; fallback?: number; integer?: boolean },
): number | null {
  const raw = args[key];
  if (raw === undefined || raw === null || raw === "") {
    return options.fallback ?? null;
  }
  let value = readNumber(raw);
  if (value === null) return options.fallback ?? null;
  if (options.integer) value = Math.round(value);
  value = Math.min(options.max, Math.max(options.min, value));
  return value;
}

function argText(
  args: Record<string, unknown>,
  key: string,
  maxLength = 120,
): string | null {
  const raw = args[key];
  if (typeof raw !== "string") return null;
  const cleaned = raw.replace(/\s+/g, " ").trim();
  return cleaned ? cleaned.slice(0, maxLength) : null;
}

function intervalsCredentials(ctx: LocalAiToolContext): {
  apiKey: string;
  athlete: string;
} {
  const apiKey = ctx.session.apiKey;
  const athleteId = ctx.session.athleteId;
  if (!apiKey || !athleteId) {
    throw new Error("intervals.icu is not connected for this session.");
  }
  return { apiKey, athlete: encodeURIComponent(athleteId) };
}

function fixed1(value: number): string {
  return value.toFixed(1);
}

function signed1(value: number): string {
  const rounded = Number(value.toFixed(1));
  if (rounded === 0) return "0.0";
  return `${rounded > 0 ? "+" : ""}${rounded.toFixed(1)}`;
}

/* -------------------------------------------------------------------------- */
/* Data loaders (allowlisted, sanitized)                                      */
/* -------------------------------------------------------------------------- */

async function fetchActivities(
  ctx: LocalAiToolContext,
  from: DateKey,
  to: DateKey,
): Promise<ActivitySummary[]> {
  const { apiKey, athlete } = intervalsCredentials(ctx);
  const raw = await intervalsGet(`/athlete/${athlete}/activities`, apiKey, {
    query: { oldest: from, newest: to },
    signal: ctx.signal,
    timeoutMs: INTERVALS_TIMEOUT_MS,
  });
  return toPublicActivities(raw) ?? [];
}

async function fetchEvents(
  ctx: LocalAiToolContext,
  from: DateKey,
  to: DateKey,
): Promise<CalendarEventSummary[]> {
  const { apiKey, athlete } = intervalsCredentials(ctx);
  const raw = await intervalsGet(`/athlete/${athlete}/events`, apiKey, {
    query: { oldest: from, newest: to },
    signal: ctx.signal,
    timeoutMs: INTERVALS_TIMEOUT_MS,
  });
  return toPublicEvents(raw) ?? [];
}

async function fetchWellness(
  ctx: LocalAiToolContext,
  from: DateKey,
  to: DateKey,
): Promise<WellnessDay[]> {
  const { apiKey, athlete } = intervalsCredentials(ctx);
  const raw = await intervalsGet(`/athlete/${athlete}/wellness`, apiKey, {
    query: {
      oldest: from,
      newest: to,
      fields:
        "id,ctl,atl,rampRate,restingHR,hrv,sleepSecs,sleepScore,steps,readiness",
    },
    signal: ctx.signal,
    timeoutMs: INTERVALS_TIMEOUT_MS,
  });
  return toPublicWellnessList(raw) ?? [];
}

async function fetchSportSettings(
  ctx: LocalAiToolContext,
): Promise<SportZoneGroup[]> {
  const { apiKey, athlete } = intervalsCredentials(ctx);
  const raw = await intervalsGet(`/athlete/${athlete}/sport-settings`, apiKey, {
    signal: ctx.signal,
    timeoutMs: INTERVALS_TIMEOUT_MS,
  });
  return toPublicSportSettings(raw) ?? [];
}

/* -------------------------------------------------------------------------- */
/* Formatting helpers                                                         */
/* -------------------------------------------------------------------------- */

function startStamp(activity: ActivitySummary): string {
  return activity.startDateLocal ?? activity.startDate ?? "";
}

function activityPaceText(
  activity: ActivitySummary,
  units: UnitSystem,
): string | null {
  const speed = activity.averageSpeedMps;
  if (typeof speed !== "number" || speed <= 0) return null;
  const group = getSportGroup(activity.type);
  if (group === "swim") return formatSwimPace(100 / speed, units);
  if (group === "run" || group === "walk") {
    return formatPace(1000 / speed, units);
  }
  return formatSpeed(speed, units);
}

function sortedActivities(
  activities: readonly ActivitySummary[],
): ActivitySummary[] {
  return [...activities].sort((a, b) =>
    startStamp(b).localeCompare(startStamp(a)),
  );
}

function describeWellnessDay(day: WellnessDay): string {
  const form =
    day.ctl !== null && day.atl !== null ? day.ctl - day.atl : null;
  const parts = [
    day.ctl !== null ? `fitness (CTL) ${fixed1(day.ctl)}` : null,
    day.atl !== null ? `fatigue (ATL) ${fixed1(day.atl)}` : null,
    form !== null ? `form (TSB) ${signed1(form)}` : null,
    day.rampRate !== null ? `ramp ${signed1(day.rampRate)} / week` : null,
    day.restingHeartRate !== null
      ? `resting HR ${Math.round(day.restingHeartRate)} bpm`
      : null,
    day.hrv !== null ? `HRV ${Math.round(day.hrv)} ms` : null,
    day.sleepSeconds !== null
      ? `sleep ${formatDurationShort(day.sleepSeconds)}`
      : null,
    day.sleepScore !== null ? `sleep score ${Math.round(day.sleepScore)}` : null,
    day.readiness !== null ? `readiness ${Math.round(day.readiness)}` : null,
    day.steps !== null ? `steps ${Math.round(day.steps)}` : null,
  ].filter(Boolean);
  return parts.length > 0 ? `- ${day.date}: ${parts.join(", ")}` : "";
}

function zoneText(
  zone: { zone: number; name: string | null; lower: number | null; upper: number | null },
  formatBound: (value: number) => string,
): string {
  const name = zone.name ?? `Zone ${zone.zone}`;
  let range: string;
  if (zone.lower !== null && zone.upper !== null) {
    range = `${formatBound(zone.lower)}–${formatBound(zone.upper)}`;
  } else if (zone.upper !== null) {
    range = `up to ${formatBound(zone.upper)}`;
  } else if (zone.lower !== null) {
    range = `above ${formatBound(zone.lower)}`;
  } else {
    range = "open";
  }
  return `${name} (${range})`;
}

function describeZoneGroup(
  group: SportZoneGroup,
  units: UnitSystem,
): string {
  const lines: string[] = [];
  lines.push(
    `${group.label}${group.types.length > 0 ? ` [${group.types.join(", ")}]` : ""}`,
  );
  const thresholds: string[] = [];
  if (group.ftpWatts !== null) {
    thresholds.push(`FTP ${Math.round(group.ftpWatts)} W`);
  }
  if (
    group.indoorFtpWatts !== null &&
    group.indoorFtpWatts !== group.ftpWatts
  ) {
    thresholds.push(`indoor FTP ${Math.round(group.indoorFtpWatts)} W`);
  }
  if (group.lthr !== null) thresholds.push(`LTHR ${Math.round(group.lthr)} bpm`);
  if (group.maxHeartRate !== null) {
    thresholds.push(`max HR ${Math.round(group.maxHeartRate)} bpm`);
  }
  if (group.thresholdPaceMps !== null && group.thresholdPaceMps > 0) {
    const swim = group.types.some((type) => getSportGroup(type) === "swim");
    const pace = swim
      ? formatSwimPace(100 / group.thresholdPaceMps, units)
      : formatPace(1000 / group.thresholdPaceMps, units);
    thresholds.push(`threshold pace ${pace}`);
  }
  if (thresholds.length > 0) lines.push(`  Thresholds: ${thresholds.join(", ")}`);
  if (group.heartRateZones.length > 0) {
    lines.push(
      `  HR zones: ${group.heartRateZones
        .map((zone) =>
          zoneText(zone, (value) => `${Math.round(value)} bpm`),
        )
        .join("; ")}`,
    );
  }
  if (group.powerZones.length > 0) {
    lines.push(
      `  Power zones (% FTP): ${group.powerZones
        .map((zone) =>
          zoneText(zone, (value) => `${Number.isInteger(value) ? value : value.toFixed(1)}%`),
        )
        .join("; ")}`,
    );
  }
  if (group.paceZones.length > 0) {
    lines.push(
      `  Pace zones (% threshold speed): ${group.paceZones
        .map((zone) =>
          zoneText(zone, (value) => `${Number.isInteger(value) ? value : value.toFixed(1)}%`),
        )
        .join("; ")}`,
    );
  }
  return lines.join("\n");
}

/* -------------------------------------------------------------------------- */
/* Tools                                                                      */
/* -------------------------------------------------------------------------- */

const getTrainingOverview: LocalAiTool = {
  name: "get_training_overview",
  description:
    "Get fitness (CTL), fatigue (ATL), form (TSB), and ramp rate for the last 14 days, plus training totals (sessions, distance, time, load) for each of the past 4 weeks.",
  parameters: {
    type: "object",
    properties: {},
    additionalProperties: false,
  },
  label: (args) => describeToolCall("get_training_overview", args),
  async execute(_args, ctx) {
    const wellnessFrom = addDays(ctx.today, -13);
    const activitiesFrom = addDays(ctx.today, -27);
    const [wellness, activities] = await Promise.all([
      fetchWellness(ctx, wellnessFrom, ctx.today),
      fetchActivities(ctx, activitiesFrom, ctx.today),
    ]);

    const lines: string[] = [];
    lines.push(`Training overview for ${ctx.today} (units: ${ctx.units}).`);

    const days = [...wellness]
      .sort((a, b) => b.date.localeCompare(a.date))
      .slice(0, 14)
      .map(describeWellnessDay)
      .filter(Boolean);
    lines.push("Fitness and form (newest first):");
    if (days.length > 0) lines.push(...days);
    else lines.push("- No wellness or fitness records found.");

    lines.push("Weekly totals (rolling 7-day windows, newest first):");
    const dated = activities.filter((activity) => getActivityDateKey(activity));
    let hasAnyWeek = false;
    for (let index = 0; index < 4; index += 1) {
      const to = addDays(ctx.today, -7 * index);
      const from = addDays(to, -6);
      const week = dated.filter((activity) => {
        const day = getActivityDateKey(activity)!;
        return day >= from && day <= to;
      });
      if (week.length === 0) {
        lines.push(`- ${from} to ${to}: no sessions.`);
        continue;
      }
      hasAnyWeek = true;
      const distance = week.reduce(
        (sum, activity) => sum + (activity.distanceMeters ?? 0),
        0,
      );
      const time = week.reduce(
        (sum, activity) => sum + (activity.movingTimeSeconds ?? 0),
        0,
      );
      const load = week.reduce(
        (sum, activity) => sum + (activity.trainingLoad ?? 0),
        0,
      );
      const parts = [
        `${week.length} ${week.length === 1 ? "session" : "sessions"}`,
        distance > 0 ? formatDistanceShort(distance, ctx.units) : null,
        time > 0 ? formatDurationShort(time) : null,
        load > 0 ? `load ${Math.round(load)}` : null,
      ].filter(Boolean);
      lines.push(`- ${from} to ${to}: ${parts.join(", ")}.`);
    }
    if (!hasAnyWeek && dated.length === 0) {
      lines.push("- No activities found in the last 4 weeks.");
    }
    return lines.join("\n");
  },
};

const getRecentActivities: LocalAiTool = {
  name: "get_recent_activities",
  description:
    "List the athlete's recent activities, newest first, with id, date, sport, name, distance, moving time, pace or speed, average heart rate, average power, and training load.",
  parameters: {
    type: "object",
    properties: {
      days: {
        type: "integer",
        minimum: 1,
        maximum: MAX_RECENT_DAYS,
        description: `How many days back to look (default ${DEFAULT_RECENT_DAYS}, max ${MAX_RECENT_DAYS}).`,
      },
      sport: {
        type: "string",
        description:
          "Optional sport filter: run, ride, swim, strength, walk, or other (matches sport groups and type names).",
      },
      limit: {
        type: "integer",
        minimum: 1,
        maximum: MAX_RECENT_LIMIT,
        description: `Maximum activities to return (default ${DEFAULT_RECENT_LIMIT}, max ${MAX_RECENT_LIMIT}).`,
      },
    },
    additionalProperties: false,
  },
  label: (args) => describeToolCall("get_recent_activities", args),
  async execute(args, ctx) {
    const days =
      argNumber(args, "days", {
        min: 1,
        max: MAX_RECENT_DAYS,
        fallback: DEFAULT_RECENT_DAYS,
        integer: true,
      }) ?? DEFAULT_RECENT_DAYS;
    const limit =
      argNumber(args, "limit", {
        min: 1,
        max: MAX_RECENT_LIMIT,
        fallback: DEFAULT_RECENT_LIMIT,
        integer: true,
      }) ?? DEFAULT_RECENT_LIMIT;
    const sport = argText(args, "sport", 30)?.toLowerCase() ?? null;

    const from = addDays(ctx.today, -(days - 1));
    const activities = await fetchActivities(ctx, from, ctx.today);
    const filtered = sortedActivities(activities).filter((activity) => {
      if (!sport) return true;
      const group = getSportGroup(activity.type);
      const type = (activity.type ?? "").toLowerCase();
      return group === sport || type === sport || type.includes(sport);
    });

    if (filtered.length === 0) {
      return `No activities found from ${from} to ${ctx.today}${
        sport ? ` for ${sport}` : ""
      }.`;
    }

    const shown = filtered.slice(0, limit);
    const lines = [
      `Activities from ${from} to ${ctx.today} (newest first, ${shown.length} of ${filtered.length}, units: ${ctx.units}):`,
    ];
    for (const activity of shown) {
      const day = getActivityDateKey(activity) ?? "unknown date";
      const pace = activityPaceText(activity, ctx.units);
      const parts = [
        `[${activity.id}]`,
        `${day}:`,
        activity.type ?? "activity",
        `"${activity.name.replace(/\s+/g, " ").trim().slice(0, 100)}"`,
        activity.distanceMeters !== null && activity.distanceMeters > 0
          ? formatDistanceShort(activity.distanceMeters, ctx.units)
          : null,
        activity.movingTimeSeconds !== null
          ? formatDurationShort(activity.movingTimeSeconds)
          : null,
        pace,
        activity.averageHeartRate !== null
          ? `HR ${Math.round(activity.averageHeartRate)} bpm`
          : null,
        activity.averageWatts !== null
          ? `${Math.round(activity.averageWatts)} W`
          : null,
        activity.trainingLoad !== null
          ? `load ${Math.round(activity.trainingLoad)}`
          : null,
      ].filter(Boolean);
      lines.push(`- ${parts.join(" ")}`.replace(": ", ": "));
    }
    if (filtered.length > shown.length) {
      lines.push(
        `(${filtered.length - shown.length} older activities were not shown.)`,
      );
    }
    return lines.join("\n");
  },
};

const getActivityDetail: LocalAiTool = {
  name: "get_activity_detail",
  description:
    "Get the full summary of one activity, found by activity_id or by a name search. Returns date, sport, distance, time, elevation gain, pace or speed, average heart rate, average power, and training load.",
  parameters: {
    type: "object",
    properties: {
      activity_id: {
        type: "string",
        description: "Activity id, for example from get_recent_activities.",
      },
      query: {
        type: "string",
        description: "Text to match in the activity name (case-insensitive).",
      },
    },
    additionalProperties: false,
  },
  label: (args) => describeToolCall("get_activity_detail", args),
  async execute(args, ctx) {
    const activityId = argText(args, "activity_id", 80);
    const query = argText(args, "query", 100);
    if (!activityId && !query) {
      throw new Error(
        "Provide an activity_id or a query to find an activity.",
      );
    }
    const from = addDays(ctx.today, -(DETAIL_LOOKBACK_DAYS - 1));
    const activities = sortedActivities(
      await fetchActivities(ctx, from, ctx.today),
    );

    let match: ActivitySummary | null = null;
    if (activityId) {
      match = activities.find((activity) => activity.id === activityId) ?? null;
    }
    if (!match && query) {
      const needle = query.toLowerCase();
      match =
        activities.find((activity) =>
          activity.name.toLowerCase().includes(needle),
        ) ?? null;
    }
    if (!match && query) {
      const tokens = query
        .toLowerCase()
        .split(/\s+/)
        .filter((token) => token.length > 1);
      if (tokens.length > 1) {
        match =
          activities.find((activity) => {
            const name = activity.name.toLowerCase();
            return tokens.every((token) => name.includes(token));
          }) ?? null;
      }
    }

    if (!match) {
      return `No activity found in the last ${DETAIL_LOOKBACK_DAYS} days${
        activityId ? ` with id ${activityId}` : ""
      }${query ? ` matching "${query}"` : ""}. Use get_recent_activities to see available ids.`;
    }

    const activity = match;
    const secondary = getSecondaryMetric(activity, ctx.units);
    const lines = [
      `Activity [${activity.id}]`,
      `- Name: ${activity.name}`,
      `- Date: ${getActivityDateKey(activity) ?? "unknown"}`,
      `- Sport: ${activity.type ?? "unknown"}`,
      activity.distanceMeters !== null
        ? `- Distance: ${formatDistanceShort(activity.distanceMeters, ctx.units)}`
        : null,
      activity.movingTimeSeconds !== null
        ? `- Moving time: ${formatDurationShort(activity.movingTimeSeconds)}`
        : null,
      activity.elevationGainMeters !== null
        ? `- Elevation gain: ${formatElevation(activity.elevationGainMeters, ctx.units)}`
        : null,
      activityPaceText(activity, ctx.units)
        ? `- Pace / speed: ${activityPaceText(activity, ctx.units)}`
        : null,
      secondary
        ? `- ${secondary.label}: ${secondary.value}`
        : null,
      activity.averageHeartRate !== null
        ? `- Average heart rate: ${Math.round(activity.averageHeartRate)} bpm`
        : null,
      activity.averageWatts !== null
        ? `- Average power: ${Math.round(activity.averageWatts)} W`
        : null,
      activity.trainingLoad !== null
        ? `- Training load: ${Math.round(activity.trainingLoad)}`
        : null,
      activity.limited
        ? "- Note: intervals.icu limits the data for this activity (Strava source)."
        : null,
    ].filter(Boolean);
    return lines.join("\n");
  },
};

const getPlannedEvents: LocalAiTool = {
  name: "get_planned_events",
  description:
    "List upcoming planned workouts, notes, and races on the athlete's calendar for the next N days.",
  parameters: {
    type: "object",
    properties: {
      days_ahead: {
        type: "integer",
        minimum: 1,
        maximum: MAX_EVENTS_DAYS,
        description: `How many days ahead to look (default ${DEFAULT_EVENTS_DAYS}, max ${MAX_EVENTS_DAYS}).`,
      },
    },
    additionalProperties: false,
  },
  label: (args) => describeToolCall("get_planned_events", args),
  async execute(args, ctx) {
    const days =
      argNumber(args, "days_ahead", {
        min: 1,
        max: MAX_EVENTS_DAYS,
        fallback: DEFAULT_EVENTS_DAYS,
        integer: true,
      }) ?? DEFAULT_EVENTS_DAYS;
    const to = addDays(ctx.today, days);
    const events = await fetchEvents(ctx, ctx.today, to);
    if (events.length === 0) {
      return `No planned events from ${ctx.today} to ${to}.`;
    }
    const sorted = [...events].sort((a, b) =>
      (a.startDateLocal ?? "").localeCompare(b.startDateLocal ?? ""),
    );
    const lines = [
      `Planned events from ${ctx.today} to ${to} (${sorted.length}, units: ${ctx.units}):`,
    ];
    for (const event of sorted) {
      const day = event.startDateLocal?.slice(0, 10) ?? "unknown date";
      const parts = [
        `${day}:`,
        event.category,
        `"${event.name.replace(/\s+/g, " ").trim().slice(0, 100)}"`,
        event.type,
        event.plannedTimeSeconds !== null
          ? formatDurationShort(event.plannedTimeSeconds)
          : null,
        event.plannedDistanceMeters !== null
          ? formatDistanceShort(event.plannedDistanceMeters, ctx.units)
          : null,
        event.plannedLoad !== null
          ? `load ${Math.round(event.plannedLoad)}`
          : null,
      ].filter(Boolean);
      lines.push(`- ${parts.join(" ")}`);
    }
    return lines.join("\n");
  },
};

const getWellness: LocalAiTool = {
  name: "get_wellness",
  description:
    "Get recent wellness readings: resting heart rate, HRV, sleep time and score, steps, readiness, and fitness/fatigue/form.",
  parameters: {
    type: "object",
    properties: {
      days: {
        type: "integer",
        minimum: 1,
        maximum: MAX_WELLNESS_DAYS,
        description: `How many days back to look (default ${DEFAULT_WELLNESS_DAYS}, max ${MAX_WELLNESS_DAYS}).`,
      },
    },
    additionalProperties: false,
  },
  label: (args) => describeToolCall("get_wellness", args),
  async execute(args, ctx) {
    const days =
      argNumber(args, "days", {
        min: 1,
        max: MAX_WELLNESS_DAYS,
        fallback: DEFAULT_WELLNESS_DAYS,
        integer: true,
      }) ?? DEFAULT_WELLNESS_DAYS;
    const from = addDays(ctx.today, -(days - 1));
    const wellness = await fetchWellness(ctx, from, ctx.today);
    const rows = [...wellness]
      .sort((a, b) => b.date.localeCompare(a.date))
      .map(describeWellnessDay)
      .filter(Boolean);
    if (rows.length === 0) {
      return `No wellness readings from ${from} to ${ctx.today}.`;
    }
    return [
      `Wellness from ${from} to ${ctx.today} (newest first):`,
      ...rows,
    ].join("\n");
  },
};

const getZones: LocalAiTool = {
  name: "get_zones",
  description:
    "Get the athlete's training zones and thresholds from intervals.icu sport settings: FTP, LTHR, max heart rate, threshold pace, and heart-rate, power, and pace zones. Optionally filter by sport.",
  parameters: {
    type: "object",
    properties: {
      sport: {
        type: "string",
        description:
          "Optional sport filter, such as run, ride, swim, or a sport label like Run or Cycling.",
      },
    },
    additionalProperties: false,
  },
  label: (args) => describeToolCall("get_zones", args),
  async execute(args, ctx) {
    const sport = argText(args, "sport", 40)?.toLowerCase() ?? null;
    const groups = await fetchSportSettings(ctx);
    if (groups.length === 0) {
      return "No training zones found in intervals.icu sport settings.";
    }
    const matched = sport
      ? groups.filter((group) => {
          if (group.label.toLowerCase().includes(sport)) return true;
          if (
            group.types.some(
              (type) =>
                type.toLowerCase() === sport ||
                getSportGroup(type) === sport,
            )
          ) {
            return true;
          }
          return group.types.some((type) => type.toLowerCase().includes(sport));
        })
      : groups;
    if (matched.length === 0) {
      return `No zones found for "${sport}". Available sport groups: ${groups
        .map((group) => group.label)
        .join(", ")}.`;
    }
    const sections = matched.map((group) => describeZoneGroup(group, ctx.units));
    return [`Training zones from intervals.icu (units: ${ctx.units}):`, ...sections].join(
      "\n\n",
    );
  },
};

const RACE_TARGET_IDS = RACE_TARGETS.map((target) => target.id);

function readDurationSeconds(value: unknown): number | null {
  const numeric = readNumber(value);
  if (numeric !== null) return numeric > 0 ? numeric : null;
  if (typeof value !== "string") return null;
  const parts = value.trim().split(":").map(Number);
  if (parts.some((part) => !Number.isFinite(part) || part < 0)) return null;
  if (parts.length === 2) {
    const [minutes, seconds] = parts as [number, number];
    if (seconds >= 60) return null;
    const total = minutes * 60 + seconds;
    return total > 0 ? total : null;
  }
  if (parts.length === 3) {
    const [hours, minutes, seconds] = parts as [number, number, number];
    if (seconds >= 60 || minutes >= 60) return null;
    const total = hours * 3600 + minutes * 60 + seconds;
    return total > 0 ? total : null;
  }
  return null;
}

const predictRaceTimes: LocalAiTool = {
  name: "predict_race_times",
  description:
    "Predict equivalent race times (5K, 10K, half marathon, marathon) from a recent effort distance and time using the Riegel formula. Returns predicted times and paces per km and per mile.",
  parameters: {
    type: "object",
    properties: {
      distance_meters: {
        type: "number",
        description: "Distance of the known effort in meters (alternative to distance_km or distance_mi).",
      },
      distance_km: {
        type: "number",
        description: "Distance of the known effort in kilometers.",
      },
      distance_mi: {
        type: "number",
        description: "Distance of the known effort in miles.",
      },
      time_seconds: {
        type: "number",
        description: "Time of the known effort in seconds (or use time as h:mm:ss or mm:ss).",
      },
      time: {
        type: "string",
        description: "Time of the known effort as h:mm:ss or mm:ss.",
      },
      targets: {
        type: "array",
        items: { type: "string", enum: RACE_TARGET_IDS },
        description: "Optional list of target distances to predict: 5k, 10k, half, marathon.",
      },
    },
    additionalProperties: false,
  },
  label: (args) => describeToolCall("predict_race_times", args),
  async execute(args) {
    let meters = readNumber(args.distance_meters);
    if (meters === null) {
      const km = readNumber(args.distance_km);
      if (km !== null) meters = km * 1000;
    }
    if (meters === null) {
      const miles = readNumber(args.distance_mi);
      if (miles !== null) meters = miles * 1609.344;
    }
    if (meters === null || meters <= 0 || meters > 500_000) {
      throw new Error("Provide a positive effort distance (distance_meters, distance_km, or distance_mi).");
    }
    const seconds =
      readDurationSeconds(args.time_seconds) ?? readDurationSeconds(args.time);
    if (seconds === null || seconds > 200_000) {
      throw new Error("Provide a positive effort time (time_seconds or time like 45:00).");
    }

    const requested = Array.isArray(args.targets)
      ? args.targets.filter(
          (value): value is RaceTargetId =>
            typeof value === "string" &&
            (RACE_TARGET_IDS as string[]).includes(value),
        )
      : [];
    const targets =
      requested.length > 0
        ? RACE_TARGETS.filter((target) => requested.includes(target.id))
        : RACE_TARGETS;

    const effortPace = formatPace(1000 * (seconds / meters), "metric");
    const effortPaceMiles = formatPace(1000 * (seconds / meters), "imperial");
    const lines = [
      `Known effort: ${formatDistanceShort(meters, "metric")} (${formatDistanceShort(meters, "imperial")}) in ${formatRaceTime(seconds)} (${effortPace}, ${effortPaceMiles}).`,
      "Riegel predictions (exponent 1.06):",
    ];
    for (const target of targets) {
      const predicted = riegelTime(seconds, meters, target.meters);
      const paceKm = formatPace((predicted / target.meters) * 1000, "metric");
      const paceMi = formatPace((predicted / target.meters) * 1000, "imperial");
      lines.push(
        `- ${target.label}: ${formatRaceTime(predicted)} (${paceKm} / ${paceMi})`,
      );
    }
    lines.push(
      "Predictions assume similar training and conditions. They are estimates, not guarantees.",
    );
    return lines.join("\n");
  },
};

const calculateSplits: LocalAiTool = {
  name: "calculate_splits",
  description:
    "Calculate even splits and cumulative times for a distance and finish time. Good for pacing plans (for example 5:00 per km splits for a 42.195 km marathon in 3:30:00).",
  parameters: {
    type: "object",
    properties: {
      distance_meters: {
        type: "number",
        description: "Total distance in meters (a marathon is 42195).",
      },
      time_seconds: {
        type: "number",
        description: "Total finish time in seconds (or use time as h:mm:ss or mm:ss).",
      },
      time: {
        type: "string",
        description: "Total finish time as h:mm:ss or mm:ss.",
      },
      split_meters: {
        type: "number",
        description: "Split length in meters, such as 400, 1000, 1609.344 (1 mile), or 5000. Default 1000.",
      },
    },
    additionalProperties: false,
  },
  label: (args) => describeToolCall("calculate_splits", args),
  async execute(args) {
    const distance = readNumber(args.distance_meters);
    if (distance === null || distance <= 0 || distance > 500_000) {
      throw new Error("Provide a positive distance_meters (for example 10000 for 10 km).");
    }
    const seconds =
      readDurationSeconds(args.time_seconds) ?? readDurationSeconds(args.time);
    if (seconds === null || seconds > 200_000) {
      throw new Error("Provide a positive time_seconds or time like 45:00.");
    }
    const splitMeters = readNumber(args.split_meters) ?? 1000;
    if (splitMeters <= 0 || splitMeters > distance * 2) {
      throw new Error("split_meters must be positive and no longer than the total distance.");
    }
    const rows = buildSplits(distance, seconds, splitMeters);
    if (rows.length === 0) {
      throw new Error("Could not build splits for those values.");
    }
    const lines = [
      `Distance ${formatDistanceShort(distance, "metric")} in ${formatRaceTime(seconds)}. Even pace: ${formatPace((seconds / distance) * 1000, "metric")} (${formatPace((seconds / distance) * 1000, "imperial")}). Split length: ${formatDistanceShort(splitMeters, "metric")} (${rows.length} splits).`,
    ];
    for (const row of rows.slice(0, MAX_SPLIT_ROWS_IN_RESULT)) {
      lines.push(
        `- ${row.isPartial ? "Final partial" : `Split ${row.index}`}: ${formatDistanceShort(row.distanceMeters, "metric")} in ${formatRaceTime(row.splitSeconds)}, cumulative ${formatRaceTime(row.elapsedSeconds)}`,
      );
    }
    if (rows.length > MAX_SPLIT_ROWS_IN_RESULT) {
      lines.push(
        `(${rows.length - MAX_SPLIT_ROWS_IN_RESULT} more splits were not shown. All splits follow the same even pace.)`,
      );
    }
    return lines.join("\n");
  },
};

const LOAD_ANALYSIS_MIN_DAYS = 14;
const LOAD_ANALYSIS_MAX_DAYS = 56;
const LOAD_ANALYSIS_DEFAULT_DAYS = 28;

const analyzeTrainingLoad: LocalAiTool = {
  name: "analyze_training_load",
  description:
    "Analyze training load: acute (7-day) vs chronic (28-day) load, acute:chronic workload ratio (ACWR), ramp risk, training monotony and strain, weekly load totals, and recent fitness/fatigue/form. Use this for questions about overtraining, load spikes, or whether training is safe.",
  parameters: {
    type: "object",
    properties: {
      days: {
        type: "integer",
        minimum: LOAD_ANALYSIS_MIN_DAYS,
        maximum: LOAD_ANALYSIS_MAX_DAYS,
        description: `How many days of weekly totals to show (default ${LOAD_ANALYSIS_DEFAULT_DAYS}, max ${LOAD_ANALYSIS_MAX_DAYS}). The 28-day chronic window is always used.`,
      },
    },
    additionalProperties: false,
  },
  label: (args) => describeToolCall("analyze_training_load", args),
  async execute(args, ctx) {
    const days =
      argNumber(args, "days", {
        min: LOAD_ANALYSIS_MIN_DAYS,
        max: LOAD_ANALYSIS_MAX_DAYS,
        fallback: LOAD_ANALYSIS_DEFAULT_DAYS,
        integer: true,
      }) ?? LOAD_ANALYSIS_DEFAULT_DAYS;
    const lookback = Math.max(days, 28);
    const from = addDays(ctx.today, -(lookback - 1));
    const [activities, wellness] = await Promise.all([
      fetchActivities(ctx, from, ctx.today),
      fetchWellness(ctx, addDays(ctx.today, -13), ctx.today).catch(() => []),
    ]);

    // Daily training load map for the 28-day chronic window.
    const chronicFrom = addDays(ctx.today, -27);
    const daily = new Map<string, number>();
    for (const activity of activities) {
      const day = getActivityDateKey(activity);
      if (!day || day < chronicFrom || day > ctx.today) continue;
      const load = activity.trainingLoad ?? 0;
      if (load <= 0) continue;
      daily.set(day, (daily.get(day) ?? 0) + load);
    }

    const windowLoad = (start: DateKey, end: DateKey): number => {
      let total = 0;
      for (const [day, load] of daily) {
        if (day >= start && day <= end) total += load;
      }
      return total;
    };

    const acuteFrom = addDays(ctx.today, -6);
    const acute = windowLoad(acuteFrom, ctx.today);
    const chronicTotal = windowLoad(chronicFrom, ctx.today);
    const chronicWeekly = chronicTotal / 4;
    const acwr = chronicWeekly > 0 ? acute / chronicWeekly : null;
    const rampPct =
      chronicWeekly > 0 ? ((acute - chronicWeekly) / chronicWeekly) * 100 : null;

    // Training monotony and strain over the last 7 days.
    const sevenDayLoads: number[] = [];
    for (let offset = 6; offset >= 0; offset -= 1) {
      sevenDayLoads.push(daily.get(addDays(ctx.today, -offset)) ?? 0);
    }
    const mean = acute / 7;
    const variance =
      sevenDayLoads.reduce((sum, value) => sum + (value - mean) ** 2, 0) / 7;
    const stdDev = Math.sqrt(variance);
    const monotony = stdDev > 0 ? mean / stdDev : null;
    const strain = monotony !== null ? acute * monotony : null;

    const lines: string[] = [];
    lines.push(`Training load analysis for ${ctx.today} (units: ${ctx.units}).`);
    lines.push(
      `- Acute load (last 7 days): ${Math.round(acute)}\n- Chronic load (28-day weekly average): ${Math.round(chronicWeekly)}`,
    );
    if (acwr !== null) {
      lines.push(
        `- Acute:chronic ratio (ACWR): ${acwr.toFixed(2)}${rampPct !== null ? ` (${signed1(rampPct)}% vs your 4-week average)` : ""}`,
      );
    } else {
      lines.push("- ACWR: not enough recent load data.");
    }
    if (monotony !== null) {
      lines.push(
        `- Training monotony (7 days): ${monotony.toFixed(2)}${
          strain !== null ? `; strain ${Math.round(strain)}` : ""
        }`,
      );
    }

    lines.push("Weekly load totals (rolling 7-day windows, newest first):");
    const weekCount = Math.ceil(days / 7);
    for (let index = 0; index < weekCount; index += 1) {
      const to = addDays(ctx.today, -7 * index);
      const weekFrom = addDays(to, -6);
      let total = 0;
      let sessions = 0;
      for (const activity of activities) {
        const day = getActivityDateKey(activity);
        if (!day || day < weekFrom || day > to) continue;
        sessions += 1;
        total += activity.trainingLoad ?? 0;
      }
      lines.push(
        `- ${weekFrom} to ${to}: load ${Math.round(total)}, ${sessions} ${
          sessions === 1 ? "session" : "sessions"
        }`,
      );
    }

    const latest = [...wellness].sort((a, b) => b.date.localeCompare(a.date))[0];
    if (latest) {
      const form =
        latest.ctl !== null && latest.atl !== null
          ? latest.ctl - latest.atl
          : null;
      const parts = [
        latest.ctl !== null ? `fitness (CTL) ${fixed1(latest.ctl)}` : null,
        latest.atl !== null ? `fatigue (ATL) ${fixed1(latest.atl)}` : null,
        form !== null ? `form (TSB) ${signed1(form)}` : null,
        latest.hrv !== null ? `HRV ${Math.round(latest.hrv)} ms` : null,
        latest.restingHeartRate !== null
          ? `resting HR ${Math.round(latest.restingHeartRate)} bpm`
          : null,
      ].filter(Boolean);
      if (parts.length > 0) {
        lines.push(`Latest fitness and recovery (${latest.date}): ${parts.join(", ")}.`);
      }
      if (form !== null && form < -20) {
        lines.push(
          `Signal: form is ${signed1(form)}. Fatigue is high. Favor easy work, sleep, and recovery.`,
        );
      }
    }

    const signals: string[] = [];
    if (acwr !== null) {
      if (acwr > 1.5) {
        signals.push(
          `ACWR ${acwr.toFixed(2)} is above 1.5. Load jumped sharply; injury risk is higher. Keep the next few days easy or rest.`,
        );
      } else if (acwr > 1.3) {
        signals.push(
          `ACWR ${acwr.toFixed(2)} is in the caution zone (1.3 to 1.5). Hold volume steady this week.`,
        );
      } else if (acwr < 0.8) {
        signals.push(
          `ACWR ${acwr.toFixed(2)} is below 0.8. Load is well under your recent base; fine for recovery, but rebuild gradually.`,
        );
      } else {
        signals.push(`ACWR ${acwr.toFixed(2)} is in the steady range (0.8 to 1.3).`);
      }
    }
    if (monotony !== null && monotony > 2) {
      signals.push(
        `Monotony is high (${monotony.toFixed(2)}). Training is very uniform; vary hard and easy days.`,
      );
    }
    if (signals.length > 0) {
      lines.push("Interpretation:");
      for (const signal of signals) lines.push(`- ${signal}`);
    }
    lines.push(
      "ACWR, monotony, and strain are training-load guides, not medical advice.",
    );
    return lines.join("\n");
  },
};

const PERSONAL_BEST_MIN_DAYS = 30;
const PERSONAL_BEST_MAX_DAYS = 365;
const PERSONAL_BEST_DEFAULT_DAYS = 180;

const getPersonalBests: LocalAiTool = {
  name: "get_personal_bests",
  description:
    "Find the athlete's best performances in a date range: longest distance, longest time, biggest single-session load, fastest average running pace over 5 km and 10 km, highest average power, and the biggest training week. Optionally filter by sport.",
  parameters: {
    type: "object",
    properties: {
      days: {
        type: "integer",
        minimum: PERSONAL_BEST_MIN_DAYS,
        maximum: PERSONAL_BEST_MAX_DAYS,
        description: `How many days back to search (default ${PERSONAL_BEST_DEFAULT_DAYS}, max ${PERSONAL_BEST_MAX_DAYS}).`,
      },
      sport: {
        type: "string",
        description:
          "Optional sport filter: run, ride, swim, strength, walk, or other.",
      },
    },
    additionalProperties: false,
  },
  label: (args) => describeToolCall("get_personal_bests", args),
  async execute(args, ctx) {
    const days =
      argNumber(args, "days", {
        min: PERSONAL_BEST_MIN_DAYS,
        max: PERSONAL_BEST_MAX_DAYS,
        fallback: PERSONAL_BEST_DEFAULT_DAYS,
        integer: true,
      }) ?? PERSONAL_BEST_DEFAULT_DAYS;
    const sport = argText(args, "sport", 30)?.toLowerCase() ?? null;
    const from = addDays(ctx.today, -(days - 1));
    const activities = sortedActivities(await fetchActivities(ctx, from, ctx.today));
    const filtered = activities.filter((activity) => {
      if (!sport) return true;
      const group = getSportGroup(activity.type);
      const type = (activity.type ?? "").toLowerCase();
      return group === sport || type === sport || type.includes(sport);
    });
    if (filtered.length === 0) {
      return `No activities found from ${from} to ${ctx.today}${
        sport ? ` for ${sport}` : ""
      }.`;
    }

    const dayOf = (activity: ActivitySummary): string =>
      getActivityDateKey(activity) ?? "unknown date";
    const nameOf = (activity: ActivitySummary): string =>
      `"${activity.name.replace(/\s+/g, " ").trim().slice(0, 80)}" on ${dayOf(activity)}`;

    const lines = [
      `Personal bests from ${from} to ${ctx.today} (${filtered.length} activities, units: ${ctx.units}):`,
    ];

    const longest = [...filtered]
      .filter((activity) => (activity.distanceMeters ?? 0) > 0)
      .sort((a, b) => (b.distanceMeters ?? 0) - (a.distanceMeters ?? 0))[0];
    if (longest) {
      lines.push(
        `- Longest distance: ${formatDistanceShort(longest.distanceMeters ?? 0, ctx.units)} (${nameOf(longest)})`,
      );
    }

    const longestTime = [...filtered]
      .filter((activity) => (activity.movingTimeSeconds ?? 0) > 0)
      .sort(
        (a, b) => (b.movingTimeSeconds ?? 0) - (a.movingTimeSeconds ?? 0),
      )[0];
    if (longestTime) {
      lines.push(
        `- Longest session: ${formatDurationShort(longestTime.movingTimeSeconds ?? 0)} (${nameOf(longestTime)})`,
      );
    }

    const biggestLoad = [...filtered]
      .filter((activity) => (activity.trainingLoad ?? 0) > 0)
      .sort((a, b) => (b.trainingLoad ?? 0) - (a.trainingLoad ?? 0))[0];
    if (biggestLoad) {
      lines.push(
        `- Highest session load: ${Math.round(biggestLoad.trainingLoad ?? 0)} (${nameOf(biggestLoad)})`,
      );
    }

    const runLike = filtered.filter((activity) => {
      const group = getSportGroup(activity.type);
      return group === "run" || group === "walk";
    });
    for (const [label, minMeters] of [
      ["5 km", 5000],
      ["10 km", 10000],
    ] as const) {
      const best = runLike
        .filter(
          (activity) =>
            (activity.distanceMeters ?? 0) >= minMeters &&
            (activity.averageSpeedMps ?? 0) > 0,
        )
        .sort(
          (a, b) => (b.averageSpeedMps ?? 0) - (a.averageSpeedMps ?? 0),
        )[0];
      if (best?.averageSpeedMps) {
        lines.push(
          `- Fastest average pace over ${label}: ${formatPace(1000 / best.averageSpeedMps, ctx.units)} (${formatDistanceShort(best.distanceMeters ?? 0, ctx.units)}, ${nameOf(best)})`,
        );
      }
    }

    const bestPower = [...filtered]
      .filter((activity) => (activity.averageWatts ?? 0) > 0)
      .sort((a, b) => (b.averageWatts ?? 0) - (a.averageWatts ?? 0))[0];
    if (bestPower) {
      lines.push(
        `- Highest average power: ${Math.round(bestPower.averageWatts ?? 0)} W (${nameOf(bestPower)})`,
      );
    }

    const weeks = new Map<
      string,
      { meters: number; load: number; sessions: number }
    >();
    for (const activity of filtered) {
      const day = getActivityDateKey(activity);
      if (!day) continue;
      const weekKey = startOfWeekKey(day, 1);
      const entry = weeks.get(weekKey) ?? { meters: 0, load: 0, sessions: 0 };
      entry.meters += activity.distanceMeters ?? 0;
      entry.load += activity.trainingLoad ?? 0;
      entry.sessions += 1;
      weeks.set(weekKey, entry);
    }
    const bestWeek = [...weeks.entries()].sort(
      (a, b) => b[1].load - a[1].load || b[1].meters - a[1].meters,
    )[0];
    if (bestWeek) {
      const [weekKey, entry] = bestWeek;
      const weekParts = [
        entry.meters > 0
          ? formatDistanceShort(entry.meters, ctx.units)
          : null,
        entry.load > 0 ? `load ${Math.round(entry.load)}` : null,
        `${entry.sessions} ${entry.sessions === 1 ? "session" : "sessions"}`,
      ].filter(Boolean);
      lines.push(
        `- Biggest training week: week of ${weekKey} with ${weekParts.join(", ")}`,
      );
    }

    lines.push(
      "These are average-speed and summary bests, not official race results.",
    );
    return lines.join("\n");
  },
};

export const LOCAL_AI_TOOLS: readonly LocalAiTool[] = [
  getTrainingOverview,
  getRecentActivities,
  getActivityDetail,
  getPlannedEvents,
  getWellness,
  getZones,
  predictRaceTimes,
  calculateSplits,
  analyzeTrainingLoad,
  getPersonalBests,
];

const LOCAL_TOOL_BY_NAME = new Map(
  LOCAL_AI_TOOLS.map((tool) => [tool.name, tool]),
);

export function findLocalAiTool(name: string): LocalAiTool | null {
  return LOCAL_TOOL_BY_NAME.get(name) ?? null;
}

/** Built-in tools need an intervals.icu connection and a real (non-demo) session. */
export function localToolsForSession(
  session: SessionPayload,
): readonly LocalAiTool[] {
  if (session.demo) return [];
  if (!session.apiKey || !session.athleteId) return [];
  return LOCAL_AI_TOOLS;
}
