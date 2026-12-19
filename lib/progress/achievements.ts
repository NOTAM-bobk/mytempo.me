import { getActivityDateKey, getEventStartKey } from "@/lib/calendar";
import { diffDays, type DateKey } from "@/lib/date-keys";
import type {
  ActivitySummary,
  CalendarEventSummary,
} from "@/lib/intervals/types";
import type { WeekAnalysis } from "./compliance";
import type { Achievement, AchievementCategory } from "./types";

export type AchievementInput = {
  /** Chronological weeks, oldest first, including the current week. */
  history: readonly WeekAnalysis[];
  activities: readonly ActivitySummary[];
  events: readonly CalendarEventSummary[];
  today: DateKey;
  /** Activity ids whose streams showed a negative split. */
  negativeSplitActivityIds: ReadonlySet<string>;
};

type Unlock = { unlocked: boolean; date: DateKey | null; progress: number };

const ZERO_EGO_MAX_ABOVE_TARGET = 0.05;

function dayTimestamp(day: DateKey): string {
  return `${day}T12:00:00`;
}

function weekHasRecoveryAction(week: WeekAnalysis): boolean {
  if (
    week.breakdown.hasPlannedSessions &&
    week.restDays.some((day) => day.honored)
  ) {
    return true;
  }
  return week.planned.some(
    (item) =>
      item.outcome === "swapped" ||
      (item.outcome === "completed" && item.easyTarget),
  );
}

/** Longest run of consecutive weeks that meet predicate. */
function streakInfo(
  weeks: readonly WeekAnalysis[],
  predicate: (week: WeekAnalysis) => boolean,
  target: number,
): { best: number; reachedAt: DateKey | null } {
  let current = 0;
  let best = 0;
  let reachedAt: DateKey | null = null;
  for (const week of weeks) {
    if (!predicate(week)) {
      current = 0;
      continue;
    }
    current += 1;
    if (current > best) best = current;
    if (current >= target && reachedAt === null) {
      reachedAt = week.weekEnd;
    }
  }
  return { best, reachedAt };
}

function buildAchievement(args: {
  id: string;
  slug: string;
  title: string;
  category: AchievementCategory;
  description: string;
  criteriaText: string;
  xpReward: number;
  unlock: Unlock;
  progressLabel: string;
}): Achievement {
  const progress = Math.min(1, Math.max(0, args.unlock.progress));
  return {
    id: args.id,
    slug: args.slug,
    title: args.title,
    category: args.category,
    description: args.description,
    criteriaText: args.criteriaText,
    ...(args.unlock.unlocked && args.unlock.date
      ? { unlockedAtIso: dayTimestamp(args.unlock.date) }
      : {}),
    progress,
    progressLabel: args.progressLabel,
    xpReward: args.xpReward,
  };
}

/**
 * Evaluate the six discipline badges. Each badge is deterministic from the
 * weekly analyses and activity data; unlockedAtIso is the date the criteria
 * were first met (the ledger keeps the original date over time).
 */
export function evaluateAchievements(input: AchievementInput): Achievement[] {
  const { history } = input;

  /* Actually Rested: first honored rest day with no unplanned hard session. */
  const honoredRestDays = history
    .filter((week) => week.breakdown.hasPlannedSessions)
    .flatMap((week) => week.restDays)
    .filter((day) => day.honored)
    .map((day) => day.day)
    .sort();
  const firstRestDay = honoredRestDays[0] ?? null;
  const rested: Unlock = {
    unlocked: firstRestDay !== null,
    date: firstRestDay,
    progress: firstRestDay !== null ? 1 : 0,
  };

  /* Zero Ego Day: planned easy session finished inside zones 1-2. */
  let zeroEgoDay: DateKey | null = null;
  for (const week of history) {
    for (const item of week.planned) {
      if (
        item.outcome === "completed" &&
        item.easyTarget &&
        item.aboveTargetShare !== null &&
        item.aboveTargetShare <= ZERO_EGO_MAX_ABOVE_TARGET
      ) {
        if (zeroEgoDay === null || item.day < zeroEgoDay) zeroEgoDay = item.day;
      }
    }
  }
  const zeroEgo: Unlock = {
    unlocked: zeroEgoDay !== null,
    date: zeroEgoDay,
    progress: zeroEgoDay !== null ? 1 : 0,
  };

  /* Negative Split: stream analysis found a faster, controlled second half. */
  let negativeSplitDay: DateKey | null = null;
  if (input.negativeSplitActivityIds.size > 0) {
    for (const activity of input.activities) {
      if (!input.negativeSplitActivityIds.has(activity.id)) continue;
      const day = getActivityDateKey(activity);
      if (!day) continue;
      if (negativeSplitDay === null || day < negativeSplitDay) {
        negativeSplitDay = day;
      }
    }
  }
  const negativeSplit: Unlock = {
    unlocked: negativeSplitDay !== null,
    date: negativeSplitDay,
    progress: negativeSplitDay !== null ? 1 : 0,
  };

  /* Recovery Streak: 4 consecutive completed weeks with recovery actions. */
  const recoveryStreak = streakInfo(
    history,
    (week) => week.isComplete && weekHasRecoveryAction(week),
    4,
  );
  const recoveryUnlock: Unlock = {
    unlocked: recoveryStreak.reachedAt !== null,
    date: recoveryStreak.reachedAt,
    progress: Math.min(1, recoveryStreak.best / 4),
  };

  /* Consistency Anchor: 4 consecutive completed weeks at 80% or higher. */
  const consistencyStreak = streakInfo(
    history,
    (week) =>
      week.isComplete &&
      week.breakdown.mode !== "empty" &&
      week.breakdown.overallScore >= 80,
    4,
  );
  const consistencyUnlock: Unlock = {
    unlocked: consistencyStreak.reachedAt !== null,
    date: consistencyStreak.reachedAt,
    progress: Math.min(1, consistencyStreak.best / 4),
  };

  /* Taper Master: a completed taper week before a race, done as planned. */
  const taper = evaluateTaperWeek(history, input.events);
  const taperUnlock: Unlock = {
    unlocked: taper.date !== null,
    date: taper.date,
    progress: taper.date !== null ? 1 : 0,
  };

  return [
    buildAchievement({
      id: "actually-rested",
      slug: "actually-rested",
      title: "Actually Rested",
      category: "recovery",
      description: "Took a scheduled off day with zero unplanned hard workouts.",
      criteriaText:
        "Honor a planned rest day: no unplanned moderate or hard session on a day with no planned workout (25% or more zone time in zone 3+ counts as hard).",
      xpReward: 75,
      unlock: rested,
      progressLabel: rested.unlocked ? "Rest day honored" : "0 of 1 rest day",
    }),
    buildAchievement({
      id: "zero-ego-day",
      slug: "zero-ego-day",
      title: "Zero Ego Day",
      category: "execution",
      description:
        "Completed an easy or Zone 2 workout with effort strictly inside the target zone.",
      criteriaText:
        "Finish a planned easy session with 95% or more of its zone time in zones 1 and 2.",
      xpReward: 100,
      unlock: zeroEgo,
      progressLabel: zeroEgo.unlocked ? "Easy day kept easy" : "0 of 1 session",
    }),
    buildAchievement({
      id: "negative-split",
      slug: "negative-split",
      title: "Negative Split",
      category: "execution",
      description:
        "Finished the second half of a run or ride faster than the first at controlled heart rate.",
      criteriaText:
        "A 20+ minute run or ride where the second half is at least 0.5% faster and average heart rate rises by no more than 2 bpm.",
      xpReward: 100,
      unlock: negativeSplit,
      progressLabel: negativeSplit.unlocked
        ? "Negative split found"
        : "0 of 1 session",
    }),
    buildAchievement({
      id: "recovery-streak",
      slug: "recovery-streak",
      title: "Recovery Streak",
      category: "recovery",
      description:
        "Followed recovery or easy-day adjustments for 4 consecutive weeks.",
      criteriaText:
        "Four completed weeks in a row, each with at least one honored rest day, smart recovery swap, or completed easy session.",
      xpReward: 150,
      unlock: recoveryUnlock,
      progressLabel: `${Math.min(4, recoveryStreak.best)} of 4 weeks`,
    }),
    buildAchievement({
      id: "taper-master",
      slug: "taper-master",
      title: "Taper Master",
      category: "taper",
      description:
        "Stayed within planned volume and intensity limits during a taper week.",
      criteriaText:
        "In the 14 days before a race, complete a planned week with every session done, rest days honored, actual load within 105% of plan, and planned load below the week before.",
      xpReward: 150,
      unlock: taperUnlock,
      progressLabel: taperUnlock.unlocked ? "Taper week done" : "0 of 1 week",
    }),
    buildAchievement({
      id: "consistency-anchor",
      slug: "consistency-anchor",
      title: "Consistency Anchor",
      category: "discipline",
      description: "Logged 80% or higher weekly compliance for 4 consecutive weeks.",
      criteriaText:
        "Four completed weeks in a row, each scoring 80% or higher on the weekly Progress score.",
      xpReward: 200,
      unlock: consistencyUnlock,
      progressLabel: `${Math.min(4, consistencyStreak.best)} of 4 weeks`,
    }),
  ];
}

function evaluateTaperWeek(
  history: readonly WeekAnalysis[],
  events: readonly CalendarEventSummary[],
): { date: DateKey | null } {
  const raceDays: DateKey[] = [];
  for (const event of events) {
    if (
      event.category !== "RACE_A" &&
      event.category !== "RACE_B" &&
      event.category !== "RACE_C"
    ) {
      continue;
    }
    const day = getEventStartKey(event);
    if (day) raceDays.push(day);
  }
  if (raceDays.length === 0) return { date: null };

  for (let index = 0; index < history.length; index += 1) {
    const week = history[index]!;
    if (!week.isComplete) continue;
    if (week.breakdown.mode !== "planned" || week.planned.length === 0) continue;

    const isTaper = raceDays.some((raceDay) => {
      if (raceDay <= week.weekEnd) return false;
      return diffDays(raceDay, week.weekEnd) <= 14;
    });
    if (!isTaper) continue;
    if (week.breakdown.sessionCompletion < 100) continue;
    const restOk =
      week.restDays.length === 0 || week.breakdown.restDayCompliance >= 100;
    if (!restOk) continue;
    const plannedLoad = week.plannedLoad;
    if (plannedLoad === null || plannedLoad <= 0) continue;
    if (week.actualLoad > plannedLoad * 1.05) continue;

    const previous = index > 0 ? history[index - 1]! : null;
    if (
      previous &&
      previous.plannedLoad !== null &&
      previous.plannedLoad > 0 &&
      plannedLoad >= previous.plannedLoad
    ) {
      continue;
    }
    return { date: week.weekEnd };
  }
  return { date: null };
}
