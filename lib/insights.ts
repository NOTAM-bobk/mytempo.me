import { getActivityDateKey, type DateRange } from "@/lib/calendar";
import { formatDayShort } from "@/lib/calendar-format";
import {
  addDays,
  diffDays,
  isValidDateKey,
  MIN_DATE_KEY,
  type DateKey,
} from "@/lib/date-keys";
import {
  describeForm,
  describeRampRate,
  describeWorkloadRatio,
  formatOneDecimal,
  formatSigned,
  getLatestPmc,
  getWellnessFetchRange,
  type PmcSummary,
} from "@/lib/fitness";
import type { ActivitySummary, WellnessDay } from "@/lib/intervals/types";
import {
  getSportGroup,
  SPORT_GROUPS,
  SPORT_GROUP_IDS,
  type SportGroupId,
} from "@/lib/sports";
import {
  formatDurationShort,
  POUNDS_PER_KG,
  type UnitSystem,
} from "@/lib/units";

export const INSIGHT_RECENT_DAYS = 7;
export const INSIGHT_BASELINE_DAYS = 28;
/** Calendar days needed before today for a 7-day window on top of a 28-day baseline. */
export const INSIGHT_LOOKBACK_DAYS =
  INSIGHT_RECENT_DAYS + INSIGHT_BASELINE_DAYS - 1;

export type InsightTone = "good" | "watch" | "neutral";

export type FitnessInsight = {
  id: string;
  label: string;
  value: string;
  detail: string;
  tone: InsightTone;
};

export type AdaptiveTip = {
  id: string;
  title: string;
  body: string;
  tone: InsightTone;
  href?: string;
  linkLabel?: string;
};

export type WeeklyLoadSummary = {
  /** Training load in the last 7 days. */
  load: number;
  /** Mean weekly load over the 28 days before the last 7 days. */
  baselinePerWeek: number | null;
  /** Percent difference from the baseline, when a baseline exists. */
  changePercent: number | null;
  sessions: number;
  activeDays: number;
};

export type FitnessMonthAgo = { date: DateKey; ctl: number };

export type SportLoadShare = {
  group: SportGroupId;
  sessions: number;
  load: number;
  /** Share of recent load, or of recent sessions when no load is present. */
  share: number;
};

export type TrainingSnapshot = {
  today: DateKey;
  pmc: PmcSummary | null;
  load: WeeklyLoadSummary;
  /** Last 7 days split by sport, largest share first. */
  sportMix: SportLoadShare[];
  /** What the sport shares are based on: training load or session counts. */
  sportMixBasis: "load" | "sessions" | null;
  /** Latest CTL reading at least 28 days ago, used for the 4-week trend. */
  fitnessMonthAgo: FitnessMonthAgo | null;
  sleepHours7d: number | null;
  sleepHoursBaseline: number | null;
  hrv7d: number | null;
  hrvBaseline: number | null;
  restingHr7d: number | null;
  restingHrBaseline: number | null;
  readiness7d: number | null;
  readinessBaseline: number | null;
  steps7d: number | null;
  stepsBaseline: number | null;
  /** Nights with sleep data in the last 7 days. */
  sleepNights7d: number;
  /** Total shortfall against an 8-hour nightly target in the last 7 days. */
  sleepDebtSeconds7d: number | null;
  weightLatest: { date: DateKey; kg: number } | null;
  weightMonthAgo: { date: DateKey; kg: number } | null;
  lastSessionDate: DateKey | null;
  /** True when there is any recent wellness or activity data to reason about. */
  hasData: boolean;
};

const RECENT_START_OFFSET = -(INSIGHT_RECENT_DAYS - 1);
const BASELINE_END_OFFSET = -INSIGHT_RECENT_DAYS;
const BASELINE_START_OFFSET = -INSIGHT_LOOKBACK_DAYS;

/** Wellness fetch range that also covers the insight and tip windows. */
export function getTrainingFetchRange(
  range: DateRange,
  today: DateKey,
): DateRange {
  const buffered = getWellnessFetchRange(range);
  const insightFrom = addDays(today, -INSIGHT_LOOKBACK_DAYS);
  const from = insightFrom < buffered.from ? insightFrom : buffered.from;
  return { from: from < MIN_DATE_KEY ? MIN_DATE_KEY : from, to: buffered.to };
}

function windowAverage(
  records: readonly WellnessDay[],
  from: DateKey,
  to: DateKey,
  pick: (day: WellnessDay) => number | null,
): number | null {
  let sum = 0;
  let count = 0;
  for (const record of records) {
    if (!isValidDateKey(record.date)) continue;
    if (record.date < from || record.date > to) continue;
    const value = pick(record);
    if (value !== null && Number.isFinite(value)) {
      sum += value;
      count += 1;
    }
  }
  return count > 0 ? sum / count : null;
}

function hoursFromSeconds(seconds: number | null): number | null {
  return seconds === null ? null : seconds / 3_600;
}

/**
 * Collect the numbers the insight cards and adaptive tips share: recent
 * 7-day averages, the 28-day baseline before them, training load, and form.
 */
export function buildTrainingSnapshot({
  today,
  wellness,
  activities,
}: {
  today: DateKey;
  wellness: readonly WellnessDay[];
  activities: readonly ActivitySummary[];
}): TrainingSnapshot {
  const recentFrom = addDays(today, RECENT_START_OFFSET);
  const baselineFrom = addDays(today, BASELINE_START_OFFSET);
  const baselineTo = addDays(today, BASELINE_END_OFFSET);
  const monthAgo = addDays(today, -INSIGHT_BASELINE_DAYS);

  let recentLoad = 0;
  let baselineLoad = 0;
  let sessions = 0;
  let anyActivity = false;
  let lastSessionDate: DateKey | null = null;
  const activeDates = new Set<DateKey>();
  const recentBySport = new Map<
    SportGroupId,
    { sessions: number; load: number }
  >();

  for (const activity of activities) {
    if (activity.limited) continue;
    const date = getActivityDateKey(activity);
    if (!date || date > today) continue;
    anyActivity = true;
    if (lastSessionDate === null || date > lastSessionDate) {
      lastSessionDate = date;
    }
    const load = activity.trainingLoad ?? 0;
    if (date >= recentFrom) {
      sessions += 1;
      activeDates.add(date);
      if (load > 0) recentLoad += load;
      const group = getSportGroup(activity.type);
      const entry = recentBySport.get(group) ?? { sessions: 0, load: 0 };
      entry.sessions += 1;
      if (load > 0) entry.load += load;
      recentBySport.set(group, entry);
    } else if (date >= baselineFrom && date <= baselineTo) {
      if (load > 0) baselineLoad += load;
    }
  }

  const useLoadShare = recentLoad > 0;
  const recentSessionTotal = [...recentBySport.values()].reduce(
    (sum, entry) => sum + entry.sessions,
    0,
  );
  const sportMix: SportLoadShare[] = [...recentBySport.entries()]
    .map(([group, entry]) => ({
      group,
      sessions: entry.sessions,
      load: entry.load,
      share: useLoadShare
        ? entry.load / recentLoad
        : recentSessionTotal > 0
          ? entry.sessions / recentSessionTotal
          : 0,
    }))
    .filter((entry) => entry.share > 0 && entry.sessions > 0)
    .sort(
      (a, b) =>
        b.share - a.share ||
        b.load - a.load ||
        b.sessions - a.sessions ||
        SPORT_GROUP_IDS.indexOf(a.group) - SPORT_GROUP_IDS.indexOf(b.group),
    );
  const sportMixBasis: TrainingSnapshot["sportMixBasis"] =
    sportMix.length === 0 ? null : useLoadShare ? "load" : "sessions";

  const baselinePerWeek =
    baselineLoad > 0 ? baselineLoad / (INSIGHT_BASELINE_DAYS / 7) : null;
  const changePercent =
    baselinePerWeek !== null && baselinePerWeek > 0
      ? ((recentLoad - baselinePerWeek) / baselinePerWeek) * 100
      : null;

  const hrv = (day: WellnessDay) => day.hrv;
  const restingHr = (day: WellnessDay) => day.restingHeartRate;
  const sleepSeconds = (day: WellnessDay) => day.sleepSeconds;

  let hasRecentWellness = false;
  let fitnessMonthAgo: FitnessMonthAgo | null = null;
  let sleepNights7d = 0;
  let sleepDebtSeconds = 0;
  let weightLatest: { date: DateKey; kg: number } | null = null;
  let weightMonthAgo: { date: DateKey; kg: number } | null = null;
  for (const record of wellness) {
    if (!isValidDateKey(record.date) || record.date > today) continue;
    if (record.date >= baselineFrom) hasRecentWellness = true;
    if (
      record.date >= baselineFrom &&
      record.date <= monthAgo &&
      record.ctl !== null &&
      (fitnessMonthAgo === null || record.date > fitnessMonthAgo.date)
    ) {
      fitnessMonthAgo = { date: record.date, ctl: record.ctl };
    }
    if (record.weightKg !== null && record.weightKg > 0) {
      if (weightLatest === null || record.date > weightLatest.date) {
        weightLatest = { date: record.date, kg: record.weightKg };
      }
      if (
        record.date <= monthAgo &&
        (weightMonthAgo === null || record.date > weightMonthAgo.date)
      ) {
        weightMonthAgo = { date: record.date, kg: record.weightKg };
      }
    }
    if (
      record.date >= recentFrom &&
      record.sleepSeconds !== null &&
      record.sleepSeconds > 0
    ) {
      sleepNights7d += 1;
      sleepDebtSeconds += Math.max(0, 8 * 3_600 - record.sleepSeconds);
    }
  }

  const pmc = getLatestPmc(wellness, today);

  return {
    today,
    pmc,
    load: {
      load: recentLoad,
      baselinePerWeek,
      changePercent,
      sessions,
      activeDays: activeDates.size,
    },
    sportMix,
    sportMixBasis,
    fitnessMonthAgo,
    sleepHours7d: hoursFromSeconds(
      windowAverage(wellness, recentFrom, today, sleepSeconds),
    ),
    sleepHoursBaseline: hoursFromSeconds(
      windowAverage(wellness, baselineFrom, baselineTo, sleepSeconds),
    ),
    hrv7d: windowAverage(wellness, recentFrom, today, hrv),
    hrvBaseline: windowAverage(wellness, baselineFrom, baselineTo, hrv),
    restingHr7d: windowAverage(wellness, recentFrom, today, restingHr),
    restingHrBaseline: windowAverage(wellness, baselineFrom, baselineTo, restingHr),
    readiness7d: windowAverage(wellness, recentFrom, today, (day) => day.readiness),
    readinessBaseline: windowAverage(
      wellness,
      baselineFrom,
      baselineTo,
      (day) => day.readiness,
    ),
    steps7d: windowAverage(wellness, recentFrom, today, (day) => day.steps),
    stepsBaseline: windowAverage(
      wellness,
      baselineFrom,
      baselineTo,
      (day) => day.steps,
    ),
    sleepNights7d,
    sleepDebtSeconds7d: sleepNights7d > 0 ? sleepDebtSeconds : null,
    weightLatest,
    weightMonthAgo,
    lastSessionDate,
    hasData: hasRecentWellness || anyActivity || pmc !== null,
  };
}

function percentChange(recent: number, baseline: number | null): number | null {
  if (baseline === null || baseline <= 0) return null;
  return ((recent - baseline) / baseline) * 100;
}

const countFormat = new Intl.NumberFormat("en-US");

function formatSteps(value: number): string {
  return countFormat.format(Math.round(value));
}

function formatWeightFigure(kg: number, unitSystem: UnitSystem): string {
  const value = unitSystem === "imperial" ? kg * POUNDS_PER_KG : kg;
  return `${value.toFixed(1)} ${unitSystem === "imperial" ? "lb" : "kg"}`;
}

/** Factual readings from the last four weeks of training and recovery. */
export function buildFitnessInsights(
  snapshot: TrainingSnapshot,
  unitSystem: UnitSystem = "metric",
): FitnessInsight[] {
  if (!snapshot.hasData) return [];
  const insights: FitnessInsight[] = [];
  const { pmc, load } = snapshot;

  if (pmc && pmc.ctl !== null && snapshot.fitnessMonthAgo) {
    const delta = pmc.ctl - snapshot.fitnessMonthAgo.ctl;
    const weeks = Math.max(
      1,
      Math.round(diffDays(pmc.date, snapshot.fitnessMonthAgo.date) / 7),
    );
    const direction =
      Math.abs(delta) < 0.05 ? "level with" : delta > 0 ? "up from" : "down from";
    insights.push({
      id: "fitness-trend",
      label: "Fitness trend",
      value: `${formatSigned(delta)} / ${weeks} wk`,
      detail:
        Math.abs(delta) < 0.05
          ? `Fitness (CTL) is ${formatOneDecimal(pmc.ctl)}, level with ${formatDayShort(snapshot.fitnessMonthAgo.date, true)}.`
          : `Fitness (CTL) is ${formatOneDecimal(pmc.ctl)}, ${direction} ${formatOneDecimal(snapshot.fitnessMonthAgo.ctl)} on ${formatDayShort(snapshot.fitnessMonthAgo.date, true)}.`,
      tone: delta > 6 ? "watch" : delta < 0 ? "neutral" : "good",
    });
  }

  if (load.sessions > 0 || load.baselinePerWeek !== null) {
    const pct = load.changePercent;
    let detail: string;
    if (load.sessions === 0) {
      detail = "No sessions in the last 7 days.";
    } else if (pct !== null && load.baselinePerWeek !== null) {
      const rounded = Math.round(pct);
      if (Math.abs(rounded) < 5) {
        detail = `Last 7 days match your 4-week weekly average of ${Math.round(load.baselinePerWeek)} load.`;
      } else {
        detail = `Last 7 days are ${Math.abs(rounded)}% ${rounded > 0 ? "above" : "below"} your 4-week weekly average of ${Math.round(load.baselinePerWeek)} load.`;
      }
    } else {
      detail = `${load.sessions} ${load.sessions === 1 ? "session" : "sessions"} in the last 7 days.`;
    }
    insights.push({
      id: "training-load",
      label: "Training load (7 days)",
      value: String(Math.round(load.load)),
      detail,
      tone:
        pct !== null && pct > 30
          ? "watch"
          : load.sessions > 0
            ? "good"
            : "neutral",
    });
  }

  if (
    load.load > 0 &&
    load.baselinePerWeek !== null &&
    load.baselinePerWeek > 0
  ) {
    const ratio = load.load / load.baselinePerWeek;
    const state = describeWorkloadRatio(ratio);
    insights.push({
      id: "workload-ratio",
      label: "Workload ratio",
      value: `${ratio.toFixed(1)}×`,
      detail: `Last 7 days carry ${ratio.toFixed(1)}× the load of your 4-week weekly average. The usual target range is 0.8× to 1.3×.`,
      tone: state?.tone ?? "neutral",
    });
  }

  if (snapshot.sleepHours7d !== null) {
    const sleep = snapshot.sleepHours7d;
    let detail = "7-day average sleep.";
    if (snapshot.sleepHoursBaseline !== null) {
      const baselineText = formatDurationShort(
        snapshot.sleepHoursBaseline * 3_600,
      );
      const deltaMinutes = Math.round(
        (sleep - snapshot.sleepHoursBaseline) * 60,
      );
      detail =
        Math.abs(deltaMinutes) < 5
          ? `In line with your 4-week average of ${baselineText}.`
          : `${Math.abs(deltaMinutes)} min ${deltaMinutes > 0 ? "above" : "below"} your 4-week average of ${baselineText}.`;
    }
    insights.push({
      id: "sleep",
      label: "Sleep (7-day avg)",
      value: formatDurationShort(sleep * 3_600),
      detail,
      tone: sleep < 7 ? "watch" : "good",
    });
  }

  if (
    snapshot.sleepDebtSeconds7d !== null &&
    snapshot.sleepNights7d > 0
  ) {
    const debt = snapshot.sleepDebtSeconds7d;
    insights.push({
      id: "sleep-debt",
      label: "Sleep debt (7 days)",
      value: debt < 60 ? "0m" : formatDurationShort(debt),
      detail: `Across ${snapshot.sleepNights7d} ${
        snapshot.sleepNights7d === 1 ? "night" : "nights"
      } with sleep data, against an 8h nightly target.`,
      tone: debt >= 5 * 3_600 ? "watch" : debt <= 3_600 ? "good" : "neutral",
    });
  }

  if (snapshot.hrv7d !== null) {
    const hrv = snapshot.hrv7d;
    const base = snapshot.hrvBaseline;
    const pct = percentChange(hrv, base);
    let detail = "7-day average.";
    let tone: InsightTone = "neutral";
    if (base !== null && base > 0 && pct !== null) {
      detail =
        Math.abs(pct) < 3
          ? `In line with your 28-day baseline of ${Math.round(base)} ms.`
          : `${Math.abs(Math.round(pct))}% ${pct > 0 ? "above" : "below"} your 28-day baseline of ${Math.round(base)} ms.`;
      tone = pct <= -10 ? "watch" : pct >= -5 ? "good" : "neutral";
    }
    insights.push({
      id: "hrv",
      label: "HRV (7-day avg)",
      value: `${Math.round(hrv)} ms`,
      detail,
      tone,
    });
  }

  if (snapshot.restingHr7d !== null) {
    const rhr = snapshot.restingHr7d;
    const base = snapshot.restingHrBaseline;
    let detail = "7-day average.";
    let tone: InsightTone = "neutral";
    if (base !== null) {
      const delta = rhr - base;
      detail =
        Math.abs(delta) < 1
          ? `Steady at your 28-day baseline of ${Math.round(base)} bpm.`
          : `${Math.abs(Math.round(delta))} bpm ${delta > 0 ? "above" : "below"} your 28-day baseline of ${Math.round(base)} bpm.`;
      tone = delta >= 3 ? "watch" : delta <= 0.5 ? "good" : "neutral";
    }
    insights.push({
      id: "resting-hr",
      label: "Resting HR (7-day avg)",
      value: `${Math.round(rhr)} bpm`,
      detail,
      tone,
    });
  }

  if (snapshot.readiness7d !== null) {
    const readiness = snapshot.readiness7d;
    const base = snapshot.readinessBaseline;
    let detail = "7-day average.";
    if (base !== null) {
      const delta = Math.round(readiness - base);
      detail =
        Math.abs(delta) < 1
          ? `In line with your 28-day baseline of ${Math.round(base)}.`
          : `${Math.abs(delta)} ${Math.abs(delta) === 1 ? "point" : "points"} ${delta > 0 ? "above" : "below"} your 28-day baseline of ${Math.round(base)}.`;
    }
    insights.push({
      id: "readiness",
      label: "Readiness (7-day avg)",
      value: String(Math.round(readiness)),
      detail,
      tone: readiness < 50 ? "watch" : readiness >= 70 ? "good" : "neutral",
    });
  }

  if (snapshot.steps7d !== null) {
    const steps = snapshot.steps7d;
    const base = snapshot.stepsBaseline;
    let detail = "7-day average.";
    if (base !== null && base > 0) {
      const pct = ((steps - base) / base) * 100;
      detail =
        Math.abs(pct) < 3
          ? `In line with your 28-day baseline of ${formatSteps(base)} steps a day.`
          : `${Math.abs(Math.round(pct))}% ${pct > 0 ? "above" : "below"} your 28-day baseline of ${formatSteps(base)} steps a day.`;
    }
    insights.push({
      id: "steps",
      label: "Steps (7-day avg)",
      value: formatSteps(steps),
      detail,
      tone: "neutral",
    });
  }

  if (snapshot.weightLatest && snapshot.weightMonthAgo) {
    const latest = snapshot.weightLatest;
    const monthAgo = snapshot.weightMonthAgo;
    const deltaKg = latest.kg - monthAgo.kg;
    const rawDelta =
      Math.round(
        (unitSystem === "imperial" ? deltaKg * POUNDS_PER_KG : deltaKg) * 10,
      ) / 10;
    const delta = Object.is(rawDelta, -0) ? 0 : rawDelta;
    const unit = unitSystem === "imperial" ? "lb" : "kg";
    const sign = delta > 0 ? "+" : delta < 0 ? "-" : "";
    const direction =
      delta === 0 ? "level with" : delta > 0 ? "up from" : "down from";
    insights.push({
      id: "weight",
      label: "Weight (28 days)",
      value: `${sign}${Math.abs(delta).toFixed(1)} ${unit}`,
      detail:
        delta === 0
          ? `Latest weight is ${formatWeightFigure(latest.kg, unitSystem)} on ${formatDayShort(latest.date, true)}, level with ${formatDayShort(monthAgo.date, true)}.`
          : `Latest weight is ${formatWeightFigure(latest.kg, unitSystem)} on ${formatDayShort(latest.date, true)}, ${direction} ${formatWeightFigure(monthAgo.kg, unitSystem)} on ${formatDayShort(monthAgo.date, true)}.`,
      tone: "neutral",
    });
  }

  if (load.sessions > 0 || snapshot.lastSessionDate !== null) {
    insights.push({
      id: "consistency",
      label: "Active days (last 7)",
      value: `${load.activeDays} of 7`,
      detail:
        load.sessions === 0
          ? "No sessions in the last 7 days."
          : `${load.sessions} ${load.sessions === 1 ? "session" : "sessions"} in the last 7 days.`,
      tone: load.activeDays >= 4 ? "good" : "neutral",
    });
  }

  if (snapshot.sportMix.length >= 2) {
    const top = snapshot.sportMix[0]!;
    const basis =
      snapshot.sportMixBasis === "load" ? "training load" : "sessions";
    const breakdown = snapshot.sportMix
      .map(
        (item) =>
          `${SPORT_GROUPS[item.group].label} ${Math.round(item.share * 100)}%`,
      )
      .join(" · ");
    insights.push({
      id: "sport-mix",
      label: "Sport mix (7 days)",
      value: `${SPORT_GROUPS[top.group].label} ${Math.round(top.share * 100)}%`,
      detail: `${breakdown} of ${basis}.`,
      tone: top.share <= 0.8 ? "good" : "neutral",
    });
  }

  return insights.slice(0, 12);
}

const SPORT_VARIETY_TIPS: Record<SportGroupId, string> = {
  run: "Swap one easy run for a ride or swim to reduce impact on your legs.",
  ride: "Add a short strength or mobility session to support your position and power.",
  swim: "Add a strength session to support your shoulders and core.",
  strength: "Add one or two easy aerobic sessions to build your endurance base.",
  walk: "Add one faster session each week if you want to raise your fitness.",
  other: "Mix in an easy session from another sport this week.",
};

/**
 * Short coaching tips that adapt to load, form, sleep, HRV, and resting HR.
 * Safety and recovery rules come first; positive habits fill the rest.
 */
export function buildAdaptiveTips(snapshot: TrainingSnapshot): AdaptiveTip[] {
  if (!snapshot.hasData) return [];
  const tips: AdaptiveTip[] = [];
  const seen = new Set<string>();
  const push = (tip: AdaptiveTip) => {
    if (seen.has(tip.id) || tips.length >= 4) return;
    seen.add(tip.id);
    tips.push(tip);
  };

  const form = snapshot.pmc?.form ?? null;
  const ramp = snapshot.pmc?.rampRate ?? null;
  const formState = describeForm(form);
  const rampState = describeRampRate(ramp);
  const loadChange = snapshot.load.changePercent;
  const hrvChange =
    snapshot.hrv7d !== null
      ? percentChange(snapshot.hrv7d, snapshot.hrvBaseline)
      : null;
  const restingHrDelta =
    snapshot.restingHr7d !== null && snapshot.restingHrBaseline !== null
      ? snapshot.restingHr7d - snapshot.restingHrBaseline
      : null;
  const sleep = snapshot.sleepHours7d;
  const restDays =
    snapshot.lastSessionDate === null
      ? null
      : diffDays(snapshot.today, snapshot.lastSessionDate);
  const buildTooFast =
    (rampState?.tone === "fast" && ramp !== null) ||
    (loadChange !== null && loadChange > 35);

  if (buildTooFast) {
    push({
      id: "slow-the-build",
      title: "Slow the build",
      body: "Your training load is rising faster than 10% a week. Hold volume steady for the next few days and keep hard sessions short.",
      tone: "watch",
      href: "/planning",
      linkLabel: "Plan an easier week",
    });
  }

  if (formState?.tone === "overloaded" && form !== null) {
    push({
      id: "take-a-recovery-day",
      title: "Take a recovery day",
      body: `Form is ${formatSigned(form)}, well below your normal range. Trade today's hard session for rest or 30 minutes easy.`,
      tone: "watch",
      href: "/calendar",
      linkLabel: "Open calendar",
    });
  }

  const hrvLow = hrvChange !== null && hrvChange <= -10;
  const rhrHigh = restingHrDelta !== null && restingHrDelta >= 3;
  if (hrvLow || rhrHigh) {
    const evidence = [
      hrvLow && hrvChange !== null
        ? `HRV is ${Math.abs(Math.round(hrvChange))}% below your baseline`
        : null,
      rhrHigh && restingHrDelta !== null
        ? `resting HR is ${Math.round(restingHrDelta)} bpm above it`
        : null,
    ]
      .filter(Boolean)
      .join(" and ");
    push({
      id: "prioritize-recovery",
      title: "Prioritize recovery",
      body: `${evidence.charAt(0).toUpperCase()}${evidence.slice(1)}. Make the next hard session shorter and easier, and aim for an earlier night.`,
      tone: "watch",
    });
  }

  if (sleep !== null && sleep < 7) {
    push({
      id: "protect-sleep",
      title: "Protect sleep tonight",
      body: `You average ${formatDurationShort(sleep * 3_600)} of sleep over the last 7 days. Go to bed 30 minutes earlier tonight; sleep is the base for every hard session.`,
      tone: "watch",
    });
  }

  if (form !== null && form < -20 && formState?.tone !== "overloaded") {
    push({
      id: "keep-today-easy",
      title: "Keep today easy",
      body: `Form is ${formatSigned(form)}. An easy session or rest today will help you absorb the last block of training.`,
      tone: "watch",
    });
  }

  if (form !== null && form >= 5 && (restDays === null || restDays >= 2)) {
    const restText =
      restDays === null
        ? "It has been a while since your last session"
        : `Your last session was ${restDays === 2 ? "2 days ago" : `${restDays} days ago`}`;
    push({
      id: "you-are-fresh",
      title: "You are fresh",
      body: `Form is ${formatSigned(form)}. ${restText}. This is a good day for a quality session or a race-pace effort.`,
      tone: "good",
      href: "/planning",
      linkLabel: "Plan a workout",
    });
  }

  if (loadChange !== null && loadChange < -40) {
    push(
      snapshot.load.sessions > 0
        ? {
            id: "build-back-steadily",
            title: "Build back steadily",
            body: `Last 7 days are ${Math.abs(Math.round(loadChange))}% below your 4-week average. Add one easy session before any intensity.`,
            tone: "neutral",
          }
        : {
            id: "restart-gently",
            title: "Restart gently",
            body: "You have no load logged in the last 7 days. Start with an easy 30-minute session before returning to hard work.",
            tone: "neutral",
          },
    );
  }

  if (
    !buildTooFast &&
    !hrvLow &&
    !rhrHigh &&
    formState?.tone !== "overloaded" &&
    (form === null || form >= -20) &&
    hrvChange !== null &&
    hrvChange >= 0 &&
    sleep !== null &&
    sleep >= 7
  ) {
    push({
      id: "good-time-to-build",
      title: "Good time to build",
      body: "Sleep and HRV are at or above your baseline. A small, steady rise in volume is safe this week.",
      tone: "good",
    });
  }

  if (
    !buildTooFast &&
    snapshot.load.activeDays >= 4 &&
    sleep !== null &&
    sleep >= 7 &&
    (form === null || form >= -20)
  ) {
    push({
      id: "keep-the-rhythm",
      title: "Keep the rhythm",
      body: `You trained on ${snapshot.load.activeDays} of the last 7 days and recovery markers are stable. Hold the same pattern this week.`,
      tone: "good",
    });
  }

  push({
    id: "stay-consistent",
    title: "Stay consistent",
    body: "Aim for three or more sessions this week and keep one full rest day.",
    tone: "neutral",
    href: "/planning",
    linkLabel: "Open planning",
  });

  const topSport = snapshot.sportMix[0];
  if (
    topSport &&
    topSport.sessions >= 2 &&
    snapshot.sportMix.length === 1
  ) {
    const label = SPORT_GROUPS[topSport.group].label.toLowerCase();
    push({
      id: "vary-your-sports",
      title: "Add some variety",
      body: `Your last 7 days include ${topSport.sessions} ${label} ${topSport.sessions === 1 ? "session" : "sessions"} and no other sport. ${SPORT_VARIETY_TIPS[topSport.group]}`,
      tone: "neutral",
    });
  } else if (
    topSport &&
    topSport.sessions >= 2 &&
    snapshot.sportMix.length >= 2 &&
    topSport.share <= 0.75
  ) {
    const names = snapshot.sportMix.map((item) =>
      SPORT_GROUPS[item.group].label.toLowerCase(),
    );
    const list =
      names.length === 2
        ? `${names[0]} and ${names[1]}`
        : `${names.slice(0, -1).join(", ")}, and ${names[names.length - 1]}`;
    push({
      id: "good-sport-mix",
      title: "Good sport mix",
      body: `You logged ${list} sessions in the last 7 days. Spreading load across sports helps you stay fresh and strong.`,
      tone: "good",
    });
  }

  if (snapshot.hrv7d === null || sleep === null) {
    push({
      id: "log-recovery-daily",
      title: "Log recovery daily",
      body: "Add sleep and HRV to your intervals.icu wellness entries so these tips can adapt to your recovery.",
      tone: "neutral",
    });
  } else {
    push({
      id: "review-form-weekly",
      title: "Review form each week",
      body: "Keep form between -10 and +5 for steady training, then let it rise before a race.",
      tone: "neutral",
    });
  }

  return tips.slice(0, 4);
}
