import type { DateRange } from "@/lib/calendar";
import {
  addDays,
  dateKeyToUtcMs,
  isValidDateKey,
  type DateKey,
} from "@/lib/date-keys";
import type { WellnessDay } from "@/lib/intervals/types";
import { formatDurationShort } from "@/lib/units";

/**
 * One health dimension for the Fitness → Health area. The score comes from
 * the normalized WellnessDay records, so intervals.icu, Garmin, and any other
 * wearable that syncs through them feed the same model. Signals without data
 * stay in the list as missing instead of being guessed or scored as zero.
 */
export const HEALTH_DIMENSION_IDS = [
  "sleep",
  "hrv",
  "restingHeartRate",
  "activity",
  "recovery",
  "load",
] as const;

export type HealthDimensionId = (typeof HEALTH_DIMENSION_IDS)[number];

export type HealthTone = "strong" | "steady" | "watch";
export type HealthReasonTone = "good" | "watch" | "neutral";

export type HealthDimension = {
  id: HealthDimensionId;
  label: string;
  /** 0–100 score, or null when the data cannot support this signal yet. */
  score: number | null;
  weight: number;
  status: HealthTone | "none";
  /** Main reading, ready to show. */
  valueLabel: string;
  /** What the reading is compared with, such as a 7-day average. */
  detail: string;
  /** Plain-language reason the reading helps or lowers the score. */
  reason: string;
  /** What to add when the signal is missing. */
  missingHint: string;
};

export type HealthReason = {
  id: string;
  tone: HealthReasonTone;
  title: string;
  detail: string;
};

export type HealthGrade = {
  letter: "A" | "B" | "C" | "D" | "F";
  label: string;
  tone: HealthTone;
  summary: string;
};

export type HealthAssessment = {
  /** Weighted 0–100 score across the signals that have data. */
  score: number;
  grade: HealthGrade;
  /** All six dimensions in shape order, including missing ones. */
  dimensions: HealthDimension[];
  /** Why the score is what it is: top strengths, then signals to improve. */
  reasons: HealthReason[];
  missing: HealthDimension[];
  availableCount: number;
  /** Latest date with a reading used in the score. */
  latestDate: DateKey | null;
};

const DIMENSION_META: Record<
  HealthDimensionId,
  { label: string; weight: number; missingHint: string }
> = {
  sleep: {
    label: "Sleep",
    weight: 0.2,
    missingHint:
      "Sync sleep from your wearable to add sleep to the shape.",
  },
  hrv: {
    label: "HRV",
    weight: 0.18,
    missingHint:
      "HRV needs about two weeks of nightly readings to compare with your baseline.",
  },
  restingHeartRate: {
    label: "Resting HR",
    weight: 0.16,
    missingHint:
      "Sync resting heart rate to compare it with your baseline.",
  },
  activity: {
    label: "Steps",
    weight: 0.14,
    missingHint: "Sync daily steps to add daily movement to the shape.",
  },
  recovery: {
    label: "Recovery",
    weight: 0.16,
    missingHint:
      "Add a readiness score or Garmin Body Battery to include recovery.",
  },
  load: {
    label: "Load",
    weight: 0.14,
    missingHint:
      "Training load builds this signal when activities include load.",
  },
};

/** Sleep score from hours slept. 7.5 to 9.5 hours scores full marks. */
const SLEEP_DURATION_CURVE: readonly [number, number][] = [
  [0, 0],
  [4, 25],
  [5, 42],
  [6, 62],
  [6.5, 76],
  [7, 90],
  [7.5, 100],
  [9.5, 100],
  [11, 84],
  [13, 70],
];

/** Daily steps score. 10,000 steps scores full marks. */
const STEPS_CURVE: readonly [number, number][] = [
  [0, 0],
  [1000, 15],
  [2500, 34],
  [4000, 52],
  [6000, 72],
  [8000, 88],
  [10000, 100],
  [14000, 100],
];

/** Resting heart rate change in bpm against the 4-week baseline. */
const RHR_DELTA_CURVE: readonly [number, number][] = [
  [-6, 100],
  [-2, 100],
  [0, 86],
  [1, 79],
  [2, 72],
  [3, 64],
  [4, 56],
  [5, 48],
  [7, 34],
  [10, 18],
  [15, 0],
];

/** Recent HRV as a ratio of the 4-week baseline. Higher is better. */
const HRV_RATIO_CURVE: readonly [number, number][] = [
  [0.6, 10],
  [0.75, 30],
  [0.85, 46],
  [0.9, 56],
  [0.95, 68],
  [1, 82],
  [1.05, 93],
  [1.1, 100],
  [1.3, 100],
];

/** 7-day load (ATL) as a ratio of the 6-week base (CTL). 0.8–1.3 is on target. */
const LOAD_RATIO_CURVE: readonly [number, number][] = [
  [0, 35],
  [0.2, 48],
  [0.4, 62],
  [0.6, 78],
  [0.8, 100],
  [1.3, 100],
  [1.45, 82],
  [1.6, 64],
  [1.8, 46],
  [2.1, 26],
  [2.5, 10],
];

export const HEALTH_LOAD_TARGET = { min: 0.8, max: 1.3 } as const;

/**
 * Days before a scoring day needed for the 7-day window and the 4-week
 * baseline. History charts also load this many days before the range start.
 */
export const HEALTH_LOOKBACK_DAYS = 34;

const integerFormat = new Intl.NumberFormat("en-US");

function clampScore(value: number): number {
  return Math.max(0, Math.min(100, Math.round(value)));
}

function statusFor(score: number): HealthTone {
  if (score >= 80) return "strong";
  if (score >= 60) return "steady";
  return "watch";
}

/** Piecewise linear score. Values past either end clamp to the end score. */
function scoreFromCurve(
  value: number,
  points: readonly [number, number][],
): number {
  const first = points[0];
  if (!first) return 0;
  if (value <= first[0]) return clampScore(first[1]);
  for (let index = 1; index < points.length; index += 1) {
    const previous = points[index - 1];
    const next = points[index];
    if (!previous || !next) continue;
    if (value <= next[0]) {
      const span = next[0] - previous[0];
      const ratio = span > 0 ? (value - previous[0]) / span : 0;
      return clampScore(previous[1] + (next[1] - previous[1]) * ratio);
    }
  }
  const last = points[points.length - 1];
  return clampScore(last ? last[1] : 0);
}

type WindowStat = { mean: number; count: number };

/** First index whose record date is on or after `date`. Records are sorted. */
function lowerBoundDate(records: readonly WellnessDay[], date: DateKey): number {
  let low = 0;
  let high = records.length;
  while (low < high) {
    const middle = (low + high) >>> 1;
    const record = records[middle];
    if (record && record.date < date) low = middle + 1;
    else high = middle;
  }
  return low;
}

/** First index whose record date is after `date`. Records are sorted. */
function upperBoundDate(records: readonly WellnessDay[], date: DateKey): number {
  let low = 0;
  let high = records.length;
  while (low < high) {
    const middle = (low + high) >>> 1;
    const record = records[middle];
    if (record && record.date <= date) low = middle + 1;
    else high = middle;
  }
  return low;
}

/** `records` must be sorted by date. Only records inside the window count. */
function windowMean(
  records: readonly WellnessDay[],
  from: DateKey,
  to: DateKey,
  pick: (day: WellnessDay) => number | null,
): WindowStat | null {
  let sum = 0;
  let count = 0;
  for (let index = lowerBoundDate(records, from); index < records.length; index += 1) {
    const record = records[index];
    if (!record) break;
    if (record.date > to) break;
    const value = pick(record);
    if (value !== null && Number.isFinite(value)) {
      sum += value;
      count += 1;
    }
  }
  return count > 0 ? { mean: sum / count, count } : null;
}

function windowDetail(stat: WindowStat, fullLabel: string): string {
  if (stat.count >= 5) return fullLabel;
  return stat.count === 1 ? "Latest day" : `Average of ${stat.count} days`;
}

function emptyDimension(id: HealthDimensionId): HealthDimension {
  const meta = DIMENSION_META[id];
  return {
    id,
    label: meta.label,
    score: null,
    weight: meta.weight,
    status: "none",
    valueLabel: "—",
    detail: "No data",
    reason: meta.missingHint,
    missingHint: meta.missingHint,
  };
}

function dimension(
  id: HealthDimensionId,
  fields: {
    score: number;
    valueLabel: string;
    detail: string;
    reason: string;
  },
): HealthDimension {
  const meta = DIMENSION_META[id];
  const score = clampScore(fields.score);
  return {
    id,
    label: meta.label,
    score,
    weight: meta.weight,
    status: statusFor(score),
    valueLabel: fields.valueLabel,
    detail: fields.detail,
    reason: fields.reason,
    missingHint: meta.missingHint,
  };
}

function hasReading(day: WellnessDay): boolean {
  return (
    day.sleepSeconds !== null ||
    day.hrv !== null ||
    day.restingHeartRate !== null ||
    day.steps !== null ||
    day.readiness !== null ||
    (day.ctl !== null && day.atl !== null)
  );
}

function buildSleepDimension(
  records: readonly WellnessDay[],
  recentFrom: DateKey,
  to: DateKey,
): HealthDimension {
  const sleep = windowMean(records, recentFrom, to, (day) => day.sleepSeconds);
  if (!sleep || sleep.mean <= 0) return emptyDimension("sleep");
  const hours = sleep.mean / 3600;
  const durationScore = scoreFromCurve(hours, SLEEP_DURATION_CURVE);
  const sleepScore = windowMean(records, recentFrom, to, (day) => day.sleepScore);
  const qualityScore = sleepScore ? clampScore(sleepScore.mean) : null;
  const score =
    qualityScore !== null
      ? clampScore(durationScore * 0.6 + qualityScore * 0.4)
      : durationScore;
  const hoursLabel = formatDurationShort(sleep.mean);
  const reason =
    hours >= 7
      ? `You average ${hoursLabel} a night${
          qualityScore !== null ? ` with a sleep score of ${qualityScore}` : ""
        }, inside the 7 to 9 hour window your body recovers in.`
      : hours >= 6.25
        ? `You average ${hoursLabel} a night, a little under the 7-hour mark that supports full recovery.`
        : `You average ${hoursLabel} a night, well under the 7-hour mark. Short sleep lowers recovery and HRV.`;
  return dimension("sleep", {
    score,
    valueLabel: hoursLabel,
    detail:
      qualityScore !== null
        ? `${windowDetail(sleep, "7-day average")} · sleep score ${qualityScore}`
        : windowDetail(sleep, "7-day average"),
    reason,
  });
}

function buildHrvDimension(
  records: readonly WellnessDay[],
  recentFrom: DateKey,
  to: DateKey,
  baselineFrom: DateKey,
  baselineTo: DateKey,
): HealthDimension {
  const recent = windowMean(records, recentFrom, to, (day) => day.hrv);
  const baseline = windowMean(records, baselineFrom, baselineTo, (day) => day.hrv);
  if (!recent || !baseline || baseline.count < 5 || baseline.mean <= 0) {
    return emptyDimension("hrv");
  }
  const ratio = recent.mean / baseline.mean;
  const score = scoreFromCurve(ratio, HRV_RATIO_CURVE);
  const percent = Math.round((ratio - 1) * 100);
  const recentLabel = `${Math.round(recent.mean)} ms`;
  const baselineLabel = `${Math.round(baseline.mean)} ms`;
  const reason =
    percent >= 3
      ? `HRV is ${percent}% above your 4-week baseline of ${baselineLabel}, a sign you are recovering well.`
      : percent <= -3
        ? `HRV is ${Math.abs(percent)}% below your 4-week baseline of ${baselineLabel}. Tiredness, illness, or heavy training can pull it down.`
        : `HRV is close to your 4-week baseline of ${baselineLabel}, so recovery looks steady.`;
  return dimension("hrv", {
    score,
    valueLabel: recentLabel,
    detail: `${percent > 0 ? "+" : ""}${percent}% vs 4-week baseline`,
    reason,
  });
}

function buildRestingHrDimension(
  records: readonly WellnessDay[],
  recentFrom: DateKey,
  to: DateKey,
  baselineFrom: DateKey,
  baselineTo: DateKey,
): HealthDimension {
  const recent = windowMean(
    records,
    recentFrom,
    to,
    (day) => day.restingHeartRate,
  );
  const baseline = windowMean(
    records,
    baselineFrom,
    baselineTo,
    (day) => day.restingHeartRate,
  );
  if (!recent || !baseline || baseline.count < 5 || baseline.mean <= 0) {
    return emptyDimension("restingHeartRate");
  }
  const delta = recent.mean - baseline.mean;
  const deltaLabel = Math.round(delta);
  const score = scoreFromCurve(delta, RHR_DELTA_CURVE);
  const baselineLabel = `${Math.round(baseline.mean)} bpm`;
  const reason =
    delta <= -2
      ? `Resting heart rate is ${Math.abs(deltaLabel)} bpm below your baseline of ${baselineLabel}. A lower resting pulse usually means good recovery.`
      : delta >= 2
        ? `Resting heart rate is ${deltaLabel} bpm above your baseline of ${baselineLabel}. Poor sleep, heat, alcohol, or illness can raise it.`
        : `Resting heart rate is steady with your baseline of ${baselineLabel}.`;
  return dimension("restingHeartRate", {
    score,
    valueLabel: `${Math.round(recent.mean)} bpm`,
    detail: `${deltaLabel > 0 ? "+" : ""}${deltaLabel} bpm vs 4-week baseline`,
    reason,
  });
}

function buildStepsDimension(
  records: readonly WellnessDay[],
  recentFrom: DateKey,
  to: DateKey,
): HealthDimension {
  const steps = windowMean(
    records,
    recentFrom,
    to,
    (day) => day.steps,
  );
  if (!steps || steps.mean <= 0) return emptyDimension("activity");
  const score = scoreFromCurve(steps.mean, STEPS_CURVE);
  const stepsLabel = integerFormat.format(Math.round(steps.mean));
  const reason =
    steps.mean >= 8000
      ? `You average ${stepsLabel} steps a day, which keeps daily movement high.`
      : steps.mean >= 5000
        ? `You average ${stepsLabel} steps a day. A little more easy movement would help.`
        : `You average ${stepsLabel} steps a day, below the 8,000 step mark for an active day.`;
  return dimension("activity", {
    score,
    valueLabel: `${stepsLabel} steps`,
    detail: windowDetail(steps, "7-day average"),
    reason,
  });
}

function buildRecoveryDimension(
  records: readonly WellnessDay[],
  recentFrom: DateKey,
  to: DateKey,
): HealthDimension {
  const readiness = windowMean(
    records,
    recentFrom,
    to,
    (day) => day.readiness,
  );
  if (!readiness || readiness.mean <= 0) return emptyDimension("recovery");
  const average = Math.max(0, Math.min(100, readiness.mean));
  const score = clampScore(average);
  const rounded = Math.round(average);
  const reason =
    rounded >= 80
      ? `Your recovery score averages ${rounded} out of 100, so you are bouncing back well day to day.`
      : rounded >= 60
        ? `Your recovery score averages ${rounded} out of 100, a steady level.`
        : `Your recovery score averages ${rounded} out of 100, which suggests you are carrying fatigue.`;
  return dimension("recovery", {
    score,
    valueLabel: `${rounded}`,
    detail: windowDetail(readiness, "7-day average readiness"),
    reason,
  });
}

function buildLoadDimension(
  records: readonly WellnessDay[],
  recentFrom: DateKey,
  to: DateKey,
): HealthDimension {
  let sample: WellnessDay | null = null;
  for (
    let index = upperBoundDate(records, to) - 1;
    index >= 0;
    index -= 1
  ) {
    const record = records[index];
    if (!record) continue;
    if (record.date < recentFrom) break;
    if (
      record.ctl !== null &&
      record.ctl > 0 &&
      record.atl !== null &&
      record.atl >= 0
    ) {
      sample = record;
      break;
    }
  }
  if (!sample || sample.ctl === null || sample.atl === null) {
    return emptyDimension("load");
  }
  const ratio = sample.atl / sample.ctl;
  const score = scoreFromCurve(ratio, LOAD_RATIO_CURVE);
  const ratioLabel = `${ratio.toFixed(2)}×`;
  const reason =
    ratio > HEALTH_LOAD_TARGET.max
      ? `Your 7-day load is ${ratioLabel} your 6-week fitness base, above the 0.8 to 1.3 range. Ease back to lower injury risk.`
      : ratio < HEALTH_LOAD_TARGET.min
        ? `Your 7-day load is ${ratioLabel} your 6-week fitness base, below the 0.8 to 1.3 range. A gradual build would add fitness.`
        : `Your 7-day load is ${ratioLabel} your 6-week fitness base, inside the 0.8 to 1.3 range linked with lower injury risk.`;
  return dimension("load", {
    score,
    valueLabel: ratioLabel,
    detail: "7-day load vs 6-week fitness",
    reason,
  });
}

export type HealthGradeBand = HealthGrade & {
  /** Lowest score in the band, inclusive. */
  min: number;
  /** Upper edge of the band. Only the top band includes its upper edge. */
  max: number;
};

const GRADE_FALLBACK: HealthGrade = {
  letter: "F",
  label: "Needs attention",
  tone: "watch",
  summary: "Most signals are low. Rest up, and talk to a doctor if this lasts.",
};

/** Score bands, strongest first, shared by the grade and the history chart. */
export const HEALTH_GRADE_BANDS: readonly HealthGradeBand[] = [
  {
    letter: "A",
    label: "Excellent",
    tone: "strong",
    min: 85,
    max: 100,
    summary: "Most signals are strong. Keep the habits that hold this up.",
  },
  {
    letter: "B",
    label: "Good",
    tone: "strong",
    min: 72,
    max: 85,
    summary: "Health looks good, with one or two signals to watch.",
  },
  {
    letter: "C",
    label: "Fair",
    tone: "steady",
    min: 58,
    max: 72,
    summary: "A few signals need attention this period.",
  },
  {
    letter: "D",
    label: "Low",
    tone: "watch",
    min: 44,
    max: 58,
    summary: "Several signals are low. Protect sleep and add easy days.",
  },
  { ...GRADE_FALLBACK, min: 0, max: 44 },
];

export function gradeForHealthScore(score: number): HealthGrade {
  const band =
    HEALTH_GRADE_BANDS.find((item) => score >= item.min) ??
    HEALTH_GRADE_BANDS[HEALTH_GRADE_BANDS.length - 1] ??
    GRADE_FALLBACK;
  return {
    letter: band.letter,
    label: band.label,
    tone: band.tone,
    summary: band.summary,
  };
}

function buildReasons(
  available: readonly (HealthDimension & { score: number })[],
): HealthReason[] {
  const reasons: HealthReason[] = [];
  const used = new Set<HealthDimensionId>();
  const strengths = [...available].sort(
    (a, b) => b.score * b.weight - a.score * a.weight,
  );
  for (const item of strengths.slice(0, 2)) {
    const title =
      item.score >= 75
        ? `${item.label} lifts your score`
        : item.score >= 60
          ? `${item.label} holds the score up`
          : `${item.label} is your strongest signal`;
    reasons.push({
      id: item.id,
      tone: item.score >= 60 ? "good" : "neutral",
      title,
      detail: item.reason,
    });
    used.add(item.id);
  }

  const watchList = available
    .filter((item) => !used.has(item.id) && item.score < 80)
    .sort((a, b) => a.score - b.score);
  for (const item of watchList.slice(0, 2)) {
    reasons.push({
      id: item.id,
      tone: item.score < 60 ? "watch" : "neutral",
      title:
        item.score < 60
          ? `${item.label} pulls the score down`
          : `${item.label} has room to improve`,
      detail: item.reason,
    });
  }
  return reasons;
}

function normalizeWellnessRecords(
  records: readonly WellnessDay[],
  today: DateKey,
): WellnessDay[] {
  return records
    .filter((record) => isValidDateKey(record.date) && record.date <= today)
    .sort((a, b) => a.date.localeCompare(b.date));
}

function latestReadingDate(records: readonly WellnessDay[]): DateKey | null {
  for (let index = records.length - 1; index >= 0; index -= 1) {
    const record = records[index];
    if (record && hasReading(record)) return record.date;
  }
  return null;
}

/** `valid` must be sorted by date and end on or before `latestDate`. */
function buildAssessmentFromSorted(
  valid: readonly WellnessDay[],
  latestDate: DateKey,
): HealthAssessment | null {
  const recentFrom = addDays(latestDate, -6);
  const baselineTo = addDays(latestDate, -7);
  const baselineFrom = addDays(latestDate, -HEALTH_LOOKBACK_DAYS);

  const built: Record<HealthDimensionId, HealthDimension> = {
    sleep: buildSleepDimension(valid, recentFrom, latestDate),
    hrv: buildHrvDimension(
      valid,
      recentFrom,
      latestDate,
      baselineFrom,
      baselineTo,
    ),
    restingHeartRate: buildRestingHrDimension(
      valid,
      recentFrom,
      latestDate,
      baselineFrom,
      baselineTo,
    ),
    activity: buildStepsDimension(valid, recentFrom, latestDate),
    recovery: buildRecoveryDimension(valid, recentFrom, latestDate),
    load: buildLoadDimension(valid, recentFrom, latestDate),
  };
  const dimensions = HEALTH_DIMENSION_IDS.map((id) => built[id]);
  const available = dimensions.filter(
    (item): item is HealthDimension & { score: number } =>
      item.score !== null,
  );
  if (available.length === 0) return null;

  const totalWeight = available.reduce((sum, item) => sum + item.weight, 0);
  const score = clampScore(
    available.reduce((sum, item) => sum + item.score * item.weight, 0) /
      totalWeight,
  );
  const missing = dimensions.filter((item) => item.score === null);

  return {
    score,
    grade: gradeForHealthScore(score),
    dimensions,
    reasons: buildReasons(available),
    missing,
    availableCount: available.length,
    latestDate,
  };
}

/**
 * Grade overall health from the wellness records in the loaded period. The
 * newest reading anchors the windows: the last 7 days set the current level
 * and the 4 weeks before that set the personal baseline. Missing signals are
 * left out of the weighted average and listed in `missing`.
 */
export function buildHealthAssessment(
  records: readonly WellnessDay[],
  today: DateKey,
): HealthAssessment | null {
  const valid = normalizeWellnessRecords(records, today);
  const latestDate = latestReadingDate(valid);
  if (!latestDate) return null;
  return buildAssessmentFromSorted(valid, latestDate);
}

export type HealthHistoryPoint = {
  date: DateKey;
  timeMs: number;
  /** Overall score on this day, using readings up to and including it. */
  score: number;
  grade: HealthGrade;
};

export type HealthGradeChange = {
  /** First day the new grade shows. */
  date: DateKey;
  from: HealthGrade["letter"];
  to: HealthGrade["letter"];
};

export type HealthHistory = {
  /** One point per day from the first to the last reading day in the range. */
  points: HealthHistoryPoint[];
  first: HealthHistoryPoint | null;
  last: HealthHistoryPoint | null;
  /** Last score minus first score in the range. */
  change: number | null;
  /** Days where the letter grade changed, oldest first. */
  gradeChanges: HealthGradeChange[];
};

/**
 * Score each day in the selected range with the same model as the current
 * grade. The score is recalculated when a new reading lands and carried
 * forward through gap days, so the line stays flat between syncs. Readings
 * before the range still feed the windows and 4-week baseline.
 */
export function buildHealthHistory(
  records: readonly WellnessDay[],
  range: DateRange,
  today: DateKey,
): HealthHistory {
  const empty: HealthHistory = {
    points: [],
    first: null,
    last: null,
    change: null,
    gradeChanges: [],
  };
  const end = range.to < today ? range.to : today;
  if (range.from > end) return empty;
  const valid = normalizeWellnessRecords(records, end);

  let firstReading: DateKey | null = null;
  let lastReading: DateKey | null = null;
  for (const record of valid) {
    if (!hasReading(record) || record.date < range.from) continue;
    if (firstReading === null) firstReading = record.date;
    lastReading = record.date;
  }
  if (firstReading === null || lastReading === null) return empty;

  const points: HealthHistoryPoint[] = [];
  let cursor = 0;
  let latestDate: DateKey | null = null;
  let current: HealthAssessment | null = null;
  for (let day = firstReading; day <= lastReading; day = addDays(day, 1)) {
    let newReading = false;
    while (cursor < valid.length) {
      const record = valid[cursor];
      if (!record || record.date > day) break;
      cursor += 1;
      if (hasReading(record)) {
        latestDate = record.date;
        newReading = true;
      }
    }
    if (newReading && latestDate) {
      current = buildAssessmentFromSorted(valid, latestDate);
    }
    if (!current) continue;
    points.push({
      date: day,
      timeMs: dateKeyToUtcMs(day),
      score: current.score,
      grade: current.grade,
    });
  }

  const first = points[0] ?? null;
  const last = points[points.length - 1] ?? null;
  if (!first || !last) return empty;

  const gradeChanges: HealthGradeChange[] = [];
  let previous = first.grade.letter;
  for (let index = 1; index < points.length; index += 1) {
    const point = points[index];
    if (!point) continue;
    if (point.grade.letter !== previous) {
      gradeChanges.push({
        date: point.date,
        from: previous,
        to: point.grade.letter,
      });
      previous = point.grade.letter;
    }
  }

  return {
    points,
    first,
    last,
    change: last.score - first.score,
    gradeChanges,
  };
}
