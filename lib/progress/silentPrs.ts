import { getActivityDateKey } from "@/lib/calendar";
import { addDays, type DateKey } from "@/lib/date-keys";
import type { GarminDay } from "@/lib/garmin/types";
import type {
  ActivityStreams,
  ActivitySummary,
  ActivityZoneSummary,
  WellnessDay,
} from "@/lib/intervals/types";
import { getSportGroup } from "@/lib/sports";
import {
  formatDistanceShort,
  formatDuration,
  formatElevation,
  formatPace,
  formatSwimPace,
  type UnitSystem,
} from "@/lib/units";
import { getPrimaryZoneSet } from "./compliance";
import { buildRecoverySamples } from "./recovery";
import type { SilentPr } from "./types";

export type SilentPrInput = {
  today: DateKey;
  unitSystem: UnitSystem;
  activities: readonly ActivitySummary[];
  wellness: readonly WellnessDay[];
  garminDays: readonly GarminDay[];
  zoneSummaries: readonly ActivityZoneSummary[];
};

/** Non-test efforts only: race names and time trials are left out. */
const TEST_EFFORT_PATTERN = /\b(race|parkrun|time\s*trial|tt|test)\b/i;

const MIN_20M_SECONDS = 20 * 60;
const MAX_20M_SECONDS = 75 * 60;
const MIN_AEROBIC_SECONDS = 45 * 60;
const MIN_LONG_RUN_METERS = 8_000;
const MIN_LONG_RIDE_METERS = 20_000;
const MIN_CLIMB_METERS = 100;
const MIN_SWIM_METERS = 1_000;
const MIN_WEEK_LOAD = 100;
const CLIMB_GROUPS = new Set(["run", "ride", "walk"]);

function isUsablePastActivity(
  activity: ActivitySummary,
  today: DateKey,
): DateKey | null {
  if (activity.limited) return null;
  const day = getActivityDateKey(activity);
  if (!day || day > today) return null;
  return day;
}

function isDeliberateTest(name: string): boolean {
  return TEST_EFFORT_PATTERN.test(name);
}

/* -------------------------------------------------------------------------- */
/* Power / threshold pace at low heart rate                                   */
/* -------------------------------------------------------------------------- */

function detectPowerHrPr(
  input: SilentPrInput,
  zones: ReadonlyMap<string, ActivityZoneSummary>,
): SilentPr | null {
  let bestRide: { activity: ActivitySummary; day: DateKey } | null = null;
  let bestRun: { activity: ActivitySummary; day: DateKey } | null = null;

  for (const activity of input.activities) {
    const day = isUsablePastActivity(activity, input.today);
    if (!day) continue;
    const moving = activity.movingTimeSeconds ?? 0;
    if (moving < MIN_20M_SECONDS || moving > MAX_20M_SECONDS) continue;
    const hr = activity.averageHeartRate ?? 0;
    if (hr <= 0) continue;
    const group = getSportGroup(activity.type);
    if (group === "ride" && (activity.averageWatts ?? 0) > 0) {
      const watts = activity.averageWatts!;
      if (
        !bestRide ||
        watts > (bestRide.activity.averageWatts ?? 0) ||
        (watts === bestRide.activity.averageWatts &&
          hr < (bestRide.activity.averageHeartRate ?? Infinity))
      ) {
        bestRide = { activity, day };
      }
    } else if (group === "run" && (activity.averageSpeedMps ?? 0) > 0) {
      const speed = activity.averageSpeedMps!;
      if (
        !bestRun ||
        speed > (bestRun.activity.averageSpeedMps ?? 0) ||
        (speed === bestRun.activity.averageSpeedMps &&
          hr < (bestRun.activity.averageHeartRate ?? Infinity))
      ) {
        bestRun = { activity, day };
      }
    }
  }

  // Prefer power when rides have qualifying efforts; otherwise use pace.
  void zones;
  if (bestRide) {
    const watts = Math.round(bestRide.activity.averageWatts ?? 0);
    const hr = Math.round(bestRide.activity.averageHeartRate ?? 0);
    return {
      id: `power_hr_20m:${bestRide.activity.id}`,
      type: "power_hr_20m",
      title: "Best 20-minute power",
      metricLabel: `${watts} W @ ${hr} bpm`,
      achievedDateIso: bestRide.day,
      activityId: bestRide.activity.id,
    };
  }
  if (bestRun) {
    const speed = bestRun.activity.averageSpeedMps ?? 0;
    const hr = Math.round(bestRun.activity.averageHeartRate ?? 0);
    return {
      id: `power_hr_20m:${bestRun.activity.id}`,
      type: "power_hr_20m",
      title: "Threshold pace at low heart rate",
      metricLabel: `${formatPace(1_000 / speed, input.unitSystem)} @ ${hr} bpm`,
      achievedDateIso: bestRun.day,
      activityId: bestRun.activity.id,
    };
  }
  return null;
}

/* -------------------------------------------------------------------------- */
/* Fastest 5K block inside a longer training run                              */
/* -------------------------------------------------------------------------- */

function detectFastest5kPr(input: SilentPrInput): SilentPr | null {
  let best: { activity: ActivitySummary; day: DateKey; pacePerKm: number } | null =
    null;

  for (const activity of input.activities) {
    const day = isUsablePastActivity(activity, input.today);
    if (!day) continue;
    if (getSportGroup(activity.type) !== "run") continue;
    if (isDeliberateTest(activity.name)) continue;
    const distance = activity.distanceMeters ?? 0;
    const moving = activity.movingTimeSeconds ?? 0;
    if (distance < 5_000 || distance > 7_500 || moving <= 0) continue;
    const pacePerKm = moving / (distance / 1_000);
    if (!best || pacePerKm < best.pacePerKm) {
      best = { activity, day, pacePerKm };
    }
  }

  if (!best) return null;
  const distance = best.activity.distanceMeters ?? 5_000;
  const moving = best.activity.movingTimeSeconds ?? 0;
  const estimated5k = (moving * 5_000) / distance;
  return {
    id: `fastest_5k_block:${best.activity.id}`,
    type: "fastest_5k_block",
    title: "Fastest 5K block",
    metricLabel: `${formatDuration(estimated5k)} · ${formatPace(best.pacePerKm, input.unitSystem)}`,
    achievedDateIso: best.day,
    activityId: best.activity.id,
  };
}

/* -------------------------------------------------------------------------- */
/* Lowest 7-day resting heart rate                                            */
/* -------------------------------------------------------------------------- */

type RollingRhr = { date: DateKey; value: number };

function rollingRestingHeartRate(
  samples: ReturnType<typeof buildRecoverySamples>,
): RollingRhr[] {
  const byDate = new Map<DateKey, number>();
  for (const sample of samples) {
    if (
      sample.restingHeartRate !== null &&
      sample.restingHeartRate > 0 &&
      Number.isFinite(sample.restingHeartRate)
    ) {
      byDate.set(sample.date, sample.restingHeartRate);
    }
  }
  const dates = [...byDate.keys()].sort();
  if (dates.length === 0) return [];
  const first = dates[0]!;
  const last = dates[dates.length - 1]!;
  const rolling: RollingRhr[] = [];
  let cursor = first;
  let guard = 0;
  while (cursor <= last && guard < 400) {
    let sum = 0;
    let count = 0;
    for (let offset = 0; offset < 7; offset += 1) {
      const value = byDate.get(addDays(cursor, -offset));
      if (value !== undefined) {
        sum += value;
        count += 1;
      }
    }
    if (count >= 3) rolling.push({ date: cursor, value: sum / count });
    cursor = addDays(cursor, 1);
    guard += 1;
  }
  return rolling;
}

function detectLowestRhrPr(input: SilentPrInput): SilentPr | null {
  const samples = buildRecoverySamples(input.wellness, input.garminDays);
  const rolling = rollingRestingHeartRate(samples);
  if (rolling.length === 0) return null;

  const recentFrom = addDays(input.today, -29);
  const priorFrom = addDays(input.today, -59);
  const priorTo = addDays(input.today, -30);

  let recentBest: RollingRhr | null = null;
  let priorBest: number | null = null;
  for (const point of rolling) {
    if (point.date > input.today) continue;
    if (point.date >= recentFrom) {
      if (!recentBest || point.value < recentBest.value) recentBest = point;
    } else if (point.date >= priorFrom && point.date <= priorTo) {
      if (priorBest === null || point.value < priorBest) priorBest = point.value;
    }
  }

  if (!recentBest) return null;
  if (priorBest !== null && recentBest.value >= priorBest - 0.05) return null;

  return {
    id: `lowest_rhr_7d:${recentBest.date}`,
    type: "lowest_rhr_7d",
    title: "Lowest 7-day resting heart rate",
    metricLabel: `${Math.round(recentBest.value)} bpm · 7-day average`,
    achievedDateIso: recentBest.date,
  };
}

/* -------------------------------------------------------------------------- */
/* Best aerobic efficiency on a Zone 2 session                                */
/* -------------------------------------------------------------------------- */

function isEasySession(
  activity: ActivitySummary,
  zoneSummary: ActivityZoneSummary | undefined,
): boolean {
  const set = getPrimaryZoneSet(zoneSummary);
  if (set) {
    let total = 0;
    let easy = 0;
    for (const bucket of set.buckets) {
      const seconds = Math.max(0, bucket.seconds);
      total += seconds;
      if (bucket.zone <= 2) easy += seconds;
    }
    if (total > 0) return easy / total >= 0.85;
  }
  const moving = activity.movingTimeSeconds ?? 0;
  const load = activity.trainingLoad ?? 0;
  if (moving > 0 && load > 0) return load / (moving / 3_600) <= 55;
  return false;
}

function detectAerobicEfficiencyPrs(
  input: SilentPrInput,
  zones: ReadonlyMap<string, ActivityZoneSummary>,
): SilentPr[] {
  type Candidate = {
    activity: ActivitySummary;
    day: DateKey;
    efficiency: number;
    label: string;
  };
  let bestRide: Candidate | null = null;
  let bestRun: Candidate | null = null;

  for (const activity of input.activities) {
    const day = isUsablePastActivity(activity, input.today);
    if (!day) continue;
    const moving = activity.movingTimeSeconds ?? 0;
    if (moving < MIN_AEROBIC_SECONDS) continue;
    const hr = activity.averageHeartRate ?? 0;
    if (hr <= 0) continue;
    if (!isEasySession(activity, zones.get(activity.id))) continue;
    const group = getSportGroup(activity.type);

    if (group === "ride" && (activity.averageWatts ?? 0) > 0) {
      const watts = activity.averageWatts!;
      const efficiency = watts / hr;
      if (!bestRide || efficiency > bestRide.efficiency) {
        bestRide = {
          activity,
          day,
          efficiency,
          label: `${efficiency.toFixed(2)} W/bpm @ ${Math.round(hr)} bpm`,
        };
      }
    } else if (group === "run" && (activity.averageSpeedMps ?? 0) > 0) {
      const speed = activity.averageSpeedMps!;
      const efficiency = (speed * 60) / hr;
      if (!bestRun || efficiency > bestRun.efficiency) {
        bestRun = {
          activity,
          day,
          efficiency,
          label: `${efficiency.toFixed(2)} m/beat @ ${Math.round(hr)} bpm`,
        };
      }
    }
  }

  const results: SilentPr[] = [];
  if (bestRide) {
    results.push({
      id: `aerobic_efficiency:${bestRide.activity.id}`,
      type: "aerobic_efficiency",
      title: "Best aerobic efficiency on a Zone 2 ride",
      metricLabel: bestRide.label,
      achievedDateIso: bestRide.day,
      activityId: bestRide.activity.id,
    });
  }
  if (bestRun) {
    results.push({
      id: `aerobic_efficiency:${bestRun.activity.id}`,
      type: "aerobic_efficiency",
      title: "Best aerobic efficiency on a Zone 2 run",
      metricLabel: bestRun.label,
      achievedDateIso: bestRun.day,
      activityId: bestRun.activity.id,
    });
  }
  return results;
}

/* -------------------------------------------------------------------------- */
/* Fastest 10K block inside a longer training run                             */
/* -------------------------------------------------------------------------- */

function detectFastest10kPr(input: SilentPrInput): SilentPr | null {
  let best: { activity: ActivitySummary; day: DateKey; pacePerKm: number } | null =
    null;

  for (const activity of input.activities) {
    const day = isUsablePastActivity(activity, input.today);
    if (!day) continue;
    if (getSportGroup(activity.type) !== "run") continue;
    if (isDeliberateTest(activity.name)) continue;
    const distance = activity.distanceMeters ?? 0;
    const moving = activity.movingTimeSeconds ?? 0;
    if (distance < 10_000 || distance > 15_000 || moving <= 0) continue;
    const pacePerKm = moving / (distance / 1_000);
    if (
      !best ||
      pacePerKm < best.pacePerKm ||
      (pacePerKm === best.pacePerKm && activity.id < best.activity.id)
    ) {
      best = { activity, day, pacePerKm };
    }
  }

  if (!best) return null;
  const distance = best.activity.distanceMeters ?? 10_000;
  const moving = best.activity.movingTimeSeconds ?? 0;
  const estimated10k = (moving * 10_000) / distance;
  return {
    id: `fastest_10k_block:${best.activity.id}`,
    type: "fastest_10k_block",
    title: "Fastest 10K block",
    metricLabel: `${formatDuration(estimated10k)} · ${formatPace(best.pacePerKm, input.unitSystem)}`,
    achievedDateIso: best.day,
    activityId: best.activity.id,
  };
}

/* -------------------------------------------------------------------------- */
/* Longest run and longest ride                                               */
/* -------------------------------------------------------------------------- */

function detectLongestBySport(
  input: SilentPrInput,
  args: {
    type: "longest_run" | "longest_ride";
    group: "run" | "ride";
    minMeters: number;
    title: string;
  },
): SilentPr | null {
  let best: { activity: ActivitySummary; day: DateKey; distance: number } | null =
    null;

  for (const activity of input.activities) {
    const day = isUsablePastActivity(activity, input.today);
    if (!day) continue;
    if (getSportGroup(activity.type) !== args.group) continue;
    const distance = activity.distanceMeters ?? 0;
    if (distance < args.minMeters) continue;
    if (
      !best ||
      distance > best.distance ||
      (distance === best.distance && activity.id < best.activity.id)
    ) {
      best = { activity, day, distance };
    }
  }

  if (!best) return null;
  return {
    id: `${args.type}:${best.activity.id}`,
    type: args.type,
    title: args.title,
    metricLabel: formatDistanceShort(best.distance, input.unitSystem),
    achievedDateIso: best.day,
    activityId: best.activity.id,
  };
}

/* -------------------------------------------------------------------------- */
/* Biggest climb in one session                                               */
/* -------------------------------------------------------------------------- */

function detectBiggestClimbPr(input: SilentPrInput): SilentPr | null {
  let best: { activity: ActivitySummary; day: DateKey; elevation: number } | null =
    null;

  for (const activity of input.activities) {
    const day = isUsablePastActivity(activity, input.today);
    if (!day) continue;
    if (!CLIMB_GROUPS.has(getSportGroup(activity.type))) continue;
    const elevation = activity.elevationGainMeters ?? 0;
    if (!Number.isFinite(elevation) || elevation < MIN_CLIMB_METERS) continue;
    if (
      !best ||
      elevation > best.elevation ||
      (elevation === best.elevation && activity.id < best.activity.id)
    ) {
      best = { activity, day, elevation };
    }
  }

  if (!best) return null;
  return {
    id: `biggest_climb:${best.activity.id}`,
    type: "biggest_climb",
    title: "Biggest climb",
    metricLabel: `${formatElevation(best.elevation, input.unitSystem)} climb`,
    achievedDateIso: best.day,
    activityId: best.activity.id,
  };
}

/* -------------------------------------------------------------------------- */
/* Best swim pace over at least 1000 m                                        */
/* -------------------------------------------------------------------------- */

function detectBestSwimPacePr(input: SilentPrInput): SilentPr | null {
  let best: { activity: ActivitySummary; day: DateKey; pacePer100: number } | null =
    null;

  for (const activity of input.activities) {
    const day = isUsablePastActivity(activity, input.today);
    if (!day) continue;
    if (getSportGroup(activity.type) !== "swim") continue;
    const distance = activity.distanceMeters ?? 0;
    const moving = activity.movingTimeSeconds ?? 0;
    if (distance < MIN_SWIM_METERS || moving <= 0) continue;
    const pacePer100 = moving / (distance / 100);
    if (
      !best ||
      pacePer100 < best.pacePer100 ||
      (pacePer100 === best.pacePer100 && activity.id < best.activity.id)
    ) {
      best = { activity, day, pacePer100 };
    }
  }

  if (!best) return null;
  return {
    id: `best_swim_pace:${best.activity.id}`,
    type: "best_swim_pace",
    title: "Best swim pace",
    metricLabel: `${formatSwimPace(best.pacePer100, input.unitSystem)} · ${formatDistanceShort(best.activity.distanceMeters ?? 0, input.unitSystem)}`,
    achievedDateIso: best.day,
    activityId: best.activity.id,
  };
}

/* -------------------------------------------------------------------------- */
/* Biggest 7-day training load                                                */
/* -------------------------------------------------------------------------- */

function detectBiggestWeekPr(input: SilentPrInput): SilentPr | null {
  const loadByDay = new Map<DateKey, number>();
  for (const activity of input.activities) {
    const day = isUsablePastActivity(activity, input.today);
    if (!day) continue;
    const load = activity.trainingLoad ?? 0;
    if (!Number.isFinite(load) || load <= 0) continue;
    loadByDay.set(day, (loadByDay.get(day) ?? 0) + load);
  }
  const days = [...loadByDay.keys()].sort();

  let best: { day: DateKey; load: number } | null = null;
  for (const endDay of days) {
    const startDay = addDays(endDay, -6);
    let sum = 0;
    for (const day of days) {
      if (day < startDay) continue;
      if (day > endDay) break;
      sum += loadByDay.get(day) ?? 0;
    }
    if (sum < MIN_WEEK_LOAD) continue;
    if (!best || sum > best.load) best = { day: endDay, load: sum };
  }

  if (!best) return null;
  return {
    id: `biggest_week:${best.day}`,
    type: "biggest_week",
    title: "Biggest training week",
    metricLabel: `${Math.round(best.load).toLocaleString("en-US")} load · 7 days`,
    achievedDateIso: best.day,
  };
}

/**
 * Detect the current silent PRs (efficiency wins) from synced data. Each PR
 * has a stable id tied to the activity or date that earned it.
 */
export function detectSilentPrs(input: SilentPrInput): SilentPr[] {
  const zones = new Map<string, ActivityZoneSummary>();
  for (const summary of input.zoneSummaries) zones.set(summary.id, summary);

  const results: SilentPr[] = [];
  const power = detectPowerHrPr(input, zones);
  if (power) results.push(power);
  const fast5k = detectFastest5kPr(input);
  if (fast5k) results.push(fast5k);
  const fast10k = detectFastest10kPr(input);
  if (fast10k) results.push(fast10k);
  const longestRun = detectLongestBySport(input, {
    type: "longest_run",
    group: "run",
    minMeters: MIN_LONG_RUN_METERS,
    title: "Longest run",
  });
  if (longestRun) results.push(longestRun);
  const longestRide = detectLongestBySport(input, {
    type: "longest_ride",
    group: "ride",
    minMeters: MIN_LONG_RIDE_METERS,
    title: "Longest ride",
  });
  if (longestRide) results.push(longestRide);
  const climb = detectBiggestClimbPr(input);
  if (climb) results.push(climb);
  const swim = detectBestSwimPacePr(input);
  if (swim) results.push(swim);
  const week = detectBiggestWeekPr(input);
  if (week) results.push(week);
  const rhr = detectLowestRhrPr(input);
  if (rhr) results.push(rhr);
  results.push(...detectAerobicEfficiencyPrs(input, zones));

  return results.sort(
    (a, b) =>
      b.achievedDateIso.localeCompare(a.achievedDateIso) ||
      a.id.localeCompare(b.id),
  );
}

/* -------------------------------------------------------------------------- */
/* Negative split detection from activity streams                             */
/* -------------------------------------------------------------------------- */

export type NegativeSplitResult = {
  detected: boolean;
  firstHalfSpeedMps: number | null;
  secondHalfSpeedMps: number | null;
  firstHalfHeartRate: number | null;
  secondHalfHeartRate: number | null;
};

/**
 * A negative split finishes the second half faster than the first with
 * controlled heart rate: second-half speed at least 0.5% higher, and
 * second-half average heart rate no more than 2 bpm above the first half.
 */
export function detectNegativeSplit(
  streams: ActivityStreams,
): NegativeSplitResult {
  const empty: NegativeSplitResult = {
    detected: false,
    firstHalfSpeedMps: null,
    secondHalfSpeedMps: null,
    firstHalfHeartRate: null,
    secondHalfHeartRate: null,
  };
  const count = streams.time.length;
  if (count < 20) return empty;
  const startTime = streams.time[0];
  const endTime = streams.time[count - 1];
  if (startTime === undefined || endTime === undefined) return empty;
  const duration = endTime - startTime;
  if (duration < 20 * 60) return empty;
  const midpoint = startTime + duration / 2;

  let firstSpeedTime = 0;
  let secondSpeedTime = 0;
  let firstSpeedSum = 0;
  let secondSpeedSum = 0;
  let firstHrTime = 0;
  let secondHrTime = 0;
  let firstHrSum = 0;
  let secondHrSum = 0;

  for (let index = 1; index < count; index += 1) {
    const previousTime = streams.time[index - 1];
    const currentTime = streams.time[index];
    if (previousTime === undefined || currentTime === undefined) continue;
    const delta = currentTime - previousTime;
    if (delta <= 0 || delta > 60) continue;
    const intervalMid = (previousTime + currentTime) / 2;
    const inFirstHalf = intervalMid < midpoint;

    const speed = streams.speed[index] ?? streams.speed[index - 1];
    if (speed !== null && speed !== undefined && speed > 0) {
      if (inFirstHalf) {
        firstSpeedSum += speed * delta;
        firstSpeedTime += delta;
      } else {
        secondSpeedSum += speed * delta;
        secondSpeedTime += delta;
      }
    }
    const heartRate =
      streams.heartrate[index] ?? streams.heartrate[index - 1];
    if (heartRate !== null && heartRate !== undefined && heartRate > 0) {
      if (inFirstHalf) {
        firstHrSum += heartRate * delta;
        firstHrTime += delta;
      } else {
        secondHrSum += heartRate * delta;
        secondHrTime += delta;
      }
    }
  }

  if (
    firstSpeedTime <= 0 ||
    secondSpeedTime <= 0 ||
    firstHrTime <= 0 ||
    secondHrTime <= 0
  ) {
    return empty;
  }

  const firstHalfSpeedMps = firstSpeedSum / firstSpeedTime;
  const secondHalfSpeedMps = secondSpeedSum / secondSpeedTime;
  const firstHalfHeartRate = firstHrSum / firstHrTime;
  const secondHalfHeartRate = secondHrSum / secondHrTime;
  const speedGain = secondHalfSpeedMps / firstHalfSpeedMps - 1;
  const detected =
    firstHalfSpeedMps > 0 &&
    speedGain >= 0.005 &&
    secondHalfHeartRate <= firstHalfHeartRate + 2;

  return {
    detected,
    firstHalfSpeedMps,
    secondHalfSpeedMps,
    firstHalfHeartRate,
    secondHalfHeartRate,
  };
}
