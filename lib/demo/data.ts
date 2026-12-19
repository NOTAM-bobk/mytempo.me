import {
  addDays,
  dateKeyFromLocalDate,
  isValidDateKey,
  weekdayOfKey,
  type DateKey,
} from "@/lib/date-keys";
import type { ActivitySummary } from "@/lib/intervals/types";

export type DemoWellnessDay = {
  sleepSeconds: number;
  steps: number;
  restingHeartRate: number;
  sleepScore: number;
  hrv: number;
};

type DemoSession = {
  name: string;
  type: string;
  startHour: number;
  startMinute: number;
  distanceMeters: number;
  movingTimeSeconds: number;
  elevationGainMeters: number;
  averageHeartRate: number;
  averageWatts: number | null;
  trainingLoad: number;
};

/** Local date key for the viewer's today. */
export function demoTodayKey(): DateKey {
  return dateKeyFromLocalDate(new Date());
}

/**
 * One repeatable sample training week for the demo athlete. Every seven-day
 * period has five sessions: three runs (42 km), one ride, and one strength
 * session, with a total training load of 312.
 */
function sessionsForWeekday(weekday: number): DemoSession[] {
  switch (weekday) {
    case 2: {
      // Tuesday: intervals
      return [
        {
          name: "Intervals 10 km",
          type: "Run",
          startHour: 6,
          startMinute: 30,
          distanceMeters: 10_000,
          movingTimeSeconds: 3_000,
          elevationGainMeters: 35,
          averageHeartRate: 162,
          averageWatts: null,
          trainingLoad: 64,
        },
      ];
    }
    case 3: {
      // Wednesday: endurance ride
      return [
        {
          name: "Endurance ride",
          type: "Ride",
          startHour: 17,
          startMinute: 15,
          distanceMeters: 35_000,
          movingTimeSeconds: 4_800,
          elevationGainMeters: 280,
          averageHeartRate: 128,
          averageWatts: 172,
          trainingLoad: 52,
        },
      ];
    }
    case 4: {
      // Thursday: tempo run
      return [
        {
          name: "Tempo 14 km",
          type: "Run",
          startHour: 6,
          startMinute: 45,
          distanceMeters: 14_000,
          movingTimeSeconds: 3_900,
          elevationGainMeters: 60,
          averageHeartRate: 157,
          averageWatts: null,
          trainingLoad: 76,
        },
      ];
    }
    case 5: {
      // Friday: strength
      return [
        {
          name: "Strength session",
          type: "WeightTraining",
          startHour: 18,
          startMinute: 0,
          distanceMeters: 0,
          movingTimeSeconds: 2_700,
          elevationGainMeters: 0,
          averageHeartRate: 105,
          averageWatts: null,
          trainingLoad: 22,
        },
      ];
    }
    case 6: {
      // Saturday: long run
      return [
        {
          name: "Long run 18 km",
          type: "Run",
          startHour: 8,
          startMinute: 0,
          distanceMeters: 18_000,
          movingTimeSeconds: 5_940,
          elevationGainMeters: 170,
          averageHeartRate: 141,
          averageWatts: null,
          trainingLoad: 98,
        },
      ];
    }
    default:
      // Sunday and Monday: rest.
      return [];
  }
}

function pad2(value: number): string {
  return String(value).padStart(2, "0");
}

function buildActivity(
  day: DateKey,
  session: DemoSession,
  index: number,
): ActivitySummary {
  const clock = `${pad2(session.startHour)}:${pad2(session.startMinute)}:00`;
  const movingTimeSeconds = session.movingTimeSeconds;
  const averageSpeedMps =
    session.distanceMeters > 0 && movingTimeSeconds > 0
      ? session.distanceMeters / movingTimeSeconds
      : null;
  return {
    id: `demo-${day}-${index}`,
    name: session.name,
    startDateLocal: `${day}T${clock}`,
    startDate: `${day}T${clock}Z`,
    type: session.type,
    distanceMeters: session.distanceMeters,
    movingTimeSeconds,
    elevationGainMeters: session.elevationGainMeters,
    averageSpeedMps,
    averageHeartRate: session.averageHeartRate,
    averageWatts: session.averageWatts,
    trainingLoad: session.trainingLoad,
    limited: false,
  };
}

const DEMO_HISTORY_DAYS = 366;

/**
 * Sample activities between start and end (inclusive), anchored to the demo
 * viewer's today so every week looks current. Sorted oldest first.
 */
export function demoActivities(
  start: DateKey,
  end: DateKey,
  today: DateKey = demoTodayKey(),
): ActivitySummary[] {
  if (
    !isValidDateKey(start) ||
    !isValidDateKey(end) ||
    !isValidDateKey(today) ||
    start > end
  ) {
    return [];
  }
  const activities: ActivitySummary[] = [];
  for (let offset = 0; offset < DEMO_HISTORY_DAYS; offset += 1) {
    const day = addDays(today, -offset);
    if (day < start || day > end) continue;
    const sessions = sessionsForWeekday(weekdayOfKey(day));
    sessions.forEach((session, index) => {
      activities.push(buildActivity(day, session, index));
    });
  }
  return activities.reverse();
}

/**
 * Stable sample wellness values for one day in the demo. Any valid date works
 * so recovery charts look plausible over any range.
 */
export function demoWellnessDay(day: DateKey): DemoWellnessDay | null {
  if (!isValidDateKey(day)) return null;
  const seed = Number(day.replace(/-/g, ""));
  const wave = Math.sin(seed * 0.017);
  const ripple = Math.cos(seed * 0.011);
  return {
    sleepSeconds: Math.round((7.4 + wave * 0.5) * 3_600),
    steps: Math.round(9_500 + ripple * 2_600),
    restingHeartRate: Math.round(52 - wave * 2),
    sleepScore: Math.round(82 + wave * 6),
    hrv: Math.round(64 + wave * 7),
  };
}
