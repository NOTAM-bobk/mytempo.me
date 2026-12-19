import { addDays, type DateKey } from "@/lib/date-keys";
import type { GarminDay, GarminInsights } from "@/lib/garmin/types";
import { getSportLabel } from "@/lib/sports";
import { demoActivities, demoTodayKey, demoWellnessDay } from "./data";

/** Garmin-style recovery sample for the demo session's date range. */
export function buildDemoGarminInsights(
  start: DateKey,
  end: DateKey,
  todayKey?: DateKey,
): GarminInsights {
  const today = todayKey ?? demoTodayKey();
  const days: GarminDay[] = [];
  let cursor = start;
  for (let guard = 0; guard < 64 && cursor <= end; guard += 1) {
    const wellness = demoWellnessDay(cursor);
    const index = guard;
    const wave = Math.sin(index / 2.5);
    const sleep = wellness?.sleepSeconds ?? 27_000;
    days.push({
      date: cursor,
      steps: wellness?.steps ?? 9000,
      stepGoal: 10_000,
      floors: Math.round(9 + wave * 3),
      calories: Math.round(2350 + wave * 220),
      restingHeartRate: wellness?.restingHeartRate ?? 52,
      minHeartRate: 46 + Math.round(wave),
      maxHeartRate: Math.round(158 + Math.cos(index / 2) * 14),
      stress: Math.round(28 + wave * 8),
      bodyBattery: Math.round(72 + wave * 14),
      spo2: 97,
      sleepSeconds: sleep,
      deepSleepSeconds: Math.round(sleep * 0.19),
      lightSleepSeconds: Math.round(sleep * 0.54),
      remSleepSeconds: Math.round(sleep * 0.21),
      awakeSeconds: Math.round(sleep * 0.06),
      sleepScore: wellness?.sleepScore ?? 82,
      hrv: wellness?.hrv ?? 64,
      hrvWeeklyAvg: 62,
      hrvStatus: wave < -0.4 ? "Low" : "Balanced",
      hrvBaselineLow: 54,
      hrvBaselineHigh: 72,
    });
    cursor = addDays(cursor, 1);
  }

  const activities = demoActivities(start, end, today)
    .slice(-20)
    .reverse()
    .map((activity) => ({
      id: activity.id,
      name: activity.name,
      sport: getSportLabel(activity.type),
      startedAt: activity.startDate ?? activity.startDateLocal ?? start,
      distanceMeters: activity.distanceMeters,
      durationSeconds: activity.movingTimeSeconds,
      movingSeconds: activity.movingTimeSeconds,
      averageHeartRate: activity.averageHeartRate,
      maxHeartRate:
        activity.averageHeartRate !== null
          ? activity.averageHeartRate + 18
          : null,
      calories:
        activity.movingTimeSeconds !== null
          ? Math.round((activity.movingTimeSeconds / 60) * 10)
          : null,
      elevationGainMeters: activity.elevationGainMeters,
      trainingLoad: activity.trainingLoad,
      averagePower: activity.averageWatts,
    }));

  return {
    profile: { displayName: "Alex Morgan" },
    range: { start, end },
    days,
    activities,
    partial: false,
    fetchedAt: new Date().toISOString(),
  };
}
