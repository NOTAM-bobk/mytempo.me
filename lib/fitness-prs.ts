import { getActivityDateKey } from "@/lib/calendar";
import type { DateKey } from "@/lib/date-keys";
import type { ActivitySummary } from "@/lib/intervals/types";
import { getSportGroup } from "@/lib/sports";

export type PrSportGroup = "run" | "ride" | "swim";

export type PrDistance = {
  id: string;
  label: string;
  distanceMeters: number;
};

/** Standard distances for activity personal records, by sport. */
export const PR_DISTANCES: Record<PrSportGroup, readonly PrDistance[]> = {
  run: [
    { id: "run-1k", label: "1K", distanceMeters: 1_000 },
    { id: "run-5k", label: "5K", distanceMeters: 5_000 },
    { id: "run-10k", label: "10K", distanceMeters: 10_000 },
    { id: "run-half", label: "Half marathon", distanceMeters: 21_097.5 },
    { id: "run-marathon", label: "Marathon", distanceMeters: 42_195 },
  ],
  ride: [
    { id: "ride-10k", label: "10K", distanceMeters: 10_000 },
    { id: "ride-25k", label: "25K", distanceMeters: 25_000 },
    { id: "ride-40k", label: "40K", distanceMeters: 40_000 },
    { id: "ride-80k", label: "80K", distanceMeters: 80_000 },
    { id: "ride-100k", label: "100K", distanceMeters: 100_000 },
  ],
  swim: [
    { id: "swim-100m", label: "100 m", distanceMeters: 100 },
    { id: "swim-400m", label: "400 m", distanceMeters: 400 },
    { id: "swim-1500m", label: "1500 m", distanceMeters: 1_500 },
  ],
};

export type PersonalRecord = {
  id: string;
  label: string;
  distanceMeters: number;
  /** Best estimated time for the distance, in seconds. */
  timeSeconds: number;
  /** The session that holds the best time. */
  activity: ActivitySummary;
  date: DateKey | null;
};

export type SportPersonalRecords = {
  group: PrSportGroup;
  label: string;
  records: PersonalRecord[];
};

const SPORT_ORDER: readonly PrSportGroup[] = ["run", "ride", "swim"];
const SPORT_LABELS: Record<PrSportGroup, string> = {
  run: "Running",
  ride: "Cycling",
  swim: "Swimming",
};

/**
 * Estimate the time a session would take at a shorter or equal distance.
 * Returns null when the session is shorter than the target distance or has
 * no usable distance or time. Longer sessions scale down by moving speed.
 */
export function estimateTimeForDistance(
  movingTimeSeconds: number | null | undefined,
  activityDistanceMeters: number | null | undefined,
  targetMeters: number,
): number | null {
  if (
    typeof movingTimeSeconds !== "number" ||
    typeof activityDistanceMeters !== "number" ||
    !Number.isFinite(movingTimeSeconds) ||
    !Number.isFinite(activityDistanceMeters) ||
    !Number.isFinite(targetMeters)
  ) {
    return null;
  }
  if (
    movingTimeSeconds <= 0 ||
    activityDistanceMeters < targetMeters ||
    targetMeters <= 0
  ) {
    return null;
  }
  return movingTimeSeconds * (targetMeters / activityDistanceMeters);
}

/** Clock time for a personal record, such as 22:14 or 1:45:30. */
export function formatPersonalRecordTime(seconds: number): string {
  const total = Math.max(0, Math.round(seconds));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  const paddedSeconds = String(secs).padStart(2, "0");
  return hours > 0
    ? `${hours}:${String(minutes).padStart(2, "0")}:${paddedSeconds}`
    : `${minutes}:${paddedSeconds}`;
}

/**
 * Best times at standard distances for running, riding, and swimming, from
 * all-time activity summaries. Limited Strava stubs are skipped. A sport is
 * left out when no session reaches its shortest distance.
 */
export function buildPersonalRecords(
  activities: readonly ActivitySummary[],
): SportPersonalRecords[] {
  const best = new Map<string, PersonalRecord>();

  for (const activity of activities) {
    if (activity.limited) continue;
    const distance = activity.distanceMeters;
    const time = activity.movingTimeSeconds;
    if (distance === null || time === null || distance <= 0 || time <= 0) {
      continue;
    }
    const group = getSportGroup(activity.type);
    if (group !== "run" && group !== "ride" && group !== "swim") continue;

    for (const target of PR_DISTANCES[group]) {
      const estimate = estimateTimeForDistance(
        time,
        distance,
        target.distanceMeters,
      );
      if (estimate === null) continue;
      const existing = best.get(target.id);
      if (!existing || estimate < existing.timeSeconds) {
        best.set(target.id, {
          id: target.id,
          label: target.label,
          distanceMeters: target.distanceMeters,
          timeSeconds: estimate,
          activity,
          date: getActivityDateKey(activity),
        });
      }
    }
  }

  return SPORT_ORDER.map((group) => ({
    group,
    label: SPORT_LABELS[group],
    records: PR_DISTANCES[group]
      .map((target) => best.get(target.id))
      .filter((record): record is PersonalRecord => record !== undefined),
  })).filter((sport) => sport.records.length > 0);
}
