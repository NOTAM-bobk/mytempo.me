import { z } from "zod";
import {
  getActivityDateKey,
  getEventCoveredDays,
  getEventLastDay,
  getEventStartKey,
} from "@/lib/calendar";
import {
  addDays,
  addMonthsToKey,
  dateKeyFromDateTime,
  diffDays,
  isValidDateKey,
  MAX_DATE_KEY,
  MIN_DATE_KEY,
  startOfWeekKey,
  weekdayOfKey,
  type DateKey,
} from "@/lib/date-keys";
import type {
  ActivitySummary,
  CalendarEventSummary,
} from "@/lib/intervals/types";
import { getSportGroup } from "@/lib/sports";
import {
  displayDistanceToMeters,
  metersToDisplayDistance,
  type UnitSystem,
} from "@/lib/units";

/* -------------------------------------------------------------------------- */
/* Event categories and display helpers                                       */
/* -------------------------------------------------------------------------- */

export const WRITABLE_EVENT_CATEGORIES = [
  "WORKOUT",
  "RACE_A",
  "RACE_B",
  "RACE_C",
  "TARGET",
  "PLAN",
  "HOLIDAY",
  "SICK",
  "INJURED",
  "NOTE",
] as const;

export type PlannedEventCategory = (typeof WRITABLE_EVENT_CATEGORIES)[number];

export const EVENT_CATEGORY_OPTIONS: readonly {
  value: PlannedEventCategory;
  label: string;
}[] = [
  { value: "WORKOUT", label: "Workout" },
  { value: "RACE_A", label: "Race A" },
  { value: "RACE_B", label: "Race B" },
  { value: "RACE_C", label: "Race C" },
  { value: "TARGET", label: "Goal" },
  { value: "PLAN", label: "Training phase" },
  { value: "HOLIDAY", label: "Holiday" },
  { value: "SICK", label: "Sick" },
  { value: "INJURED", label: "Injured" },
  { value: "NOTE", label: "Note" },
];

/** Many activity types from intervals.icu, shown in the event editor. */
export const EVENT_SPORT_OPTIONS: readonly {
  value: string;
  label: string;
}[] = [
  { value: "Run", label: "Run" },
  { value: "TrailRun", label: "Trail run" },
  { value: "VirtualRun", label: "Virtual run" },
  { value: "Ride", label: "Ride" },
  { value: "VirtualRide", label: "Virtual ride" },
  { value: "GravelRide", label: "Gravel ride" },
  { value: "MountainBikeRide", label: "Mountain bike ride" },
  { value: "EMountainBikeRide", label: "E-mountain bike ride" },
  { value: "EBikeRide", label: "E-bike ride" },
  { value: "TrackRide", label: "Track ride" },
  { value: "Handcycle", label: "Handcycle" },
  { value: "Velomobile", label: "Velomobile" },
  { value: "Swim", label: "Swim" },
  { value: "Rowing", label: "Rowing" },
  { value: "VirtualRow", label: "Virtual row" },
  { value: "Kayaking", label: "Kayaking" },
  { value: "Canoeing", label: "Canoeing" },
  { value: "StandUpPaddling", label: "Stand-up paddling" },
  { value: "Surfing", label: "Surfing" },
  { value: "Windsurf", label: "Windsurf" },
  { value: "Kitesurf", label: "Kitesurf" },
  { value: "Sail", label: "Sail" },
  { value: "WeightTraining", label: "Strength" },
  { value: "HighIntensityIntervalTraining", label: "HIIT" },
  { value: "CrossFit", label: "CrossFit" },
  { value: "Workout", label: "Workout" },
  { value: "Yoga", label: "Yoga" },
  { value: "Pilates", label: "Pilates" },
  { value: "Elliptical", label: "Elliptical" },
  { value: "StairStepper", label: "Stair stepper" },
  { value: "Hike", label: "Hike" },
  { value: "Walk", label: "Walk" },
  { value: "Golf", label: "Golf" },
  { value: "Tennis", label: "Tennis" },
  { value: "TableTennis", label: "Table tennis" },
  { value: "Badminton", label: "Badminton" },
  { value: "Squash", label: "Squash" },
  { value: "Racquetball", label: "Racquetball" },
  { value: "Pickleball", label: "Pickleball" },
  { value: "Soccer", label: "Soccer" },
  { value: "Cricket", label: "Cricket" },
  { value: "RockClimbing", label: "Rock climbing" },
  { value: "IceSkate", label: "Ice skate" },
  { value: "InlineSkate", label: "Inline skate" },
  { value: "RollerSki", label: "Roller ski" },
  { value: "NordicSki", label: "Nordic ski" },
  { value: "AlpineSki", label: "Alpine ski" },
  { value: "BackcountrySki", label: "Backcountry ski" },
  { value: "Snowboard", label: "Snowboard" },
  { value: "Snowshoe", label: "Snowshoe" },
  { value: "Skateboard", label: "Skateboard" },
  { value: "Wheelchair", label: "Wheelchair" },
  { value: "Other", label: "Other" },
];

const EVENT_MARKER_CATEGORIES: readonly string[] = [
  "NOTE",
  "HOLIDAY",
  "SICK",
  "INJURED",
];

/** Notes and calendar markers have no sport or target values. */
export function isMarkerEventCategory(category: string): boolean {
  return EVENT_MARKER_CATEGORIES.includes(category);
}

export function eventCategorySupportsSport(category: string): boolean {
  return !isMarkerEventCategory(category);
}

export function eventCategorySupportsTargets(category: string): boolean {
  return !isMarkerEventCategory(category);
}

export function eventCategorySupportsEndDate(category: string): boolean {
  return (
    category.startsWith("RACE_") ||
    category === "PLAN" ||
    category === "NOTE" ||
    category === "HOLIDAY" ||
    category === "SICK" ||
    category === "INJURED"
  );
}

export const EVENT_REPEAT_OPTIONS = [
  { value: "none", label: "Does not repeat" },
  { value: "daily", label: "Daily" },
  { value: "weekly", label: "Weekly" },
  { value: "biweekly", label: "Every 2 weeks" },
  { value: "monthly", label: "Monthly" },
] as const;

export type EventRepeatFrequency =
  (typeof EVENT_REPEAT_OPTIONS)[number]["value"];

/** The calendar API allows 30 writes a minute, so one repeat adds at most 20 events. */
export const MAX_REPEAT_EVENTS = 20;

/** Weekday choices for repeat scheduling, in Monday-first order. */
export const WEEKDAY_REPEAT_OPTIONS = [
  { value: 1, label: "Mon" },
  { value: 2, label: "Tue" },
  { value: 3, label: "Wed" },
  { value: 4, label: "Thu" },
  { value: 5, label: "Fri" },
  { value: 6, label: "Sat" },
  { value: 0, label: "Sun" },
] as const;

export function isWritableEventCategory(
  category: string,
): category is PlannedEventCategory {
  return (WRITABLE_EVENT_CATEGORIES as readonly string[]).includes(category);
}

export function getEventCategoryLabel(category: string): string {
  const option = EVENT_CATEGORY_OPTIONS.find(
    (item) => item.value === category,
  );
  if (option) return option.label;
  if (category === "GOAL") return "Goal";
  if (category === "NOTE") return "Note";
  if (category === "TODOIST") return "Todoist task";
  if (category === "GOOGLE_TASK") return "Google Task";
  if (category === "GOOGLE_CALENDAR") return "Google Calendar";
  if (category.startsWith("RACE")) return "Race";
  return category
    .toLowerCase()
    .split("_")
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

export function getEventSportOptions(currentType?: string | null) {
  const options: { value: string; label: string }[] = [
    ...EVENT_SPORT_OPTIONS,
  ];
  const trimmed = currentType?.trim();
  if (trimmed && !options.some((option) => option.value === trimmed)) {
    options.push({ value: trimmed, label: trimmed });
  }
  return options;
}

export function isComplianceEvent(event: CalendarEventSummary): boolean {
  return event.category === "WORKOUT" || event.category.startsWith("RACE_");
}

/** True when Splitline can edit, delete, or drag this event. */
export function isManageableEvent(event: CalendarEventSummary): boolean {
  return event.canEdit !== false && isWritableEventCategory(event.category);
}

/**
 * Start date and 24-hour time for an event. Date-only and midnight values are
 * treated as all-day, matching how intervals.icu writes all-day events.
 */
export function getEventStartParts(
  value: string | null | undefined,
): { date: DateKey; time: string | null } | null {
  const date = dateKeyFromDateTime(value);
  if (!date) return null;
  const match = /^\d{4}-\d{2}-\d{2}[T ](\d{2}):(\d{2})/.exec(
    value?.trim() ?? "",
  );
  if (!match) return { date, time: null };
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (!Number.isFinite(hours) || hours > 23 || minutes > 59) {
    return { date, time: null };
  }
  const time = `${match[1]}:${match[2]}`;
  return { date, time: time === "00:00" ? null : time };
}

/* -------------------------------------------------------------------------- */
/* Compliance                                                                 */
/* -------------------------------------------------------------------------- */

export type ComplianceState = "done" | "partial" | "missed" | "upcoming";

export type ComplianceBasis =
  | "paired"
  | "load"
  | "time"
  | "distance"
  | "activity";

export type EventCompliance = {
  state: ComplianceState;
  /** Whole percentage when a target or paired compliance exists. */
  percent: number | null;
  basis: ComplianceBasis | null;
};

export const COMPLIANCE_DONE_THRESHOLD = 80;
export const COMPLIANCE_PARTIAL_THRESHOLD = 50;

export function classifyCompliancePercent(percent: number): ComplianceState {
  if (percent >= COMPLIANCE_DONE_THRESHOLD) return "done";
  if (percent >= COMPLIANCE_PARTIAL_THRESHOLD) return "partial";
  return "missed";
}

export function getComplianceLabel(
  state: ComplianceState,
  isNote = false,
): string {
  if (state === "done") return "Done";
  if (state === "partial") return "Partial";
  if (state === "missed") return "Missed";
  return isNote ? "Note" : "Planned";
}

export function getComplianceBasisLabel(basis: ComplianceBasis | null): string {
  switch (basis) {
    case "paired":
      return "from intervals.icu";
    case "load":
      return "of planned load";
    case "time":
      return "of planned time";
    case "distance":
      return "of planned distance";
    case "activity":
      return "matched to an activity";
    default:
      return "";
  }
}

/** Short explanation for the day sheet, e.g. "106% of planned load". */
export function getComplianceDetail(compliance: EventCompliance): string {
  if (compliance.state === "upcoming") {
    return "No matching activity yet.";
  }
  if (compliance.state === "missed" && compliance.basis === null) {
    return "No matching activity found.";
  }
  if (compliance.percent !== null && compliance.basis) {
    return `${compliance.percent}% ${getComplianceBasisLabel(compliance.basis)}`;
  }
  if (compliance.basis === "activity") return "Matched to an activity.";
  if (compliance.basis === "paired") return "Marked done in intervals.icu.";
  if (compliance.percent !== null) return `${compliance.percent}% of plan`;
  return "";
}

function numericOrNull(value: number | null | undefined): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function sumAvailable(
  activities: readonly ActivitySummary[],
  pick: (activity: ActivitySummary) => number | null | undefined,
): number | null {
  let total = 0;
  let found = false;
  for (const activity of activities) {
    const value = numericOrNull(pick(activity));
    if (value === null) continue;
    total += value;
    found = true;
  }
  return found ? total : null;
}

function complianceFromRatio(
  planned: number,
  actual: number,
  basis: ComplianceBasis,
): EventCompliance {
  const ratio = planned > 0 ? (actual / planned) * 100 : 0;
  return {
    state: classifyCompliancePercent(ratio),
    percent: Math.round(ratio),
    basis,
  };
}

/**
 * Work out done/partial/missed for one event from its linked activities.
 * When intervals.icu paired an activity and returned a compliance value, use
 * that value. Otherwise compare paired activities against the planned load,
 * then time, then distance.
 */
function computeEventCompliance(
  event: CalendarEventSummary,
  linked: readonly ActivitySummary[],
  todayKey: DateKey,
): EventCompliance {
  const start = getEventStartKey(event);
  const last = getEventLastDay(event);
  if (!start || !last) return { state: "upcoming", percent: null, basis: null };

  const plannedLoad =
    event.plannedLoad !== null && event.plannedLoad > 0
      ? event.plannedLoad
      : null;
  const plannedTime =
    event.plannedTimeSeconds !== null && event.plannedTimeSeconds > 0
      ? event.plannedTimeSeconds
      : null;
  const plannedDistance =
    event.plannedDistanceMeters !== null && event.plannedDistanceMeters > 0
      ? event.plannedDistanceMeters
      : null;
  const hasTargets = Boolean(plannedLoad || plannedTime || plannedDistance);

  if (linked.length === 0) {
    if (todayKey > last) {
      return { state: "missed", percent: hasTargets ? 0 : null, basis: null };
    }
    return { state: "upcoming", percent: null, basis: null };
  }

  const pairedWithCompliance = linked.find(
    (activity) =>
      activity.pairedEventId === event.id &&
      numericOrNull(activity.compliance) !== null,
  );
  const apiCompliance = pairedWithCompliance
    ? numericOrNull(pairedWithCompliance.compliance)
    : null;
  if (apiCompliance !== null) {
    // A negative value means the athlete chose to ignore compliance in
    // intervals.icu. The session is still complete.
    if (apiCompliance < 0) {
      return { state: "done", percent: null, basis: "paired" };
    }
    return {
      state: classifyCompliancePercent(apiCompliance),
      percent: Math.round(apiCompliance),
      basis: "paired",
    };
  }

  if (plannedLoad !== null) {
    const actual = sumAvailable(linked, (activity) => activity.trainingLoad);
    if (actual !== null) return complianceFromRatio(plannedLoad, actual, "load");
  }
  if (plannedTime !== null) {
    const actual = sumAvailable(
      linked,
      (activity) => activity.movingTimeSeconds,
    );
    if (actual !== null) return complianceFromRatio(plannedTime, actual, "time");
  }
  if (plannedDistance !== null) {
    const actual = sumAvailable(linked, (activity) => activity.distanceMeters);
    if (actual !== null) {
      return complianceFromRatio(plannedDistance, actual, "distance");
    }
  }

  return { state: "done", percent: null, basis: "activity" };
}

/** Relative difference to the event targets, using the same load → time → distance priority as compliance. */
function targetDifference(
  event: CalendarEventSummary,
  activity: ActivitySummary,
): number {
  const load = numericOrNull(activity.trainingLoad);
  if (
    event.plannedLoad !== null &&
    event.plannedLoad > 0 &&
    load !== null
  ) {
    return Math.abs(load - event.plannedLoad) / event.plannedLoad;
  }
  const time = numericOrNull(activity.movingTimeSeconds);
  if (
    event.plannedTimeSeconds !== null &&
    event.plannedTimeSeconds > 0 &&
    time !== null
  ) {
    return (
      Math.abs(time - event.plannedTimeSeconds) / event.plannedTimeSeconds
    );
  }
  const distance = numericOrNull(activity.distanceMeters);
  if (
    event.plannedDistanceMeters !== null &&
    event.plannedDistanceMeters > 0 &&
    distance !== null
  ) {
    return (
      Math.abs(distance - event.plannedDistanceMeters) /
      event.plannedDistanceMeters
    );
  }
  return Infinity;
}

export type ComplianceLink = {
  compliance: EventCompliance;
  /** Activities paired or matched to the event, in assignment order. */
  activities: ActivitySummary[];
};

/**
 * Map every compliance-capable event to its state and matched activities.
 * Explicit intervals.icu pairings win. Remaining activities are assigned once,
 * to the closest same-day, same-sport event, so two events never claim one
 * session.
 */
export function buildComplianceLinks(
  events: readonly CalendarEventSummary[],
  activities: readonly ActivitySummary[],
  todayKey: DateKey,
): Map<string, ComplianceLink> {
  const complianceEvents = events.filter(isComplianceEvent);
  const byId = new Map(complianceEvents.map((event) => [event.id, event]));
  const linked = new Map<string, ActivitySummary[]>();
  const usedActivities = new Set<string>();

  for (const activity of activities) {
    if (activity.limited) continue;
    const pairedId = activity.pairedEventId ?? null;
    if (pairedId && !byId.has(pairedId)) continue;
    if (!pairedId || usedActivities.has(activity.id)) continue;
    const list = linked.get(pairedId) ?? [];
    list.push(activity);
    linked.set(pairedId, list);
    usedActivities.add(activity.id);
  }

  // Score every allowed unpaired event/activity pair, then assign the best
  // pairs first. One activity never counts toward two events.
  const pairs: {
    eventId: string;
    activity: ActivitySummary;
    score: number;
    stamp: string;
  }[] = [];
  for (const event of complianceEvents) {
    if (linked.has(event.id)) continue;
    const start = getEventStartKey(event);
    const last = getEventLastDay(event);
    if (!start || !last) continue;
    const eventGroup = event.type ? getSportGroup(event.type) : null;

    for (const activity of activities) {
      if (activity.limited || usedActivities.has(activity.id)) continue;
      // Respect any upstream pairing, even when the paired event is outside
      // the range currently loaded.
      if (activity.pairedEventId) continue;
      const day = getActivityDateKey(activity);
      if (!day || day < start || day > last) continue;
      if (eventGroup && getSportGroup(activity.type) !== eventGroup) continue;
      pairs.push({
        eventId: event.id,
        activity,
        score: targetDifference(event, activity),
        stamp: activity.startDateLocal ?? activity.startDate ?? "",
      });
    }
  }

  pairs.sort((a, b) => {
    if (a.score !== b.score) return a.score - b.score;
    const byTime = a.stamp.localeCompare(b.stamp);
    if (byTime !== 0) return byTime;
    const byActivity = a.activity.id.localeCompare(b.activity.id);
    if (byActivity !== 0) return byActivity;
    return a.eventId.localeCompare(b.eventId);
  });

  for (const pair of pairs) {
    if (linked.has(pair.eventId) || usedActivities.has(pair.activity.id)) {
      continue;
    }
    linked.set(pair.eventId, [pair.activity]);
    usedActivities.add(pair.activity.id);
  }

  const result = new Map<string, ComplianceLink>();
  for (const event of complianceEvents) {
    const linkedActivities = linked.get(event.id) ?? [];
    result.set(event.id, {
      compliance: computeEventCompliance(event, linkedActivities, todayKey),
      activities: linkedActivities,
    });
  }
  return result;
}

/**
 * Map every compliance-capable event to its state. Explicit intervals.icu
 * pairings win. Remaining activities are assigned once, to the closest
 * same-day, same-sport event, so two events never claim one session.
 */
export function buildComplianceMap(
  events: readonly CalendarEventSummary[],
  activities: readonly ActivitySummary[],
  todayKey: DateKey,
): Map<string, EventCompliance> {
  const result = new Map<string, EventCompliance>();
  for (const [eventId, link] of buildComplianceLinks(
    events,
    activities,
    todayKey,
  )) {
    result.set(eventId, link.compliance);
  }
  return result;
}

/**
 * Drop planned workouts and races that are done. The matching activity stays
 * on the calendar, so the day shows what happened and not the old plan.
 */
export function hideCompletedEvents(
  events: readonly CalendarEventSummary[],
  complianceByEvent: ReadonlyMap<string, EventCompliance>,
): CalendarEventSummary[] {
  return events.filter(
    (event) => complianceByEvent.get(event.id)?.state !== "done",
  );
}

/* -------------------------------------------------------------------------- */
/* Write input validation                                                     */
/* -------------------------------------------------------------------------- */

export type EventWriteInput = {
  category: PlannedEventCategory;
  type: string | null;
  name: string;
  description: string | null;
  /** Local date, or local date-time with seconds for timed events. */
  startDateLocal: string;
  /** Exclusive end in local time, or null for a single-day event. */
  endDateLocal: string | null;
  plannedTimeSeconds: number | null;
  plannedDistanceMeters: number | null;
  plannedLoad: number | null;
};

export type EventRescheduleInput = {
  startDateLocal: string;
  endDateLocal: string | null;
};

const MAX_EVENT_DAYS = 31;
const MAX_TIME_SECONDS = 7 * 86_400;
const MAX_DISTANCE_METERS = 1_000_000;
const MAX_LOAD = 10_000;
const SPORT_PATTERN = /^[A-Za-z][A-Za-z0-9 _-]{0,59}$/;
const LOCAL_DATE_TIME_PATTERN =
  /^(\d{4}-\d{2}-\d{2})[T ](\d{2}):(\d{2})(?::(\d{2}))?$/;

export function normalizeLocalDateTimeValue(value: string): string | null {
  const trimmed = value.trim();
  if (isValidDateKey(trimmed)) {
    if (trimmed < MIN_DATE_KEY || trimmed > MAX_DATE_KEY) return null;
    return trimmed;
  }
  const match = LOCAL_DATE_TIME_PATTERN.exec(trimmed);
  if (!match) return null;
  const date = match[1]!;
  if (!isValidDateKey(date) || date < MIN_DATE_KEY || date > MAX_DATE_KEY) {
    return null;
  }
  const hours = Number(match[2]);
  const minutes = Number(match[3]);
  const seconds = match[4] === undefined ? 0 : Number(match[4]);
  if (hours > 23 || minutes > 59 || seconds > 59) return null;
  return `${date}T${match[2]}:${match[3]}:${String(seconds).padStart(2, "0")}`;
}

function cleanedText(value: string | null): string | null {
  if (value === null) return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function validateStartAndEnd(
  startDateLocal: string,
  endDateLocal: string | null,
  ctx: z.RefinementCtx,
): void {
  const start = normalizeLocalDateTimeValue(startDateLocal);
  if (!start) {
    ctx.addIssue({
      code: "custom",
      path: ["startDateLocal"],
      message: "Enter a valid date and time between 2000 and 2100.",
    });
  }
  if (endDateLocal === null) return;
  const end = normalizeLocalDateTimeValue(endDateLocal);
  if (!end) {
    ctx.addIssue({
      code: "custom",
      path: ["endDateLocal"],
      message: "Enter a valid end date between 2000 and 2100.",
    });
    return;
  }
  if (!start) return;
  const startDay = dateKeyFromDateTime(start);
  const endDay = dateKeyFromDateTime(end);
  if (!startDay || !endDay) return;
  if (endDay <= startDay) {
    ctx.addIssue({
      code: "custom",
      path: ["endDateLocal"],
      message: "End date must be after the start date.",
    });
    return;
  }
  if (diffDays(endDay, startDay) > MAX_EVENT_DAYS) {
    ctx.addIssue({
      code: "custom",
      path: ["endDateLocal"],
      message: `Events can span up to ${MAX_EVENT_DAYS} days.`,
    });
  }
}

const eventWriteBaseSchema = z
  .object({
    category: z.enum(WRITABLE_EVENT_CATEGORIES),
    type: z.string().nullable(),
    name: z.string(),
    description: z.string().nullable(),
    startDateLocal: z.string(),
    endDateLocal: z.string().nullable(),
    plannedTimeSeconds: z.number().int().nullable(),
    plannedDistanceMeters: z.number().nullable(),
    plannedLoad: z.number().int().nullable(),
  })
  .strict();

export const eventWriteSchema = eventWriteBaseSchema
  .superRefine((value, ctx) => {
    const name = value.name.trim();
    if (name.length === 0) {
      ctx.addIssue({
        code: "custom",
        path: ["name"],
        message: "Add a name for this event.",
      });
    } else if (name.length > 160) {
      ctx.addIssue({
        code: "custom",
        path: ["name"],
        message: "Keep the name to 160 characters or fewer.",
      });
    }

    if (value.description !== null && value.description.trim().length > 1000) {
      ctx.addIssue({
        code: "custom",
        path: ["description"],
        message: "Keep the description to 1,000 characters or fewer.",
      });
    }

    const type = cleanedText(value.type);
    if (isMarkerEventCategory(value.category)) {
      if (type !== null) {
        ctx.addIssue({
          code: "custom",
          path: ["type"],
          message: "Notes and calendar markers do not have a sport.",
        });
      }
      if (
        value.plannedTimeSeconds !== null ||
        value.plannedDistanceMeters !== null ||
        value.plannedLoad !== null
      ) {
        ctx.addIssue({
          code: "custom",
          path: ["plannedLoad"],
          message: "Notes and calendar markers do not have target values.",
        });
      }
    } else if (type === null) {
      ctx.addIssue({
        code: "custom",
        path: ["type"],
        message: "Choose a sport.",
      });
    } else if (!SPORT_PATTERN.test(type)) {
      ctx.addIssue({
        code: "custom",
        path: ["type"],
        message: "Use letters, numbers, spaces, or dashes for the sport.",
      });
    }

    if (
      value.plannedTimeSeconds !== null &&
      (value.plannedTimeSeconds < 60 ||
        value.plannedTimeSeconds > MAX_TIME_SECONDS)
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["plannedTimeSeconds"],
        message: "Duration must be between 1 minute and 7 days.",
      });
    }
    if (
      value.plannedDistanceMeters !== null &&
      (!Number.isFinite(value.plannedDistanceMeters) ||
        value.plannedDistanceMeters <= 0 ||
        value.plannedDistanceMeters > MAX_DISTANCE_METERS)
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["plannedDistanceMeters"],
        message: "Distance must be greater than 0 and no more than 1,000 km.",
      });
    }
    if (
      value.plannedLoad !== null &&
      (value.plannedLoad < 1 || value.plannedLoad > MAX_LOAD)
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["plannedLoad"],
        message: `Load must be between 1 and ${MAX_LOAD.toLocaleString("en-US")}.`,
      });
    }

    validateStartAndEnd(value.startDateLocal, value.endDateLocal, ctx);
  })
  .transform((value): EventWriteInput => {
    const marker = isMarkerEventCategory(value.category);
    return {
      category: value.category,
      type: marker ? null : cleanedText(value.type),
      name: value.name.trim(),
      description: cleanedText(value.description),
      startDateLocal: normalizeLocalDateTimeValue(value.startDateLocal)!,
      endDateLocal:
        value.endDateLocal === null
          ? null
          : normalizeLocalDateTimeValue(value.endDateLocal)!,
      plannedTimeSeconds: marker ? null : value.plannedTimeSeconds,
      plannedDistanceMeters: marker ? null : value.plannedDistanceMeters,
      plannedLoad: marker ? null : value.plannedLoad,
    };
  });

const eventRescheduleBaseSchema = z
  .object({
    startDateLocal: z.string(),
    endDateLocal: z.string().nullable(),
  })
  .strict();

export const eventRescheduleSchema = eventRescheduleBaseSchema
  .superRefine((value, ctx) => {
    validateStartAndEnd(value.startDateLocal, value.endDateLocal, ctx);
  })
  .transform((value): EventRescheduleInput => ({
    startDateLocal: normalizeLocalDateTimeValue(value.startDateLocal)!,
    endDateLocal:
      value.endDateLocal === null
        ? null
        : normalizeLocalDateTimeValue(value.endDateLocal)!,
  }));

/** Map validated app input to the upstream intervals.icu Event field names. */
export function toUpstreamEventPayload(
  input: EventWriteInput,
  mode: "create" | "update",
): Record<string, unknown> {
  const payload: Record<string, unknown> = {
    category: input.category,
    name: input.name,
    start_date_local: input.startDateLocal,
  };
  if (mode === "create") {
    // Omit empty optional fields so intervals.icu applies its defaults.
    if (input.type !== null) payload.type = input.type;
    if (input.description !== null) payload.description = input.description;
    if (input.endDateLocal !== null) {
      payload.end_date_local = input.endDateLocal;
    }
    if (input.plannedTimeSeconds !== null) {
      payload.moving_time = input.plannedTimeSeconds;
    }
    if (input.plannedDistanceMeters !== null) {
      payload.distance = input.plannedDistanceMeters;
    }
    if (input.plannedLoad !== null) {
      payload.icu_training_load = input.plannedLoad;
    }
    return payload;
  }

  // Updates always send every editable field so clearing sticks. Empty values
  // use empty strings or zeros (intervals.icu ignores null clears). Mirror the
  // TARGET fields so old time_target/distance_target/load_target values cannot
  // survive an edit or a cleared field.
  payload.type = input.type ?? "";
  payload.description = input.description ?? "";
  payload.end_date_local = input.endDateLocal;
  payload.moving_time = input.plannedTimeSeconds ?? 0;
  payload.distance = input.plannedDistanceMeters ?? 0;
  payload.icu_training_load = input.plannedLoad ?? 0;
  payload.time_target = input.plannedTimeSeconds ?? 0;
  payload.distance_target = input.plannedDistanceMeters ?? 0;
  payload.load_target = input.plannedLoad ?? 0;
  return payload;
}

export function toUpstreamReschedulePayload(
  input: EventRescheduleInput,
): Record<string, unknown> {
  return {
    start_date_local: input.startDateLocal,
    end_date_local: input.endDateLocal,
  };
}

/* -------------------------------------------------------------------------- */
/* Form values                                                                */
/* -------------------------------------------------------------------------- */

export type EventFormValues = {
  category: PlannedEventCategory;
  type: string;
  name: string;
  description: string;
  startDate: string;
  /** 24-hour HH:mm. Ignored when allDay is true. */
  startTime: string;
  allDay: boolean;
  /** Inclusive last day for multi-day races and notes; empty for one day. */
  endDate: string;
  durationMinutes: string;
  /** In the athlete's display units (km or mi). */
  distance: string;
  load: string;
  /** New events can repeat as separate copies. Ignored when editing. */
  repeat: EventRepeatFrequency;
  /** Inclusive last day for a repeating event. */
  repeatUntil: string;
};

export type EventFormField =
  | "category"
  | "type"
  | "name"
  | "description"
  | "startDate"
  | "startTime"
  | "endDate"
  | "durationMinutes"
  | "distance"
  | "load"
  | "repeat"
  | "repeatUntil";

export type EventFormErrors = Partial<Record<EventFormField, string>>;

export type EventFormResult =
  | { ok: true; input: EventWriteInput }
  | { ok: false; errors: EventFormErrors };

export function defaultEventForm(
  date: DateKey,
  category: PlannedEventCategory = "WORKOUT",
): EventFormValues {
  return {
    category,
    type: "Run",
    name: "",
    description: "",
    startDate: date,
    startTime: "07:00",
    allDay: isAllDayEventCategory(category),
    endDate: "",
    durationMinutes: "",
    distance: "",
    load: "",
    repeat: "none",
    repeatUntil: "",
  };
}

/** Default form values for a marker category: all day and no targets. */
export function isAllDayEventCategory(category: string): boolean {
  return isMarkerEventCategory(category);
}

/** Suggested last repeat date: four weeks, six days, or three months ahead. */
export function defaultRepeatUntil(
  startDate: string,
  repeat: EventRepeatFrequency,
): string {
  if (repeat === "none" || !isValidDateKey(startDate)) return "";
  if (repeat === "daily") return addDays(startDate, 6);
  if (repeat === "weekly") return addDays(startDate, 27);
  if (repeat === "biweekly") return addDays(startDate, 41);
  return addMonthsToKey(startDate, 3);
}

export function eventToFormValues(
  event: CalendarEventSummary,
  unitSystem: UnitSystem,
): EventFormValues {
  const category = isWritableEventCategory(event.category)
    ? event.category
    : "WORKOUT";
  const parts = getEventStartParts(event.startDateLocal);
  const startDate = parts?.date ?? getEventStartKey(event) ?? "";
  const lastDay = getEventLastDay(event);
  const inclusiveEnd =
    lastDay && startDate && lastDay > startDate ? lastDay : "";
  const seconds = event.plannedTimeSeconds;
  const minutesValue =
    seconds !== null && seconds > 0
      ? Number.isInteger(seconds / 60)
        ? String(seconds / 60)
        : String(Math.round((seconds / 60) * 100) / 100)
      : "";
  const distanceValue =
    event.plannedDistanceMeters !== null && event.plannedDistanceMeters > 0
      ? String(
          Math.round(
            metersToDisplayDistance(
              event.plannedDistanceMeters,
              unitSystem,
            ) * 100,
          ) / 100,
        )
      : "";
  const marker = isMarkerEventCategory(category);
  return {
    category,
    type: event.type?.trim() || "Run",
    name: event.name,
    description: event.description ?? "",
    startDate,
    startTime: parts?.time ?? "07:00",
    allDay: parts?.time === null,
    endDate: eventCategorySupportsEndDate(category) ? inclusiveEnd : "",
    durationMinutes: marker ? "" : minutesValue,
    distance: marker ? "" : distanceValue,
    load:
      marker
        ? ""
        : event.plannedLoad !== null && event.plannedLoad > 0
          ? String(Math.round(event.plannedLoad))
          : "",
    repeat: "none",
    repeatUntil: "",
  };
}

function parseOptionalNumber(value: string): number | null | "invalid" {
  const trimmed = value.trim();
  if (trimmed.length === 0) return null;
  const parsed = Number(trimmed);
  return Number.isFinite(parsed) ? parsed : "invalid";
}

/**
 * Validate the event editor form and convert display units into the metric
 * payload sent to Splitline's proxy.
 */
export function buildEventWriteInput(
  form: EventFormValues,
  unitSystem: UnitSystem,
): EventFormResult {
  const errors: EventFormErrors = {};
  const isNote = isMarkerEventCategory(form.category);
  const name = form.name.trim();
  if (name.length === 0) errors.name = "Add a name for this event.";
  else if (name.length > 160) {
    errors.name = "Keep the name to 160 characters or fewer.";
  }

  const description = form.description.trim();
  if (description.length > 1000) {
    errors.description = "Keep the description to 1,000 characters or fewer.";
  }

  const type = form.type.trim();
  if (!isNote) {
    if (type.length === 0) errors.type = "Choose a sport.";
    else if (!SPORT_PATTERN.test(type)) {
      errors.type = "Choose a sport from the list.";
    }
  }

  const startDate = form.startDate.trim();
  if (!isValidDateKey(startDate)) {
    errors.startDate = "Choose a valid date.";
  } else if (startDate < MIN_DATE_KEY || startDate > MAX_DATE_KEY) {
    errors.startDate = "Choose a date between 2000 and 2100.";
  }

  let startTime = form.startTime.trim();
  if (!form.allDay) {
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(startTime)) {
      errors.startTime = "Use a 24-hour time like 07:30.";
    }
  } else if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(startTime)) {
    startTime = "07:00";
  }

  let endDate: string | null = eventCategorySupportsEndDate(form.category)
    ? form.endDate.trim()
    : "";
  if (endDate) {
    if (!isValidDateKey(endDate)) {
      errors.endDate = "Choose a valid end date.";
    } else if (endDate < MIN_DATE_KEY || endDate > MAX_DATE_KEY) {
      errors.endDate = "Choose an end date between 2000 and 2100.";
    } else if (isValidDateKey(startDate)) {
      if (endDate < startDate) {
        errors.endDate = "End date cannot be before the start date.";
      } else if (diffDays(endDate, startDate) > MAX_EVENT_DAYS - 1) {
        errors.endDate = `Events can span up to ${MAX_EVENT_DAYS} days.`;
      }
    }
  } else {
    endDate = null;
  }

  let plannedTimeSeconds: number | null = null;
  let plannedDistanceMeters: number | null = null;
  let plannedLoad: number | null = null;

  if (!isNote) {
    const duration = parseOptionalNumber(form.durationMinutes);
    if (duration === "invalid") {
      errors.durationMinutes = "Enter minutes as a number.";
    } else if (duration !== null) {
      const seconds = Math.round(duration * 60);
      if (duration < 1 || seconds > MAX_TIME_SECONDS) {
        errors.durationMinutes = "Enter minutes from 1 to 10,080.";
      } else {
        plannedTimeSeconds = seconds;
      }
    }

    const distance = parseOptionalNumber(form.distance);
    if (distance === "invalid") {
      errors.distance = "Enter distance as a number.";
    } else if (distance !== null) {
      const meters = displayDistanceToMeters(distance, unitSystem);
      if (distance <= 0 || meters > MAX_DISTANCE_METERS) {
        errors.distance =
          unitSystem === "imperial"
            ? "Enter a distance up to 621 mi."
            : "Enter a distance up to 1,000 km.";
      } else {
        plannedDistanceMeters = Math.round(meters * 100) / 100;
      }
    }

    const load = parseOptionalNumber(form.load);
    if (load === "invalid" || (load !== null && !Number.isInteger(load))) {
      errors.load = "Enter a whole load from 1 to 10,000.";
    } else if (load !== null) {
      if (load < 1 || load > MAX_LOAD) {
        errors.load = "Enter a whole load from 1 to 10,000.";
      } else {
        plannedLoad = load;
      }
    }
  }

  if (Object.keys(errors).length > 0) return { ok: false, errors };

  const startDateLocal = form.allDay
    ? startDate
    : `${startDate}T${startTime}:00`;
  // intervals.icu event end dates are exclusive. A user-chosen last day of
  // Dec 20 becomes Dec 21T00:00:00 upstream.
  const endDateLocal =
    endDate && endDate > startDate ? `${addDays(endDate, 1)}T00:00:00` : null;

  return {
    ok: true,
    input: {
      category: form.category,
      type: isNote ? null : type,
      name,
      description: description.length > 0 ? description : null,
      startDateLocal,
      endDateLocal,
      plannedTimeSeconds: isNote ? null : plannedTimeSeconds,
      plannedDistanceMeters: isNote ? null : plannedDistanceMeters,
      plannedLoad: isNote ? null : plannedLoad,
    },
  };
}

/* -------------------------------------------------------------------------- */
/* Drag-to-reschedule                                                         */
/* -------------------------------------------------------------------------- */

function replaceDatePart(value: string, day: DateKey): string | null {
  const match = /^(\d{4}-\d{2}-\d{2})(.*)$/.exec(value.trim());
  if (!match) return null;
  return `${day}${match[2]}`;
}

export type EventRepeatResult =
  | { ok: true; inputs: EventWriteInput[] }
  | { ok: false; errors: EventFormErrors };

function repeatOccurrenceDate(
  start: DateKey,
  repeat: Exclude<EventRepeatFrequency, "none">,
  index: number,
): DateKey {
  if (repeat === "daily") return addDays(start, index);
  if (repeat === "weekly") return addDays(start, index * 7);
  if (repeat === "biweekly") return addDays(start, index * 14);
  return addMonthsToKey(start, index);
}

/**
 * Expand a validated event into its repeated copies. intervals.icu has no
 * recurring events, so each occurrence becomes its own event on the calendar.
 * A multi-day event keeps the same length for every copy.
 */
export function buildRepeatedEventInputs(
  first: EventWriteInput,
  repeat: EventRepeatFrequency,
  repeatUntil: string,
): EventRepeatResult {
  if (repeat === "none") return { ok: true, inputs: [first] };

  const startDate = dateKeyFromDateTime(first.startDateLocal);
  if (!startDate) {
    return { ok: false, errors: { startDate: "Choose a valid date." } };
  }
  const until = repeatUntil.trim();
  if (!until) {
    return {
      ok: false,
      errors: { repeatUntil: "Choose the last repeat date." },
    };
  }
  if (!isValidDateKey(until) || until < MIN_DATE_KEY || until > MAX_DATE_KEY) {
    return {
      ok: false,
      errors: { repeatUntil: "Choose a valid last repeat date." },
    };
  }
  if (until < startDate) {
    return {
      ok: false,
      errors: {
        repeatUntil: "The last repeat date cannot be before the first date.",
      },
    };
  }

  const firstEnd = first.endDateLocal
    ? dateKeyFromDateTime(first.endDateLocal)
    : null;
  const durationDays = firstEnd ? diffDays(firstEnd, startDate) : 0;

  const inputs: EventWriteInput[] = [];
  for (let index = 0; index < MAX_REPEAT_EVENTS; index += 1) {
    const day = repeatOccurrenceDate(startDate, repeat, index);
    if (day > until) break;
    const startDateLocal = replaceDatePart(first.startDateLocal, day);
    if (!startDateLocal) {
      return { ok: false, errors: { startDate: "Choose a valid date." } };
    }
    let endDateLocal: string | null = null;
    if (first.endDateLocal && firstEnd && durationDays >= 0) {
      endDateLocal = replaceDatePart(
        first.endDateLocal,
        addDays(day, durationDays),
      );
    }
    inputs.push({ ...first, startDateLocal, endDateLocal });
  }

  const nextDay = repeatOccurrenceDate(startDate, repeat, inputs.length);
  if (nextDay <= until) {
    return {
      ok: false,
      errors: {
        repeatUntil: `Repeat can add up to ${MAX_REPEAT_EVENTS} events. Choose a shorter range.`,
      },
    };
  }
  return { ok: true, inputs };
}

export type WeekdayRepeatResult =
  | { ok: true; dates: DateKey[] }
  | { ok: false; errors: { repeatDays?: string; repeatWeeks?: string } };

/**
 * Dates for a session that repeats on chosen weekdays for a number of weeks.
 * The first week is the week of the start date, and days before the start
 * date are skipped. Weekdays use 0 = Sunday, 1 = Monday, ... 6 = Saturday.
 */
export function buildWeekdayRepeatDates(
  startDate: DateKey,
  weekdays: readonly number[],
  weeksValue: string | number,
): WeekdayRepeatResult {
  const validDays = weekdays.every(
    (day) => Number.isInteger(day) && day >= 0 && day <= 6,
  );
  if (!validDays) {
    return {
      ok: false,
      errors: { repeatDays: "Choose days from Monday to Sunday." },
    };
  }
  const selected = new Set(weekdays);
  const weeksText = String(weeksValue).trim();
  const weeks = Number(weeksText);
  if (!weeksText || !Number.isInteger(weeks) || weeks < 1 || weeks > 12) {
    return { ok: false, errors: { repeatWeeks: "Enter 1 to 12 weeks." } };
  }
  const weekStart = startOfWeekKey(startDate, 1);
  const lastDay = addDays(weekStart, weeks * 7 - 1);
  const dates: DateKey[] = [];

  for (let offset = 0; offset < weeks * 7; offset += 1) {
    const day = addDays(weekStart, offset);
    if (day < startDate || day > lastDay) continue;
    if (!selected.has(weekdayOfKey(day))) continue;
    if (dates.length >= MAX_REPEAT_EVENTS) {
      return {
        ok: false,
        errors: {
          repeatWeeks: `Repeat can add up to ${MAX_REPEAT_EVENTS} planned activities. Choose fewer days or weeks.`,
        },
      };
    }
    dates.push(day);
  }

  if (dates.length === 0) {
    return {
      ok: false,
      errors: {
        repeatDays:
          "No chosen weekday falls in this date range. Add a day or move the date earlier.",
      },
    };
  }
  return { ok: true, dates };
}

export type WeekdayEventRepeatResult =
  | { ok: true; inputs: EventWriteInput[] }
  | { ok: false; errors: { repeatDays?: string; repeatWeeks?: string } };

/** Expand a validated event on chosen weekdays for a number of weeks. */
export function buildWeekdayRepeatedEventInputs(
  first: EventWriteInput,
  weekdays: readonly number[],
  weeksValue: string | number,
): WeekdayEventRepeatResult {
  if (weekdays.length === 0) return { ok: true, inputs: [first] };
  const startDate = dateKeyFromDateTime(first.startDateLocal);
  if (!startDate) {
    return { ok: false, errors: { repeatDays: "Choose a valid date." } };
  }
  const repeated = buildWeekdayRepeatDates(startDate, weekdays, weeksValue);
  if (!repeated.ok) return repeated;
  const inputs: EventWriteInput[] = [];
  for (const day of repeated.dates) {
    const startDateLocal = replaceDatePart(first.startDateLocal, day);
    if (!startDateLocal) {
      return { ok: false, errors: { repeatDays: "Choose a valid date." } };
    }
    inputs.push({ ...first, startDateLocal, endDateLocal: null });
  }
  return { ok: true, inputs };
}

/**
 * Move an event to another day while keeping its time and duration. End
 * dates are exclusive upstream, so they shift by the same number of days.
 */
export function shiftEventToDay(
  event: CalendarEventSummary,
  targetDay: DateKey,
): EventRescheduleInput | null {
  const startDay = getEventStartKey(event);
  if (!startDay || !isValidDateKey(targetDay)) return null;
  if (targetDay < MIN_DATE_KEY || targetDay > MAX_DATE_KEY) return null;

  const startValue = event.startDateLocal;
  if (!startValue) return null;
  const startDateLocal = replaceDatePart(startValue, targetDay);
  if (!startDateLocal) return null;

  const delta = diffDays(targetDay, startDay);
  let endDateLocal: string | null = null;
  if (event.endDateLocal) {
    const endDay = dateKeyFromDateTime(event.endDateLocal);
    if (endDay && endDay >= startDay) {
      endDateLocal = replaceDatePart(event.endDateLocal, addDays(endDay, delta));
    }
  }

  return { startDateLocal, endDateLocal };
}

/** True when the event touches any day in the cached date range. */
export function eventTouchesRange(
  event: CalendarEventSummary,
  range: { from: DateKey; to: DateKey },
): boolean {
  return getEventCoveredDays(event).some(
    (day) => day >= range.from && day <= range.to,
  );
}
