import { startOfWeekKey, type DateKey } from "@/lib/date-keys";
import type { ActivitySummary } from "@/lib/intervals/types";
import type { WeekAnalysis } from "./compliance";
import type {
  Achievement,
  RankProgress,
  RankTier,
  SilentPr,
  SilentPrType,
  XpEvent,
  XpEventType,
  XpLimitPeriod,
} from "./types";

/* -------------------------------------------------------------------------- */
/* XP rules                                                                   */
/* -------------------------------------------------------------------------- */

/**
 * Base XP amounts. Training awards scale with session duration; the weekly
 * bonus scales with the compliance score. The athlete's rank multiplier is
 * applied on top, then daily, weekly, and monthly limits cap the award.
 */
export const XP_RULES = {
  /** Completed planned workout: 30 XP base + 1 XP per 2 minutes (max +60). */
  plannedWorkoutCompletedBase: 30,
  plannedWorkoutMinutesPerStep: 2,
  plannedWorkoutBonusMax: 60,
  /** Easy-day discipline: 20 XP base + 1 XP per 5 minutes (max +20). */
  easyDayDisciplineBase: 20,
  easyDayMinutesPerStep: 5,
  easyDayBonusMax: 20,
  restDayHonored: 40,
  smartRecoverySwap: 35,
  /** Weekly bonus: 150 XP at 80% score + 5 XP per point above 80 (max 250). */
  weeklyComplianceBonusBase: 150,
  weeklyComplianceBonusPerPoint: 5,
  weeklyComplianceBonusMax: 250,
} as const;

/** Complete planned workouts earn XP at most twice per day. */
export const MAX_COMPLETED_XP_PER_DAY = 2;
/** Days with this share of easy-session zone time above target still earn XP. */
export const EASY_DISCIPLINE_MAX_ABOVE_TARGET = 0.1;
/** Weekly bonus threshold: compliance (or fallback score) of 80 or more. */
export const WEEKLY_BONUS_THRESHOLD = 80;

/** Most XP that can be awarded in one calendar day. */
export const DAILY_XP_LIMIT = 300;
/** Most XP that can be awarded in one week (Monday through Sunday). */
export const WEEKLY_XP_LIMIT = 1_200;
/** Most XP that can be awarded in one calendar month. */
export const MONTHLY_XP_LIMIT = 4_000;

export const SILENT_PR_XP: Record<SilentPrType, number> = {
  power_hr_20m: 150,
  fastest_5k_block: 125,
  fastest_10k_block: 150,
  longest_run: 125,
  longest_ride: 125,
  biggest_climb: 100,
  biggest_week: 125,
  best_swim_pace: 100,
  lowest_rhr_7d: 100,
  aerobic_efficiency: 100,
};

/* -------------------------------------------------------------------------- */
/* Ranks                                                                      */
/* -------------------------------------------------------------------------- */

export const RANK_TIERS: readonly RankTier[] = [
  {
    id: "starter",
    name: "Starter",
    minXp: 0,
    minConsistentWeeks: 0,
    xpMultiplier: 1,
  },
  {
    id: "consistent",
    name: "Consistent",
    minXp: 500,
    minConsistentWeeks: 1,
    xpMultiplier: 1.1,
  },
  {
    id: "disciplined",
    name: "Disciplined",
    minXp: 1_500,
    minConsistentWeeks: 2,
    xpMultiplier: 1.2,
  },
  {
    id: "durable",
    name: "Durable",
    minXp: 3_500,
    minConsistentWeeks: 4,
    xpMultiplier: 1.3,
  },
  {
    id: "peak-builder",
    name: "Peak Builder",
    minXp: 7_000,
    minConsistentWeeks: 6,
    xpMultiplier: 1.4,
  },
  {
    id: "race-ready",
    name: "Race Ready",
    minXp: 12_000,
    minConsistentWeeks: 8,
    xpMultiplier: 1.5,
  },
  {
    id: "endurance-strategist",
    name: "Endurance Strategist",
    minXp: 20_000,
    minConsistentWeeks: 10,
    xpMultiplier: 1.6,
  },
];

/** Weeks at or above this score count toward rank consistency. */
export const CONSISTENT_WEEK_THRESHOLD = 80;

export function countConsistentWeeks(
  history: readonly WeekAnalysis[],
): number {
  return history.filter(
    (week) =>
      week.isComplete &&
      week.breakdown.mode !== "empty" &&
      week.breakdown.overallScore >= CONSISTENT_WEEK_THRESHOLD,
  ).length;
}

/**
 * Rank comes from total XP plus completed weeks at 80% or more. A tier only
 * unlocks when both thresholds are met.
 */
export function getRankProgress(
  totalXp: number,
  consistentWeeks: number,
): RankProgress {
  const safeXp = Math.max(0, Math.floor(totalXp));
  const safeWeeks = Math.max(0, Math.floor(consistentWeeks));

  let current = RANK_TIERS[0]!;
  for (const tier of RANK_TIERS) {
    if (safeXp >= tier.minXp && safeWeeks >= tier.minConsistentWeeks) {
      current = tier;
    }
  }
  const currentIndex = RANK_TIERS.indexOf(current);
  const next = RANK_TIERS[currentIndex + 1] ?? null;

  if (!next) {
    return {
      current,
      next: null,
      totalXp: safeXp,
      consistentWeeks: safeWeeks,
      xpIntoRank: safeXp - current.minXp,
      xpForNext: 0,
      xpToNext: 0,
      progressRatio: 1,
      weeksNeededForNext: 0,
    };
  }

  const span = next.minXp - current.minXp;
  const progressRatio =
    span <= 0 ? 1 : Math.min(1, Math.max(0, (safeXp - current.minXp) / span));

  return {
    current,
    next,
    totalXp: safeXp,
    consistentWeeks: safeWeeks,
    xpIntoRank: safeXp - current.minXp,
    xpForNext: span,
    xpToNext: Math.max(0, next.minXp - safeXp),
    progressRatio,
    weeksNeededForNext: Math.max(0, next.minConsistentWeeks - safeWeeks),
  };
}

export type RankTierState = {
  tier: RankTier;
  index: number;
  isCurrent: boolean;
  isNext: boolean;
  reached: boolean;
  /** Total XP earned beyond this tier's minimum. */
  xpInto: number;
  xpMissing: number;
  weeksMissing: number;
  /** 0..1 progress from the previous tier's XP threshold to this one. */
  progressRatio: number;
};

/**
 * Every rank tier with its state for the current athlete, in order. Used by
 * the rank dialog to show reached, current, next, and locked ranks.
 */
export function getRankTierStates(
  totalXp: number,
  consistentWeeks: number,
): RankTierState[] {
  const progress = getRankProgress(totalXp, consistentWeeks);
  const currentIndex = RANK_TIERS.findIndex(
    (tier) => tier.id === progress.current.id,
  );
  return RANK_TIERS.map((tier, index) => {
    const previousMinXp = index === 0 ? 0 : RANK_TIERS[index - 1]!.minXp;
    const span = Math.max(0, tier.minXp - previousMinXp);
    const reached = index <= currentIndex;
    const progressRatio = reached
      ? 1
      : span <= 0
        ? 1
        : Math.min(
            1,
            Math.max(0, (progress.totalXp - previousMinXp) / span),
          );
    return {
      tier,
      index,
      isCurrent: index === currentIndex,
      isNext: index === currentIndex + 1,
      reached,
      xpInto: Math.max(0, progress.totalXp - tier.minXp),
      xpMissing: Math.max(0, tier.minXp - progress.totalXp),
      weeksMissing: Math.max(0, tier.minConsistentWeeks - progress.consistentWeeks),
      progressRatio,
    };
  });
}

/* -------------------------------------------------------------------------- */
/* Activity scaling helpers                                                   */
/* -------------------------------------------------------------------------- */

function safeDurationSeconds(seconds: number | null | undefined): number {
  if (typeof seconds !== "number" || !Number.isFinite(seconds) || seconds <= 0) {
    return 0;
  }
  return seconds;
}

/** Completed planned workout: 30 XP base + 1 XP per 2 minutes (max +60). */
export function baseXpForCompletedWorkout(
  durationSeconds: number | null | undefined,
): number {
  const minutes = safeDurationSeconds(durationSeconds) / 60;
  const bonus = Math.min(
    XP_RULES.plannedWorkoutBonusMax,
    Math.round(minutes / XP_RULES.plannedWorkoutMinutesPerStep),
  );
  return XP_RULES.plannedWorkoutCompletedBase + bonus;
}

/** Easy-day discipline: 20 XP base + 1 XP per 5 minutes (max +20). */
export function baseXpForEasyDay(
  durationSeconds: number | null | undefined,
): number {
  const minutes = safeDurationSeconds(durationSeconds) / 60;
  const bonus = Math.min(
    XP_RULES.easyDayBonusMax,
    Math.floor(minutes / XP_RULES.easyDayMinutesPerStep),
  );
  return XP_RULES.easyDayDisciplineBase + bonus;
}

/** Weekly bonus: 150 XP at 80% + 5 XP per point above 80, capped at 250. */
export function baseXpForWeeklyBonus(score: number): number {
  const clamped = Math.max(
    WEEKLY_BONUS_THRESHOLD,
    Math.min(100, Math.round(Number.isFinite(score) ? score : WEEKLY_BONUS_THRESHOLD)),
  );
  return Math.min(
    XP_RULES.weeklyComplianceBonusMax,
    XP_RULES.weeklyComplianceBonusBase +
      (clamped - WEEKLY_BONUS_THRESHOLD) *
        XP_RULES.weeklyComplianceBonusPerPoint,
  );
}

/* -------------------------------------------------------------------------- */
/* XP events                                                                  */
/* -------------------------------------------------------------------------- */

export type XpInput = {
  history: readonly WeekAnalysis[];
  /** Achievements with unlockedAtIso set from the ledger when unlocked. */
  achievements: readonly Achievement[];
  /** Union of detected and stored PRs, newest first or any order. */
  prs: readonly SilentPr[];
  /**
   * Optional activity records so training XP can scale with the real moving
   * time. When an activity is missing, the planned duration is used.
   */
  activities?: readonly ActivitySummary[];
};

export type XpSummary = {
  events: XpEvent[];
  totalXp: number;
  consistentWeeks: number;
  xpByType: Record<XpEventType, number>;
};

function emptyXpByType(): Record<XpEventType, number> {
  return {
    planned_workout_completed: 0,
    easy_day_discipline: 0,
    rest_day_honored: 0,
    smart_recovery_swap: 0,
    weekly_compliance_bonus: 0,
    achievement_unlocked: 0,
    silent_pr_unlocked: 0,
  };
}

function dayTimestamp(day: DateKey): string {
  return `${day}T12:00:00`;
}

type PendingXpEvent = Omit<
  XpEvent,
  "xp" | "baseXp" | "rawXp" | "rankMultiplier" | "rankId" | "limitedBy"
> & {
  baseXp: number;
};

function eventDayKey(timestampIso: string): DateKey {
  return timestampIso.slice(0, 10) as DateKey;
}

/** Consistent weeks whose Sunday has arrived by the given day. */
function countConsistentWeeksThrough(
  history: readonly WeekAnalysis[],
  day: DateKey,
): number {
  let count = 0;
  for (const week of history) {
    if (
      week.isComplete &&
      week.breakdown.mode !== "empty" &&
      week.breakdown.overallScore >= CONSISTENT_WEEK_THRESHOLD &&
      week.weekEnd <= day
    ) {
      count += 1;
    }
  }
  return count;
}

function sessionDurationSeconds(
  item: WeekAnalysis["planned"][number],
  activityById: ReadonlyMap<string, ActivitySummary>,
): number {
  const activity = item.activityId ? activityById.get(item.activityId) : undefined;
  return safeDurationSeconds(
    activity?.movingTimeSeconds ?? item.event.plannedTimeSeconds,
  );
}

/**
 * Build the auditable XP ledger from weekly analyses, achievements, and
 * silent PRs. Every event has a stable id, so the same data always yields
 * the same points and the history never shows mystery awards.
 *
 * 1. Base XP is set by the source and, for training, scaled by session
 *    duration or weekly score.
 * 2. Events are simulated oldest first. Each award is multiplied by the XP
 *    multiplier of the rank reached from XP earned before it.
 * 3. Daily, weekly (Monday start), and monthly limits cap the awarded XP.
 *    Capped awards stay in the ledger with their raw value and limit reason.
 */
export function computeXpSummary(input: XpInput): XpSummary {
  const pending: PendingXpEvent[] = [];
  const activityById = new Map<string, ActivitySummary>();
  for (const activity of input.activities ?? []) {
    activityById.set(activity.id, activity);
  }

  for (const week of input.history) {
    // Completed planned workouts: base + duration scaling, at most two per day.
    const completedByDay = new Map<DateKey, typeof week.planned>();
    for (const item of week.planned) {
      if (item.outcome !== "completed") continue;
      const list = completedByDay.get(item.day) ?? [];
      list.push(item);
      completedByDay.set(item.day, list);
    }
    for (const [day, items] of completedByDay) {
      const ordered = [...items].sort((a, b) =>
        a.event.id.localeCompare(b.event.id),
      );
      for (const item of ordered.slice(0, MAX_COMPLETED_XP_PER_DAY)) {
        const duration = sessionDurationSeconds(item, activityById);
        pending.push({
          id: `completed:${item.event.id}`,
          timestampIso: item.activityStartIso ?? dayTimestamp(day),
          type: "planned_workout_completed",
          baseXp: baseXpForCompletedWorkout(duration),
          title: `Completed ${item.event.name}`,
          ...(item.activityId ? { sourceActivityId: item.activityId } : {}),
          metadata: {
            weekStart: week.weekStart,
            day,
            ...(duration > 0
              ? { durationMinutes: Math.round(duration / 60) }
              : {}),
            ...(item.compliance?.percent !== null &&
            item.compliance?.percent !== undefined
              ? { compliance: item.compliance.percent }
              : {}),
          },
        });
      }
    }

    for (const item of week.planned) {
      if (
        item.outcome === "completed" &&
        item.easyTarget &&
        item.aboveTargetShare !== null &&
        item.aboveTargetShare <= EASY_DISCIPLINE_MAX_ABOVE_TARGET
      ) {
        const duration = sessionDurationSeconds(item, activityById);
        pending.push({
          id: `easy:${item.event.id}`,
          timestampIso: item.activityStartIso ?? dayTimestamp(item.day),
          type: "easy_day_discipline",
          baseXp: baseXpForEasyDay(duration),
          title: `Kept it easy: ${item.event.name}`,
          ...(item.activityId ? { sourceActivityId: item.activityId } : {}),
          metadata: {
            weekStart: week.weekStart,
            day: item.day,
            aboveTargetPercent: Math.round(item.aboveTargetShare * 100),
            ...(duration > 0
              ? { durationMinutes: Math.round(duration / 60) }
              : {}),
          },
        });
      }

      if (item.outcome === "swapped") {
        pending.push({
          id: `swap:${item.event.id}`,
          timestampIso: dayTimestamp(item.day),
          type: "smart_recovery_swap",
          baseXp: XP_RULES.smartRecoverySwap,
          title: `Swapped ${item.event.name} for recovery`,
          metadata: {
            weekStart: week.weekStart,
            day: item.day,
            lowReadiness: true,
          },
        });
      }
    }

    // Rest-day XP needs a plan to rest from. Weeks without planned sessions
    // use the fallback score and never pay for inactivity.
    if (!week.breakdown.hasPlannedSessions) continue;
    for (const day of week.restDays) {
      if (!day.honored) continue;
      pending.push({
        id: `rest:${day.day}`,
        timestampIso: dayTimestamp(day.day),
        type: "rest_day_honored",
        baseXp: XP_RULES.restDayHonored,
        title: "Honored rest day",
        metadata: { weekStart: week.weekStart, day: day.day },
      });
    }

    if (
      week.isComplete &&
      week.breakdown.mode !== "empty" &&
      week.breakdown.overallScore >= WEEKLY_BONUS_THRESHOLD
    ) {
      const score = week.breakdown.overallScore;
      pending.push({
        id: `weekly:${week.weekStart}`,
        timestampIso: `${week.weekEnd}T23:59:00`,
        type: "weekly_compliance_bonus",
        baseXp: baseXpForWeeklyBonus(score),
        title:
          week.breakdown.mode === "planned"
            ? `Weekly bonus: ${score}% compliance`
            : `Weekly bonus: consistent week (${score}%)`,
        metadata: {
          weekStart: week.weekStart,
          score,
          mode: week.breakdown.mode,
        },
      });
    }
  }

  for (const achievement of input.achievements) {
    if (!achievement.unlockedAtIso) continue;
    pending.push({
      id: `achievement:${achievement.id}`,
      timestampIso: achievement.unlockedAtIso,
      type: "achievement_unlocked",
      baseXp: achievement.xpReward,
      title: `Badge unlocked: ${achievement.title}`,
      metadata: { achievementId: achievement.id },
    });
  }

  for (const pr of input.prs) {
    pending.push({
      id: `pr:${pr.id}`,
      timestampIso: pr.unlockedAtIso ?? dayTimestamp(pr.achievedDateIso),
      type: "silent_pr_unlocked",
      baseXp: SILENT_PR_XP[pr.type],
      title: `Silent PR: ${pr.title}`,
      ...(pr.activityId ? { sourceActivityId: pr.activityId } : {}),
      metadata: {
        metricLabel: pr.metricLabel,
        achievedDate: pr.achievedDateIso,
      },
    });
  }

  // Oldest first, so each award sees the rank reached before it.
  pending.sort(
    (a, b) =>
      a.timestampIso.localeCompare(b.timestampIso) ||
      a.id.localeCompare(b.id),
  );

  const events: XpEvent[] = [];
  const dayUsage = new Map<DateKey, number>();
  const weekUsage = new Map<DateKey, number>();
  const monthUsage = new Map<string, number>();
  let totalXp = 0;

  for (const item of pending) {
    const day = eventDayKey(item.timestampIso);
    const weekStart = startOfWeekKey(day, 1);
    const monthKey = day.slice(0, 7);
    const weeksSoFar = countConsistentWeeksThrough(input.history, day);
    const rankAtAward = getRankProgress(totalXp, weeksSoFar).current;
    const rawXp = Math.round(item.baseXp * rankAtAward.xpMultiplier);

    const dailyLeft = Math.max(
      0,
      DAILY_XP_LIMIT - (dayUsage.get(day) ?? 0),
    );
    const weeklyLeft = Math.max(
      0,
      WEEKLY_XP_LIMIT - (weekUsage.get(weekStart) ?? 0),
    );
    const monthlyLeft = Math.max(
      0,
      MONTHLY_XP_LIMIT - (monthUsage.get(monthKey) ?? 0),
    );
    const available = Math.min(dailyLeft, weeklyLeft, monthlyLeft);
    const xp = Math.max(0, Math.min(rawXp, available));

    let limitedBy: XpLimitPeriod | undefined;
    if (xp < rawXp) {
      if (available === dailyLeft) limitedBy = "daily";
      else if (available === weeklyLeft) limitedBy = "weekly";
      else limitedBy = "monthly";
    }

    totalXp += xp;
    dayUsage.set(day, (dayUsage.get(day) ?? 0) + xp);
    weekUsage.set(weekStart, (weekUsage.get(weekStart) ?? 0) + xp);
    monthUsage.set(monthKey, (monthUsage.get(monthKey) ?? 0) + xp);

    events.push({
      ...item,
      xp,
      rawXp,
      rankMultiplier: rankAtAward.xpMultiplier,
      rankId: rankAtAward.id,
      ...(limitedBy ? { limitedBy } : {}),
    });
  }

  events.sort(
    (a, b) =>
      b.timestampIso.localeCompare(a.timestampIso) ||
      b.id.localeCompare(a.id),
  );

  const xpByType = emptyXpByType();
  for (const event of events) {
    xpByType[event.type] += event.xp;
  }

  return {
    events,
    totalXp,
    consistentWeeks: countConsistentWeeks(input.history),
    xpByType,
  };
}
