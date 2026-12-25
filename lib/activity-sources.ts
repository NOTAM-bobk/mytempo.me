import type { OverlayTrace } from "@/lib/activity-files/overlay";
import type { ActivityFileSummary } from "@/lib/activity-files/types";
import { getActivityDateKey } from "@/lib/calendar";
import { formatDayLong } from "@/lib/calendar-format";
import { isValidDateKey } from "@/lib/date-keys";
import type {
  ActivityDetail,
  ActivityStreams,
  ActivitySummary,
} from "@/lib/intervals/types";
import { getSportLabel } from "@/lib/sports";
import { formatDistance, formatDuration, type UnitSystem } from "@/lib/units";

/**
 * Shared helpers for picking workouts on the Compare and Custom metrics
 * pages: provider activities, saved activities from this browser, and ready
 * files from the activity file library all become one source shape.
 */

/** Recent provider activities loaded for the overlay and custom metrics. */
export const RECENT_ACTIVITY_DAYS = 90;
export const RECENT_ACTIVITY_LIMIT = 24;

export type ActivitySourceKind = "activity" | "saved" | "file";
export type ActivitySourceTab = "activities" | "saved" | "files";

export type ActivitySourceOption = {
  key: string;
  title: string;
  meta: string;
};

export type ActivitySourceChoice = ActivitySourceOption & {
  kind: ActivitySourceKind;
  /** Provider activity id, saved activity id, or activity file id. */
  id: string;
  activity?: ActivitySummary;
  file?: ActivityFileSummary;
};

export function activitySourceKey(kind: ActivitySourceKind, id: string): string {
  return `${kind}:${id}`;
}

/** Plain list rows for the picker, without the source payload. */
export function toActivitySourceOptions(
  sources: readonly ActivitySourceOption[],
): ActivitySourceOption[] {
  return sources.map((source) => ({
    key: source.key,
    title: source.title,
    meta: source.meta,
  }));
}

/** Sport, date, distance, and moving time for a provider or saved activity. */
export function activitySourceMeta(
  activity: ActivitySummary,
  unitSystem: UnitSystem,
): string {
  const day = getActivityDateKey(activity);
  return [
    activity.type ? getSportLabel(activity.type) : null,
    day && isValidDateKey(day) ? formatDayLong(day) : null,
    typeof activity.distanceMeters === "number"
      ? formatDistance(activity.distanceMeters, unitSystem)
      : null,
    typeof activity.movingTimeSeconds === "number" &&
    activity.movingTimeSeconds > 0
      ? formatDuration(activity.movingTimeSeconds)
      : null,
  ]
    .filter(Boolean)
    .join(" · ");
}

/** Sport, date, distance, and moving time for a ready activity file. */
export function activityFileSourceMeta(
  file: ActivityFileSummary,
  unitSystem: UnitSystem,
): string {
  const day = file.startedAtLocal ? file.startedAtLocal.slice(0, 10) : null;
  return [
    file.sport ? getSportLabel(file.sport) : null,
    day && isValidDateKey(day) ? formatDayLong(day) : null,
    file.distanceMeters !== null
      ? formatDistance(file.distanceMeters, unitSystem)
      : null,
    file.movingTimeSeconds !== null
      ? formatDuration(file.movingTimeSeconds)
      : null,
  ]
    .filter(Boolean)
    .join(" · ");
}

/**
 * Summary object passed to custom metric formulas for a provider or saved
 * activity. Fields the activity list does not carry stay null.
 */
export function activityMetricSummary(
  activity: ActivitySummary,
): Record<string, unknown> {
  return {
    title: activity.name,
    sport: activity.type,
    format: "activity",
    startedAt: activity.startDate,
    durationSeconds: activity.movingTimeSeconds,
    movingTimeSeconds: activity.movingTimeSeconds,
    distanceMeters: activity.distanceMeters,
    averageHeartRate: activity.averageHeartRate,
    maxHeartRate: null,
    averagePowerWatts: activity.averageWatts,
    maxPowerWatts: null,
    averageSpeedMps: activity.averageSpeedMps,
    elevationGainMeters: activity.elevationGainMeters,
    calories: null,
    trainingLoad: activity.trainingLoad,
  };
}

/** Summary object passed to custom metric formulas for an activity detail. */
export function activityDetailMetricSummary(
  detail: ActivityDetail,
): Record<string, unknown> {
  return {
    title: detail.name,
    sport: detail.type,
    format: "activity",
    startedAt: detail.startDate,
    durationSeconds: detail.elapsedTimeSeconds,
    movingTimeSeconds: detail.movingTimeSeconds,
    distanceMeters: detail.distanceMeters,
    averageHeartRate: detail.averageHeartRate,
    maxHeartRate: detail.maxHeartRate,
    averagePowerWatts: detail.averageWatts,
    maxPowerWatts: detail.maxWatts,
    averageSpeedMps: detail.averageSpeedMps,
    elevationGainMeters: detail.elevationGainMeters,
    calories: detail.calories,
    trainingLoad: detail.trainingLoad,
  };
}

/** Summary object passed to custom metric formulas for an uploaded file. */
export function activityFileMetricSummary(
  file: ActivityFileSummary,
): Record<string, unknown> {
  return {
    title: file.title,
    sport: file.sport,
    format: file.format,
    startedAt: file.startedAt,
    durationSeconds: file.durationSeconds,
    movingTimeSeconds: file.movingTimeSeconds,
    distanceMeters: file.distanceMeters,
    averageHeartRate: file.averageHeartRate,
    maxHeartRate: file.maxHeartRate,
    averagePowerWatts: file.averagePowerWatts,
    maxPowerWatts: file.maxPowerWatts,
    averageSpeedMps: file.averageSpeedMps,
    elevationGainMeters: file.elevationGainMeters,
    calories: file.calories,
    trainingLoad: file.trainingLoad,
  };
}

/** Overlay trace for a provider or saved activity with chart-ready streams. */
export function activityOverlayTrace(
  key: string,
  activity: ActivitySummary,
  streams: ActivityStreams,
): OverlayTrace {
  return {
    id: key,
    label: activity.name,
    source: "activity",
    sport: activity.type,
    startedAt: activity.startDate,
    durationSeconds: activity.movingTimeSeconds,
    distanceMeters: activity.distanceMeters,
    averageHeartRate: activity.averageHeartRate,
    averagePowerWatts: activity.averageWatts,
    streams,
  };
}
