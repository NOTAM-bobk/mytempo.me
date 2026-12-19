import { getActivityDateKey } from "@/lib/calendar";
import { addDays, startOfWeekKey, type DateKey } from "@/lib/date-keys";
import type { GarminDay } from "@/lib/garmin/types";
import type {
  ActivitySummary,
  ActivityZoneSummary,
  CalendarEventSummary,
  WellnessDay,
} from "@/lib/intervals/types";
import { getSportGroup, type SportGroupId } from "@/lib/sports";
import { analyzeWeek, getPrimaryZoneSet } from "./compliance";
import { buildRecoverySamples, scoreRecoveryRange } from "./recovery";
import type { RadarAxis, RadarAxisKey } from "./types";

export type RadarInput = {
  today: DateKey;
  activities: readonly ActivitySummary[];
  events: readonly CalendarEventSummary[];
  wellness: readonly WellnessDay[];
  zoneSummaries: readonly ActivityZoneSummary[];
  garminDays: readonly GarminDay[];
};

type AxisScore = {
  score: number;
  available: boolean;
  note?: string;
};

const AEROBIC_GROUPS: ReadonlySet<SportGroupId> = new Set([
  "run",
  "ride",
  "swim",
  "walk",
]);

/** About five hours a week of aerobic work fills the volume bar. */
export const ENDURANCE_WEEKLY_HOURS_TARGET = 5;
/** Eight high-intensity sessions in 30 days fills the VO2 max bar. */
export const VO2_MAX_SESSION_TARGET = 8;
export const VO2_ZONE_MIN = 4;
export const VO2_ZONE_SHARE = 0.1;
export const VO2_LOAD_PER_HOUR_FALLBACK = 85;

export const RADAR_AXIS_EXPLANATIONS: Record<RadarAxisKey, string> = {
  endurance:
    "Rolling 6 weeks of aerobic time (run, ride, swim, walk) and the share of training in easy zones 1 and 2. About 5 hours a week fills the volume bar.",
  threshold:
    "Your best 20 to 90 minute sustained effort (power or speed) in the last 30 days, compared with the 90 days before it.",
  vo2max:
    "High-intensity sessions in the last 30 days: time in zone 4 or above, measured from zone data. Eight sessions fills the bar.",
  consistency:
    "Average weekly score over the last 8 weeks, with a penalty when week-to-week scores swing widely.",
  recovery:
    "The last 14 days of sleep, HRV against your personal baseline, and resting heart rate trend.",
};

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function zoneMap(
  summaries: readonly ActivityZoneSummary[],
): Map<string, ActivityZoneSummary> {
  const map = new Map<string, ActivityZoneSummary>();
  for (const summary of summaries) map.set(summary.id, summary);
  return map;
}

function scoreEndurance(input: RadarInput, refDate: DateKey): AxisScore {
  const from = addDays(refDate, -41);
  const zones = zoneMap(input.zoneSummaries);
  let aerobicSeconds = 0;
  let easySeconds = 0;
  let zoneSeconds = 0;

  for (const activity of input.activities) {
    if (activity.limited) continue;
    const day = getActivityDateKey(activity);
    if (!day || day < from || day > refDate) continue;
    if (!AEROBIC_GROUPS.has(getSportGroup(activity.type))) continue;
    aerobicSeconds += Math.max(0, activity.movingTimeSeconds ?? 0);
    const set = getPrimaryZoneSet(zones.get(activity.id));
    if (!set) continue;
    for (const bucket of set.buckets) {
      const seconds = Math.max(0, bucket.seconds);
      if (seconds <= 0) continue;
      zoneSeconds += seconds;
      if (bucket.zone <= 2) easySeconds += seconds;
    }
  }

  if (aerobicSeconds <= 0 && zoneSeconds <= 0) {
    return { score: 0, available: false };
  }
  const weeklyHours = aerobicSeconds / 3_600 / 6;
  const volumeScore = clamp(
    (weeklyHours / ENDURANCE_WEEKLY_HOURS_TARGET) * 100,
    0,
    100,
  );
  if (zoneSeconds <= 0) {
    return { score: Math.round(volumeScore), available: true };
  }
  const zone2Score = (easySeconds / zoneSeconds) * 100;
  return {
    score: Math.round(clamp(0.6 * volumeScore + 0.4 * zone2Score, 0, 100)),
    available: true,
  };
}

type Effort = { day: DateKey; group: SportGroupId; value: number };

function collectThresholdEfforts(
  input: RadarInput,
  from: DateKey,
  to: DateKey,
): Effort[] {
  const efforts: Effort[] = [];
  for (const activity of input.activities) {
    if (activity.limited) continue;
    const day = getActivityDateKey(activity);
    if (!day || day < from || day > to) continue;
    const moving = activity.movingTimeSeconds ?? 0;
    if (moving < 20 * 60 || moving > 90 * 60) continue;
    if ((activity.averageHeartRate ?? 0) <= 0) continue;
    const group = getSportGroup(activity.type);
    if (group === "ride" && (activity.averageWatts ?? 0) > 0) {
      efforts.push({ day, group, value: activity.averageWatts! });
    } else if (group === "run" && (activity.averageSpeedMps ?? 0) > 0) {
      efforts.push({ day, group, value: activity.averageSpeedMps! * 1_000 });
    }
  }
  return efforts;
}

function scoreThreshold(input: RadarInput, refDate: DateKey): AxisScore {
  const recentFrom = addDays(refDate, -29);
  const baselineFrom = addDays(refDate, -119);
  const baselineTo = addDays(refDate, -30);
  const efforts = collectThresholdEfforts(input, baselineFrom, refDate);
  if (efforts.length === 0) return { score: 0, available: false };

  // Compare efforts within one sport: the one with the most sessions in the
  // window. This keeps power in watts and pace in m/s from mixing.
  const counts = new Map<SportGroupId, number>();
  for (const effort of efforts) {
    counts.set(effort.group, (counts.get(effort.group) ?? 0) + 1);
  }
  let sport: SportGroupId = "run";
  let bestCount = -1;
  for (const [group, count] of counts) {
    if (count > bestCount || (count === bestCount && group < sport)) {
      sport = group;
      bestCount = count;
    }
  }

  let bestRecent = 0;
  let hasRecent = false;
  let bestBaseline = 0;
  let hasBaseline = false;
  for (const effort of efforts) {
    if (effort.group !== sport) continue;
    if (effort.day >= recentFrom) {
      if (!hasRecent || effort.value > bestRecent) bestRecent = effort.value;
      hasRecent = true;
    } else if (effort.day >= baselineFrom && effort.day <= baselineTo) {
      if (!hasBaseline || effort.value > bestBaseline) bestBaseline = effort.value;
      hasBaseline = true;
    }
  }

  if (!hasRecent) {
    return {
      score: 0,
      available: false,
      note: "No 20+ minute efforts in the last 30 days.",
    };
  }
  if (!hasBaseline || bestBaseline <= 0) {
    return {
      score: 60,
      available: true,
      note: "Building a baseline. Log a few more weeks of efforts to compare.",
    };
  }
  const ratio = bestRecent / bestBaseline;
  return {
    score: clamp(Math.round(70 + (ratio - 1) * 300), 10, 100),
    available: true,
  };
}

function scoreVo2Max(input: RadarInput, refDate: DateKey): AxisScore {
  const from = addDays(refDate, -29);
  const zones = zoneMap(input.zoneSummaries);
  let activityCount = 0;
  let highCount = 0;

  for (const activity of input.activities) {
    if (activity.limited) continue;
    const day = getActivityDateKey(activity);
    if (!day || day < from || day > refDate) continue;
    activityCount += 1;

    const set = getPrimaryZoneSet(zones.get(activity.id));
    let high = false;
    if (set) {
      let total = 0;
      let highSeconds = 0;
      for (const bucket of set.buckets) {
        const seconds = Math.max(0, bucket.seconds);
        total += seconds;
        if (bucket.zone >= VO2_ZONE_MIN) highSeconds += seconds;
      }
      high = total > 0 && highSeconds / total >= VO2_ZONE_SHARE;
    } else {
      const moving = activity.movingTimeSeconds ?? 0;
      const load = activity.trainingLoad ?? 0;
      if (moving >= 15 * 60 && load > 0) {
        high = load / (moving / 3_600) >= VO2_LOAD_PER_HOUR_FALLBACK;
      }
    }
    if (high) highCount += 1;
  }

  if (activityCount === 0) {
    return {
      score: 0,
      available: false,
      note: "No activities in the last 30 days.",
    };
  }
  return {
    score: clamp(
      Math.round(
        (Math.min(highCount, VO2_MAX_SESSION_TARGET) / VO2_MAX_SESSION_TARGET) *
          100,
      ),
      0,
      100,
    ),
    available: true,
  };
}

export const CONSISTENCY_WEEKS = 8;

function scoreConsistency(input: RadarInput, refDate: DateKey): AxisScore {
  const currentWeek = startOfWeekKey(refDate, 1);
  const scores: number[] = [];
  for (let index = 0; index < CONSISTENCY_WEEKS; index += 1) {
    const weekStart = addDays(currentWeek, -(CONSISTENCY_WEEKS - 1 - index) * 7);
    const analysis = analyzeWeek({
      weekStart,
      today: refDate,
      activities: input.activities,
      events: input.events,
      wellness: input.wellness,
      zoneSummaries: input.zoneSummaries,
      garminDays: input.garminDays,
    });
    if (analysis.evaluatedDays === 0) continue;
    if (analysis.breakdown.mode === "empty") continue;
    scores.push(analysis.breakdown.overallScore);
  }
  if (scores.length === 0) return { score: 0, available: false };

  const mean = scores.reduce((sum, value) => sum + value, 0) / scores.length;
  const variance =
    scores.reduce((sum, value) => sum + (value - mean) ** 2, 0) / scores.length;
  const deviation = Math.sqrt(variance);
  const stability = clamp(100 - deviation * 2, 0, 100);
  return {
    score: clamp(Math.round(0.75 * mean + 0.25 * stability), 0, 100),
    available: true,
  };
}

function scoreRecoveryAxis(input: RadarInput, refDate: DateKey): AxisScore {
  const samples = buildRecoverySamples(input.wellness, input.garminDays);
  const result = scoreRecoveryRange(samples, refDate, 14);
  if (!result || !result.hasData) {
    return {
      score: 0,
      available: false,
      note: "Connect Garmin Connect or sync wellness to score recovery.",
    };
  }
  return {
    score: clamp(Math.round(result.score), 0, 100),
    available: true,
    ...(result.hasGarminData
      ? {}
      : {
          note: "Using intervals.icu wellness fields. Connect Garmin for the full score.",
        }),
  };
}

const AXIS_DEFINITIONS: readonly {
  key: RadarAxisKey;
  label: string;
  compute: (input: RadarInput, refDate: DateKey) => AxisScore;
}[] = [
  { key: "endurance", label: "Endurance", compute: scoreEndurance },
  { key: "threshold", label: "Threshold", compute: scoreThreshold },
  { key: "vo2max", label: "VO2 Max", compute: scoreVo2Max },
  { key: "consistency", label: "Consistency", compute: scoreConsistency },
  { key: "recovery", label: "Recovery", compute: scoreRecoveryAxis },
];

/**
 * Build the five-axis athlete profile. Each axis scores 0..100 and carries a
 * 30-day delta (today's score minus the score for the 30 days ending 30 days
 * ago) when both periods have data.
 */
export function buildRadarProfile(input: RadarInput): RadarAxis[] {
  const earlier = addDays(input.today, -30);
  return AXIS_DEFINITIONS.map((definition) => {
    const now = definition.compute(input, input.today);
    const before = definition.compute(input, earlier);
    const delta30d =
      now.available && before.available
        ? Math.round(now.score) - Math.round(before.score)
        : null;
    const axis: RadarAxis = {
      key: definition.key,
      label: definition.label,
      score: now.available ? clamp(Math.round(now.score), 0, 100) : 0,
      delta30d,
      available: now.available,
      explanation: RADAR_AXIS_EXPLANATIONS[definition.key],
    };
    if (now.note) axis.note = now.note;
    return axis;
  });
}

/** Score one axis as of a reference date; used by quests and fallback scores. */
export function scoreRadarAxis(
  key: RadarAxisKey,
  input: RadarInput,
  refDate: DateKey,
): AxisScore {
  const definition = AXIS_DEFINITIONS.find((item) => item.key === key);
  return definition ? definition.compute(input, refDate) : { score: 0, available: false };
}
