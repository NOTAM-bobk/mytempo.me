import type { DateKey } from "@/lib/date-keys";
import type { WeekAnalysis } from "./compliance";
import type {
  Achievement,
  RankProgress,
  RankTier,
  SilentPr,
  SilentPrType,
  XpEvent,
  XpEventType,
} from "./types";

/* -------------------------------------------------------------------------- */
/* XP rules                                                                   */
/* -------------------------------------------------------------------------- */

export const XP_RULES = {
  plannedWorkoutCompleted: 50,
  easyDayDiscipline: 25,
  restDayHonored: 40,
  smartRecoverySwap: 35,
  weeklyComplianceBonus: 150,
} as const;

/** Complete planned workouts earn XP at most twice per day. */
export const MAX_COMPLETED_XP_PER_DAY = 2;
/** Days with this share of easy-session zone time above target still earn XP. */
export const EASY_DISCIPLINE_MAX_ABOVE_TARGET = 0.1;
/** Weekly bonus threshold: compliance (or fallback score) of 80 or more. */
export const WEEKLY_BONUS_THRESHOLD = 80;

export const SILENT_PR_XP: Record<SilentPrType, number> = {
  power_hr_20m: 150,
  fastest_5k_block: 125,
  lowest_rhr_7d: 100,
  aerobic_efficiency: 100,
};

/* -------------------------------------------------------------------------- */
/* Ranks                                                                      */
/* -------------------------------------------------------------------------- */

export const RANK_TIERS: readonly RankTier[] = [
  { id: "starter", name: "Starter", minXp: 0, minConsistentWeeks: 0 },
  { id: "consistent", name: "Consistent", minXp: 500, minConsistentWeeks: 1 },
  { id: "disciplined", name: "Disciplined", minXp: 1_500, minConsistentWeeks: 2 },
  { id: "durable", name: "Durable", minXp: 3_500, minConsistentWeeks: 4 },
  { id: "peak-builder", name: "Peak Builder", minXp: 7_000, minConsistentWeeks: 6 },
  { id: "race-ready", name: "Race Ready", minXp: 12_000, minConsistentWeeks: 8 },
  {
    id: "endurance-strategist",
    name: "Endurance Strategist",
    minXp: 20_000,
    minConsistentWeeks: 10,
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

/* -------------------------------------------------------------------------- */
/* XP events                                                                  */
/* -------------------------------------------------------------------------- */

export type XpInput = {
  history: readonly WeekAnalysis[];
  /** Achievements with unlockedAtIso set from the ledger when unlocked. */
  achievements: readonly Achievement[];
  /** Union of detected and stored PRs, newest first or any order. */
  prs: readonly SilentPr[];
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

/**
 * Build the auditable XP ledger from weekly analyses, achievements, and
 * silent PRs. Every event has a stable id, so the same data always yields
 * the same points and the history never shows mystery awards.
 */
export function computeXpSummary(input: XpInput): XpSummary {
  const events: XpEvent[] = [];

  for (const week of input.history) {
    // Completed planned workouts: +50 XP, at most two per day.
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
        events.push({
          id: `completed:${item.event.id}`,
          timestampIso: item.activityStartIso ?? dayTimestamp(day),
          type: "planned_workout_completed",
          xp: XP_RULES.plannedWorkoutCompleted,
          title: `Completed ${item.event.name}`,
          ...(item.activityId ? { sourceActivityId: item.activityId } : {}),
          metadata: {
            weekStart: week.weekStart,
            day,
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
        events.push({
          id: `easy:${item.event.id}`,
          timestampIso: item.activityStartIso ?? dayTimestamp(item.day),
          type: "easy_day_discipline",
          xp: XP_RULES.easyDayDiscipline,
          title: `Kept it easy: ${item.event.name}`,
          ...(item.activityId ? { sourceActivityId: item.activityId } : {}),
          metadata: {
            weekStart: week.weekStart,
            day: item.day,
            aboveTargetPercent: Math.round(item.aboveTargetShare * 100),
          },
        });
      }

      if (item.outcome === "swapped") {
        events.push({
          id: `swap:${item.event.id}`,
          timestampIso: dayTimestamp(item.day),
          type: "smart_recovery_swap",
          xp: XP_RULES.smartRecoverySwap,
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
      events.push({
        id: `rest:${day.day}`,
        timestampIso: dayTimestamp(day.day),
        type: "rest_day_honored",
        xp: XP_RULES.restDayHonored,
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
      events.push({
        id: `weekly:${week.weekStart}`,
        timestampIso: `${week.weekEnd}T23:59:00`,
        type: "weekly_compliance_bonus",
        xp: XP_RULES.weeklyComplianceBonus,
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
    events.push({
      id: `achievement:${achievement.id}`,
      timestampIso: achievement.unlockedAtIso,
      type: "achievement_unlocked",
      xp: achievement.xpReward,
      title: `Badge unlocked: ${achievement.title}`,
      metadata: { achievementId: achievement.id },
    });
  }

  for (const pr of input.prs) {
    events.push({
      id: `pr:${pr.id}`,
      timestampIso: pr.unlockedAtIso ?? dayTimestamp(pr.achievedDateIso),
      type: "silent_pr_unlocked",
      xp: SILENT_PR_XP[pr.type],
      title: `Silent PR: ${pr.title}`,
      ...(pr.activityId ? { sourceActivityId: pr.activityId } : {}),
      metadata: {
        metricLabel: pr.metricLabel,
        achievedDate: pr.achievedDateIso,
      },
    });
  }

  events.sort(
    (a, b) =>
      b.timestampIso.localeCompare(a.timestampIso) ||
      b.id.localeCompare(a.id),
  );

  const xpByType = emptyXpByType();
  let totalXp = 0;
  for (const event of events) {
    totalXp += event.xp;
    xpByType[event.type] += event.xp;
  }

  return {
    events,
    totalXp,
    consistentWeeks: countConsistentWeeks(input.history),
    xpByType,
  };
}
