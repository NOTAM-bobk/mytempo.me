import {
  getActivityDateKey,
  getEventCoveredDays,
  getEventLastDay,
  getEventStartKey,
} from "@/lib/calendar";
import { addDays, type DateKey } from "@/lib/date-keys";
import type { GarminDay } from "@/lib/garmin/types";
import type {
  ActivitySummary,
  ActivityZoneSet,
  ActivityZoneSummary,
  CalendarEventSummary,
  WellnessDay,
} from "@/lib/intervals/types";
import {
  buildComplianceLinks,
  isComplianceEvent,
  type EventCompliance,
} from "@/lib/planning";
import {
  buildRecoverySamples,
  isLowReadinessDay,
  scoreRecoveryRange,
} from "./recovery";
import type {
  ComplianceBreakdown,
  ComplianceComponentKey,
  ComplianceMode,
} from "./types";

/* -------------------------------------------------------------------------- */
/* Constants                                                                  */
/* -------------------------------------------------------------------------- */

export const COMPLIANCE_WEIGHTS: Record<ComplianceComponentKey, number> = {
  sessionCompletion: 0.4,
  durationAdherence: 0.25,
  zoneDiscipline: 0.25,
  restDayCompliance: 0.1,
};

export const COMPLIANCE_COMPONENT_LABELS: Record<
  ComplianceComponentKey,
  string
> = {
  sessionCompletion: "Session completion",
  durationAdherence: "Duration adherence",
  zoneDiscipline: "Zone discipline",
  restDayCompliance: "Rest-day compliance",
};

/** Planned load per hour at or under this counts as an easy session. */
export const EASY_LOAD_PER_HOUR = 55;
/** Zones at or above this number count as moderate or hard. */
export const HARD_ZONE_MIN = 3;
/** Share of zone time at or above HARD_ZONE_MIN that makes a session hard. */
export const HARD_ZONE_SHARE = 0.25;
/** Training-load fallback used when an activity has no zone summary. */
export const HARD_LOAD_FALLBACK = 50;
/** Active days per seven-day week that fill the fallback consistency bar. */
export const FALLBACK_ACTIVE_DAYS_PER_WEEK = 5;
export const FALLBACK_CONSISTENCY_WEIGHT = 0.7;
export const FALLBACK_RECOVERY_WEIGHT = 0.3;
/** A smart swap needs a low-readiness signal and no hard session that day. */
export const SMART_SWAP_XP_CAP_PER_DAY = 1;

const ZONE_KIND_PRIORITY = ["heartRate", "power", "pace"] as const;

/* -------------------------------------------------------------------------- */
/* Building blocks                                                            */
/* -------------------------------------------------------------------------- */

function round(value: number): number {
  return Math.round(value);
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/** Zone set used for scoring: heart rate, then power, then pace. */
export function getPrimaryZoneSet(
  summary: ActivityZoneSummary | undefined,
): ActivityZoneSet | null {
  if (!summary) return null;
  for (const kind of ZONE_KIND_PRIORITY) {
    const set = summary.zoneSets.find(
      (candidate) =>
        candidate.kind === kind &&
        candidate.totalSeconds > 0 &&
        candidate.buckets.length > 0,
    );
    if (set) return set;
  }
  return null;
}

/**
 * Duration adherence: within ±15% scores 100, ±30% scores 75, ±50% scores 40,
 * and anything further off scores 10.
 */
export function scoreDurationAdherence(
  plannedSeconds: number,
  actualSeconds: number,
): number {
  if (plannedSeconds <= 0 || actualSeconds < 0) return 0;
  const difference = Math.abs(actualSeconds - plannedSeconds) / plannedSeconds;
  if (difference <= 0.15) return 100;
  if (difference <= 0.3) return 75;
  if (difference <= 0.5) return 40;
  return 10;
}

/**
 * Easy sessions are detected from words in the name or description, or from
 * a planned load per hour at or under EASY_LOAD_PER_HOUR. Unknown sessions
 * are treated as regular (not easy) so easy-day XP always needs evidence.
 */
export function isEasyPlannedEvent(event: CalendarEventSummary): boolean {
  const text = `${event.name} ${event.description ?? ""}`.toLowerCase();
  if (
    /\b(easy|zone\s*2|z2|recovery|aerobic|base|endurance|conversational)\b/.test(
      text,
    )
  ) {
    return true;
  }
  if (
    event.plannedTimeSeconds !== null &&
    event.plannedTimeSeconds > 0 &&
    event.plannedLoad !== null &&
    event.plannedLoad > 0
  ) {
    const loadPerHour = event.plannedLoad / (event.plannedTimeSeconds / 3_600);
    return loadPerHour <= EASY_LOAD_PER_HOUR;
  }
  return false;
}

/**
 * Weight for one zone. Easy days reward zone 2 most, keep zone 1 close, and
 * penalise going too hard as much as drifting too easy. Regular days reward
 * threshold and above, with partial credit for easier zones.
 */
export function zoneWeight(easyTarget: boolean, zone: number): number {
  if (easyTarget) {
    if (zone <= 1) return 0.7;
    if (zone === 2) return 1;
    if (zone === 3) return 0.35;
    return 0.05;
  }
  if (zone <= 1) return 0.2;
  if (zone === 2) return 0.5;
  if (zone === 3) return 0.9;
  if (zone <= 5) return 1;
  if (zone === 6) return 0.85;
  return 0.7;
}

export type ZoneDiscipline = {
  score: number;
  /** Share of zone time above the easy target (zone 3 and up). */
  aboveTargetShare: number;
};

export function scoreZoneDiscipline(
  set: ActivityZoneSet,
  easyTarget: boolean,
): ZoneDiscipline | null {
  let total = 0;
  let weighted = 0;
  let above = 0;
  for (const bucket of set.buckets) {
    const seconds = Math.max(0, bucket.seconds);
    if (seconds <= 0) continue;
    total += seconds;
    weighted += seconds * zoneWeight(easyTarget, bucket.zone);
    if (bucket.zone >= HARD_ZONE_MIN) above += seconds;
  }
  if (total <= 0) return null;
  return {
    score: round(clamp((weighted / total) * 100, 0, 100)),
    aboveTargetShare: above / total,
  };
}

/**
 * A session counts as moderate or hard when at least 25% of its zone time is
 * in zone 3 or higher. Without zone data, a training load of 50 or more is
 * used instead.
 */
export function isHardActivity(
  activity: ActivitySummary,
  zoneSummary: ActivityZoneSummary | undefined,
): boolean {
  if (activity.limited) return false;
  const set = getPrimaryZoneSet(zoneSummary);
  if (set) {
    let total = 0;
    let hard = 0;
    for (const bucket of set.buckets) {
      const seconds = Math.max(0, bucket.seconds);
      total += seconds;
      if (bucket.zone >= HARD_ZONE_MIN) hard += seconds;
    }
    if (total > 0) return hard / total >= HARD_ZONE_SHARE;
  }
  return (activity.trainingLoad ?? 0) >= HARD_LOAD_FALLBACK;
}

/* -------------------------------------------------------------------------- */
/* Week analysis                                                              */
/* -------------------------------------------------------------------------- */

export type WeekInput = {
  weekStart: DateKey;
  today: DateKey;
  activities: readonly ActivitySummary[];
  events: readonly CalendarEventSummary[];
  wellness: readonly WellnessDay[];
  zoneSummaries: readonly ActivityZoneSummary[];
  garminDays: readonly GarminDay[];
};

export type HistoryInput = {
  today: DateKey;
  firstWeekStart: DateKey;
  lastWeekStart: DateKey;
  activities: readonly ActivitySummary[];
  events: readonly CalendarEventSummary[];
  wellness: readonly WellnessDay[];
  zoneSummaries: readonly ActivityZoneSummary[];
  garminDays: readonly GarminDay[];
};

export type PlannedOutcome =
  | "completed"
  | "partial"
  | "missed"
  | "swapped"
  | "upcoming";

export type PlannedEventResult = {
  event: CalendarEventSummary;
  day: DateKey;
  outcome: PlannedOutcome;
  /** 1 for completed or swapped, 0.5 for partial, 0 for missed, null upcoming. */
  credit: number | null;
  compliance: EventCompliance | null;
  activityId: string | null;
  activityStartIso: string | null;
  easyTarget: boolean;
  durationScore: number | null;
  durationDeltaRatio: number | null;
  zoneScore: number | null;
  aboveTargetShare: number | null;
  lowReadiness: boolean;
};

export type RestDayResult = {
  day: DateKey;
  honored: boolean;
  hardActivityIds: string[];
};

export type WeekAnalysis = {
  weekStart: DateKey;
  weekEnd: DateKey;
  today: DateKey;
  evaluatedThrough: DateKey | null;
  evaluatedDays: number;
  /** True once the whole week is in the past (the week ended before today). */
  isComplete: boolean;
  breakdown: ComplianceBreakdown;
  planned: PlannedEventResult[];
  restDays: RestDayResult[];
  activeDays: DateKey[];
  weekActivities: ActivitySummary[];
  plannedLoad: number | null;
  actualLoad: number;
};

function buildSummaryNote(args: {
  mode: ComplianceMode;
  evaluatedDays: number;
  activeComponents: ComplianceComponentKey[];
  scores: Record<ComplianceComponentKey, number>;
  overallScore: number;
  smartSwaps: number;
  hasPlannedSessions: boolean;
  consistencyScore: number | null;
  recoveryScore: number | null;
}): string {
  if (args.mode === "empty") {
    if (args.evaluatedDays === 0) return "This week has not started yet.";
    if (!args.hasPlannedSessions) {
      return "No sessions or recovery readings in this week yet.";
    }
    return "Nothing is due in this week yet. Elapsed rest days are honored.";
  }

  if (args.mode === "fallback") {
    if (args.recoveryScore !== null) {
      return "No planned sessions, so this score reflects active-day consistency and recovery.";
    }
    return "No planned sessions, so this score reflects active-day consistency.";
  }

  const sorted = [...args.activeComponents].sort(
    (a, b) => args.scores[a] - args.scores[b],
  );
  const weakest = sorted[0];
  const swapNote =
    args.smartSwaps > 0
      ? " A recovery swap on a low-readiness day earned full credit."
      : "";

  if (args.overallScore >= 85) {
    return `Plan executed with control. Keep the easy days easy.${swapNote}`;
  }
  if (args.overallScore >= 70) {
    return `Solid week. ${weakest ? COMPLIANCE_COMPONENT_LABELS[weakest] : "Consistency"} has the most room to grow next week.${swapNote}`;
  }
  if (args.overallScore >= 50) {
    return `Mixed week. Focus on ${weakest ? COMPLIANCE_COMPONENT_LABELS[weakest].toLowerCase() : "one session at a time"} first.`;
  }
  return `Hard week. Reset with the next planned session and protect your rest days.${swapNote}`;
}

/**
 * Analyze one seven-day week starting on weekStart. Pure and deterministic:
 * the same inputs always produce the same score and breakdown.
 */
export function analyzeWeek(input: WeekInput): WeekAnalysis {
  const { weekStart, today } = input;
  const weekEnd = addDays(weekStart, 6);
  const isComplete = today > weekEnd;
  const evaluatedThrough: DateKey | null =
    today >= weekEnd ? weekEnd : today >= weekStart ? today : null;
  const evaluatedDays =
    evaluatedThrough === null
      ? 0
      : Math.min(7, Math.max(0, daysBetween(weekStart, evaluatedThrough) + 1));

  const zoneById = new Map<string, ActivityZoneSummary>();
  for (const summary of input.zoneSummaries) zoneById.set(summary.id, summary);
  const wellnessByDate = new Map<DateKey, WellnessDay>();
  for (const day of input.wellness) wellnessByDate.set(day.date, day);
  const garminByDate = new Map<DateKey, GarminDay>();
  for (const day of input.garminDays) garminByDate.set(day.date, day);

  const weekActivities: ActivitySummary[] = [];
  for (const activity of input.activities) {
    if (activity.limited) continue;
    const day = getActivityDateKey(activity);
    if (!day || day < weekStart || day > weekEnd) continue;
    if (evaluatedThrough === null || day > evaluatedThrough) continue;
    weekActivities.push(activity);
  }

  const activitiesOnDay = new Map<DateKey, ActivitySummary[]>();
  const activeDaySet = new Set<DateKey>();
  for (const activity of weekActivities) {
    const day = getActivityDateKey(activity);
    if (!day) continue;
    activeDaySet.add(day);
    const list = activitiesOnDay.get(day) ?? [];
    list.push(activity);
    activitiesOnDay.set(day, list);
  }
  const activeDays = [...activeDaySet].sort();

  // Planned sessions that start in this week, plus every day a planned event
  // covers inside the week (multi-day races block those days from being rest).
  const plannedDays = new Set<DateKey>();
  const weekEvents: CalendarEventSummary[] = [];
  for (const event of input.events) {
    if (!isComplianceEvent(event)) continue;
    const start = getEventStartKey(event);
    if (!start) continue;
    let touches = false;
    for (const day of getEventCoveredDays(event)) {
      if (day >= weekStart && day <= weekEnd) {
        plannedDays.add(day);
        touches = true;
      }
    }
    if (touches && start >= weekStart && start <= weekEnd) {
      weekEvents.push(event);
    }
  }

  const links = buildComplianceLinks(input.events, input.activities, today);

  const planned: PlannedEventResult[] = [];
  for (const event of weekEvents) {
    const start = getEventStartKey(event);
    if (!start) continue;
    const lastDay = getEventLastDay(event) ?? start;
    const link = links.get(event.id) ?? null;
    const compliance = link?.compliance ?? null;
    const matchedActivity =
      link?.activities.find((activity) => !activity.limited) ?? null;
    const easyTarget = isEasyPlannedEvent(event);
    const state = compliance?.state ?? "upcoming";

    let outcome: PlannedOutcome;
    let credit: number | null;
    let lowReadiness = false;

    if (state === "done") {
      outcome = "completed";
      credit = 1;
    } else if (state === "partial") {
      outcome = "partial";
      credit = 0.5;
    } else if (lastDay >= today) {
      outcome = "upcoming";
      credit = null;
    } else {
      lowReadiness = isLowReadinessDay(start, wellnessByDate, garminByDate);
      const hardOnDay = (activitiesOnDay.get(start) ?? []).some((activity) =>
        isHardActivity(activity, zoneById.get(activity.id)),
      );
      if (lowReadiness && !hardOnDay) {
        outcome = "swapped";
        credit = 1;
      } else {
        outcome = "missed";
        credit = 0;
      }
    }

    let durationScore: number | null = null;
    let durationDeltaRatio: number | null = null;
    let zoneScore: number | null = null;
    let aboveTargetShare: number | null = null;

    const hasMatchedActivity =
      (outcome === "completed" || outcome === "partial") &&
      matchedActivity !== null;
    if (hasMatchedActivity && matchedActivity) {
      if (
        event.plannedTimeSeconds !== null &&
        event.plannedTimeSeconds > 0 &&
        matchedActivity.movingTimeSeconds !== null &&
        matchedActivity.movingTimeSeconds >= 0
      ) {
        durationScore = scoreDurationAdherence(
          event.plannedTimeSeconds,
          matchedActivity.movingTimeSeconds,
        );
        durationDeltaRatio =
          (matchedActivity.movingTimeSeconds - event.plannedTimeSeconds) /
          event.plannedTimeSeconds;
      }
      const discipline = scoreZoneDiscipline(
        getPrimaryZoneSet(zoneById.get(matchedActivity.id)) ?? {
          kind: "heartRate",
          totalSeconds: 0,
          buckets: [],
        },
        easyTarget,
      );
      if (discipline) {
        zoneScore = discipline.score;
        aboveTargetShare = discipline.aboveTargetShare;
      }
    }

    planned.push({
      event,
      day: start,
      outcome,
      credit,
      compliance,
      activityId: matchedActivity?.id ?? null,
      activityStartIso: matchedActivity?.startDateLocal ?? null,
      easyTarget,
      durationScore,
      durationDeltaRatio,
      zoneScore,
      aboveTargetShare,
      lowReadiness,
    });
  }

  planned.sort(
    (a, b) => a.day.localeCompare(b.day) || a.event.id.localeCompare(b.event.id),
  );

  // Rest days: elapsed days in this week with no planned session.
  const restDays: RestDayResult[] = [];
  if (evaluatedThrough !== null) {
    let cursor = weekStart;
    while (cursor <= evaluatedThrough) {
      if (!plannedDays.has(cursor)) {
        const hardActivityIds = (activitiesOnDay.get(cursor) ?? [])
          .filter((activity) =>
            isHardActivity(activity, zoneById.get(activity.id)),
          )
          .map((activity) => activity.id);
        restDays.push({
          day: cursor,
          honored: hardActivityIds.length === 0,
          hardActivityIds,
        });
      }
      cursor = addDays(cursor, 1);
    }
  }

  // Planned load for the week (events that start in this week).
  let plannedLoadTotal = 0;
  let hasPlannedLoad = false;
  for (const event of weekEvents) {
    if (event.plannedLoad !== null && event.plannedLoad > 0) {
      plannedLoadTotal += event.plannedLoad;
      hasPlannedLoad = true;
    }
  }
  const plannedLoad = hasPlannedLoad ? plannedLoadTotal : null;

  let actualLoad = 0;
  for (const activity of weekActivities) {
    actualLoad += Math.max(0, activity.trainingLoad ?? 0);
  }

  // Component scores.
  const due = planned.filter((item) => item.outcome !== "upcoming");
  const completedCount = planned.filter(
    (item) => item.outcome === "completed" || item.outcome === "swapped",
  ).length;
  const smartSwaps = planned.filter(
    (item) => item.outcome === "swapped",
  ).length;

  const sessionCompletion =
    due.length > 0
      ? round(
          clamp(
            (due.reduce((sum, item) => sum + (item.credit ?? 0), 0) /
              due.length) *
              100,
            0,
            100,
          ),
        )
      : 0;

  const durationScores = planned
    .map((item) => item.durationScore)
    .filter((value): value is number => value !== null);
  const durationAdherence =
    durationScores.length > 0
      ? round(
          durationScores.reduce((sum, value) => sum + value, 0) /
            durationScores.length,
        )
      : 0;

  const zoneScores = planned
    .map((item) => item.zoneScore)
    .filter((value): value is number => value !== null);
  const zoneDiscipline =
    zoneScores.length > 0
      ? round(zoneScores.reduce((sum, value) => sum + value, 0) / zoneScores.length)
      : 0;

  const restDaysHonored = restDays.filter((day) => day.honored).length;
  const restDayCompliance =
    restDays.length > 0 ? round((restDaysHonored / restDays.length) * 100) : 0;

  const componentScores: Record<ComplianceComponentKey, number> = {
    sessionCompletion,
    durationAdherence,
    zoneDiscipline,
    restDayCompliance,
  };
  const activeComponents: ComplianceComponentKey[] = [];
  if (due.length > 0) activeComponents.push("sessionCompletion");
  if (durationScores.length > 0) activeComponents.push("durationAdherence");
  if (zoneScores.length > 0) activeComponents.push("zoneDiscipline");
  if (restDays.length > 0) activeComponents.push("restDayCompliance");

  let mode: ComplianceMode;
  let overallScore = 0;
  let consistencyScore: number | null = null;
  let recoveryScore: number | null = null;
  let hasPlannedSessions = planned.length > 0;

  if (!hasPlannedSessions) {
    // Weeks without planned sessions use a consistency and recovery fallback
    // instead of a 0% compliance penalty.
    if (evaluatedDays > 0 && evaluatedThrough !== null) {
      const targetActiveDays = Math.max(
        1,
        (FALLBACK_ACTIVE_DAYS_PER_WEEK * evaluatedDays) / 7,
      );
      consistencyScore = round(
        clamp((activeDays.length / targetActiveDays) * 100, 0, 100),
      );
      const recovery = scoreRecoveryRange(
        buildRecoverySamples(input.wellness, input.garminDays),
        evaluatedThrough,
        Math.min(7, evaluatedDays),
      );
      recoveryScore = recovery?.hasData ? recovery.score : null;
    }

    // A week with no activity and no recovery readings has no data at all:
    // report an empty week instead of a 0% score.
    const hasFallbackData =
      recoveryScore !== null ||
      (consistencyScore !== null && consistencyScore > 0);
    if (!hasFallbackData) {
      mode = "empty";
      overallScore = 0;
    } else {
      mode = "fallback";
      if (consistencyScore !== null && recoveryScore !== null) {
        overallScore = round(
          consistencyScore * FALLBACK_CONSISTENCY_WEIGHT +
            recoveryScore * FALLBACK_RECOVERY_WEIGHT,
        );
      } else {
        overallScore = consistencyScore ?? recoveryScore ?? 0;
      }
    }
  } else if (activeComponents.length === 0) {
    mode = "empty";
    overallScore = 0;
  } else {
    mode = "planned";
    let weighted = 0;
    let weightTotal = 0;
    for (const key of activeComponents) {
      weighted += componentScores[key] * COMPLIANCE_WEIGHTS[key];
      weightTotal += COMPLIANCE_WEIGHTS[key];
    }
    overallScore = round(clamp(weighted / weightTotal, 0, 100));
  }

  // Keep hasPlannedSessions truthful even when nothing is due yet.
  hasPlannedSessions = planned.length > 0;

  const summaryNote = buildSummaryNote({
    mode,
    evaluatedDays,
    activeComponents,
    scores: componentScores,
    overallScore,
    smartSwaps,
    hasPlannedSessions,
    consistencyScore,
    recoveryScore,
  });

  const breakdown: ComplianceBreakdown = {
    weekStartIso: weekStart,
    weekEndIso: weekEnd,
    overallScore,
    hasPlannedSessions,
    sessionCompletion,
    durationAdherence,
    zoneDiscipline,
    restDayCompliance,
    summaryNote,
    mode,
    activeComponents,
    consistencyScore,
    recoveryScore,
    evaluatedDays,
    plannedSessions: planned.length,
    completedSessions: completedCount,
    smartSwaps,
    restDaysHonored,
    restDaysPlanned: restDays.length,
    activeDays: activeDays.length,
  };

  return {
    weekStart,
    weekEnd,
    today,
    evaluatedThrough,
    evaluatedDays,
    isComplete,
    breakdown,
    planned,
    restDays,
    activeDays,
    weekActivities,
    plannedLoad,
    actualLoad,
  };
}

function daysBetween(earlier: DateKey, later: DateKey): number {
  const [ey, em, ed] = earlier.split("-").map(Number);
  const [ly, lm, ld] = later.split("-").map(Number);
  return Math.round(
    (Date.UTC(ly!, lm! - 1, ld!) - Date.UTC(ey!, em! - 1, ed!)) / 86_400_000,
  );
}

/** Analyze consecutive seven-day weeks from firstWeekStart to lastWeekStart. */
export function buildWeeklyHistory(input: HistoryInput): WeekAnalysis[] {
  const weeks: WeekAnalysis[] = [];
  let cursor = input.firstWeekStart;
  let guard = 0;
  while (cursor <= input.lastWeekStart && guard < 60) {
    weeks.push(
      analyzeWeek({
        weekStart: cursor,
        today: input.today,
        activities: input.activities,
        events: input.events,
        wellness: input.wellness,
        zoneSummaries: input.zoneSummaries,
        garminDays: input.garminDays,
      }),
    );
    cursor = addDays(cursor, 7);
    guard += 1;
  }
  return weeks;
}

/** Convenience wrapper returning only the PRD ComplianceBreakdown shape. */
export function calculateWeeklyCompliance(input: WeekInput): ComplianceBreakdown {
  return analyzeWeek(input).breakdown;
}

/**
 * Unplanned moderate or hard sessions on days without a planned session.
 * Used by the calendar pill and summaries.
 */
export function countUnplannedHardSessions(
  analysis: WeekAnalysis,
): number {
  let count = 0;
  for (const day of analysis.restDays) count += day.hardActivityIds.length;
  return count;
}
