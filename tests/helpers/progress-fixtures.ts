import { addDays } from "@/lib/date-keys";
import type { GarminDay } from "@/lib/garmin/types";
import type {
  ActivitySummary,
  ActivityZoneSummary,
  CalendarEventSummary,
  WellnessDay,
} from "@/lib/intervals/types";
import type {
  PlannedEventResult,
  WeekAnalysis,
} from "@/lib/progress/compliance";
import type { ComplianceBreakdown } from "@/lib/progress/types";

export function makeEvent(
  overrides: Partial<CalendarEventSummary> & { id: string },
): CalendarEventSummary {
  return {
    startDateLocal: "2026-12-14T07:00:00",
    endDateLocal: null,
    category: "WORKOUT",
    type: "Run",
    name: "Planned run",
    description: null,
    plannedTimeSeconds: 3600,
    plannedDistanceMeters: 10000,
    plannedLoad: 80,
    ...overrides,
  };
}

export function makeActivity(
  overrides: Partial<ActivitySummary> & { id: string },
): ActivitySummary {
  return {
    name: "Run",
    startDateLocal: "2026-12-14T07:05:00",
    startDate: "2026-12-14T12:05:00Z",
    type: "Run",
    distanceMeters: 10000,
    movingTimeSeconds: 3600,
    elevationGainMeters: 50,
    averageSpeedMps: 2.8,
    averageHeartRate: 140,
    averageWatts: null,
    trainingLoad: 80,
    limited: false,
    pairedEventId: null,
    compliance: null,
    ...overrides,
  };
}

export function makeZones(
  id: string,
  buckets: readonly { zone: number; seconds: number }[],
  kind: "heartRate" | "power" | "pace" = "heartRate",
): ActivityZoneSummary {
  const totalSeconds = buckets.reduce((sum, bucket) => sum + bucket.seconds, 0);
  return {
    id,
    date: null,
    type: null,
    zoneSets: [
      {
        kind,
        totalSeconds,
        buckets: buckets.map((bucket) => ({
          zone: bucket.zone,
          seconds: bucket.seconds,
          lower: null,
          upper: null,
        })),
      },
    ],
  };
}

export function makeWellness(
  date: string,
  overrides: Partial<WellnessDay> = {},
): WellnessDay {
  return {
    date,
    restingHeartRate: null,
    hrv: null,
    sleepSeconds: null,
    sleepScore: null,
    steps: null,
    weightKg: null,
    ctl: null,
    atl: null,
    rampRate: null,
    readiness: null,
    ...overrides,
  };
}

export function makeGarminDay(
  date: string,
  overrides: Partial<GarminDay> = {},
): GarminDay {
  return {
    date,
    steps: null,
    stepGoal: null,
    floors: null,
    calories: null,
    restingHeartRate: null,
    minHeartRate: null,
    maxHeartRate: null,
    stress: null,
    bodyBattery: null,
    spo2: null,
    sleepSeconds: null,
    deepSleepSeconds: null,
    lightSleepSeconds: null,
    remSleepSeconds: null,
    awakeSeconds: null,
    sleepScore: null,
    hrv: null,
    hrvWeeklyAvg: null,
    hrvStatus: null,
    hrvBaselineLow: null,
    hrvBaselineHigh: null,
    ...overrides,
  };
}

export function makePlannedResult(
  day: string,
  overrides: Partial<PlannedEventResult> = {},
): PlannedEventResult {
  const event =
    overrides.event ??
    makeEvent({
      id: `event-${day}`,
      startDateLocal: `${day}T07:00:00`,
    });
  return {
    event,
    day,
    outcome: "completed",
    credit: 1,
    compliance: null,
    activityId: null,
    activityStartIso: null,
    easyTarget: false,
    durationScore: null,
    durationDeltaRatio: null,
    zoneScore: null,
    aboveTargetShare: null,
    lowReadiness: false,
    ...overrides,
  };
}

export function makeWeekAnalysis(
  weekStart: string,
  overrides: Partial<WeekAnalysis> = {},
  breakdownOverrides: Partial<ComplianceBreakdown> = {},
): WeekAnalysis {
  const weekEnd = addDays(weekStart, 6);
  const breakdown: ComplianceBreakdown = {
    weekStartIso: weekStart,
    weekEndIso: weekEnd,
    overallScore: 0,
    hasPlannedSessions: false,
    sessionCompletion: 0,
    durationAdherence: 0,
    zoneDiscipline: 0,
    restDayCompliance: 0,
    summaryNote: "",
    mode: "empty",
    activeComponents: [],
    consistencyScore: null,
    recoveryScore: null,
    evaluatedDays: 7,
    plannedSessions: 0,
    completedSessions: 0,
    smartSwaps: 0,
    restDaysHonored: 0,
    restDaysPlanned: 0,
    activeDays: 0,
    ...breakdownOverrides,
  };
  return {
    weekStart,
    weekEnd,
    today: addDays(weekEnd, 1),
    evaluatedThrough: weekEnd,
    evaluatedDays: 7,
    isComplete: true,
    planned: [],
    restDays: [],
    activeDays: [],
    weekActivities: [],
    plannedLoad: null,
    actualLoad: 0,
    ...overrides,
    breakdown,
  };
}
