import { getActivityDateKey, getEventStartKey } from "@/lib/calendar";
import { diffDays, startOfWeekKey, type DateKey } from "@/lib/date-keys";
import type {
  ActivitySummary,
  CalendarEventSummary,
} from "@/lib/intervals/types";
import type { WeekAnalysis } from "./compliance";
import { getSportGroup, type SportGroupId } from "@/lib/sports";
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
const EARLY_BIRD_START_MINUTES = 7 * 60;
const EARLY_BIRD_MIN_SECONDS = 20 * 60;
const LONG_HAUL_SECONDS = 2 * 60 * 60;
const THREE_SPORT_GROUPS = ["run", "ride", "swim"] as const;

function dayTimestamp(day: DateKey): string {
  return `${day}T12:00:00`;
}

/** Local start day and minutes after midnight, when startDateLocal has a time. */
function localStartParts(
  activity: ActivitySummary,
): { day: DateKey; minutes: number } | null {
  const day = getActivityDateKey(activity);
  if (!day) return null;
  const match = /T(\d{2}):(\d{2})/.exec(activity.startDateLocal ?? "");
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (!Number.isFinite(hours) || !Number.isFinite(minutes)) return null;
  return { day, minutes: hours * 60 + minutes };
}

function isEnduranceGroup(group: SportGroupId): boolean {
  return group === "run" || group === "ride" || group === "swim";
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
 * Evaluate the discipline, recovery, execution, taper, and endurance badges.
 * Each badge is deterministic from the weekly analyses and activity data;
 * unlockedAtIso is the date the criteria were first met (the ledger keeps
 * the original date over time).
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

  /* Smart Swap: took a recovery swap when readiness was low. */
  let swapDay: DateKey | null = null;
  for (const week of history) {
    for (const item of week.planned) {
      if (item.outcome !== "swapped") continue;
      if (swapDay === null || item.day < swapDay) swapDay = item.day;
    }
  }
  const smartSwap: Unlock = {
    unlocked: swapDay !== null,
    date: swapDay,
    progress: swapDay !== null ? 1 : 0,
  };

  /* Two-Week Rhythm: 2 consecutive completed weeks at 70% or higher. */
  const rhythmStreak = streakInfo(
    history,
    (week) =>
      week.isComplete &&
      week.breakdown.mode !== "empty" &&
      week.breakdown.overallScore >= 70,
    2,
  );
  const rhythmUnlock: Unlock = {
    unlocked: rhythmStreak.reachedAt !== null,
    date: rhythmStreak.reachedAt,
    progress: Math.min(1, rhythmStreak.best / 2),
  };

  /* Three-Sport Week: run, ride, and swim in the same Monday-Sunday week. */
  const sportsByWeek = new Map<
    DateKey,
    { groups: Set<SportGroupId>; days: Partial<Record<SportGroupId, DateKey>> }
  >();
  let bestSportsInWeek = 0;
  let threeSportDay: DateKey | null = null;
  for (const activity of input.activities) {
    const day = getActivityDateKey(activity);
    if (!day) continue;
    const group = getSportGroup(activity.type);
    if (!isEnduranceGroup(group)) continue;
    const weekStart = startOfWeekKey(day, 1);
    let entry = sportsByWeek.get(weekStart);
    if (!entry) {
      entry = { groups: new Set<SportGroupId>(), days: {} };
      sportsByWeek.set(weekStart, entry);
    }
    entry.groups.add(group);
    const firstDay = entry.days[group];
    if (!firstDay || day < firstDay) entry.days[group] = day;
    if (entry.groups.size > bestSportsInWeek) {
      bestSportsInWeek = entry.groups.size;
    }
    if (entry.groups.size >= THREE_SPORT_GROUPS.length) {
      const days = THREE_SPORT_GROUPS.map((key) => entry.days[key]).filter(
        (value): value is DateKey => Boolean(value),
      );
      if (days.length === THREE_SPORT_GROUPS.length) {
        const doneDay = days.reduce((latest, value) =>
          value > latest ? value : latest,
        );
        if (threeSportDay === null || doneDay < threeSportDay) {
          threeSportDay = doneDay;
        }
      }
    }
  }
  const threeSport: Unlock = {
    unlocked: threeSportDay !== null,
    date: threeSportDay,
    progress: Math.min(1, bestSportsInWeek / THREE_SPORT_GROUPS.length),
  };

  /* Early Bird: a 20+ minute session that started before 07:00 local time. */
  let earlyBirdDay: DateKey | null = null;
  for (const activity of input.activities) {
    if ((activity.movingTimeSeconds ?? 0) < EARLY_BIRD_MIN_SECONDS) continue;
    const parts = localStartParts(activity);
    if (!parts || parts.minutes >= EARLY_BIRD_START_MINUTES) continue;
    if (earlyBirdDay === null || parts.day < earlyBirdDay) {
      earlyBirdDay = parts.day;
    }
  }
  const earlyBird: Unlock = {
    unlocked: earlyBirdDay !== null,
    date: earlyBirdDay,
    progress: earlyBirdDay !== null ? 1 : 0,
  };

  /* Long Haul: a single run, ride, or swim of 2 hours or more. */
  let longHaulDay: DateKey | null = null;
  let longestSessionSeconds = 0;
  for (const activity of input.activities) {
    if (!isEnduranceGroup(getSportGroup(activity.type))) continue;
    const seconds = Math.max(0, activity.movingTimeSeconds ?? 0);
    if (seconds > longestSessionSeconds) longestSessionSeconds = seconds;
    if (seconds < LONG_HAUL_SECONDS) continue;
    const day = getActivityDateKey(activity);
    if (!day) continue;
    if (longHaulDay === null || day < longHaulDay) longHaulDay = day;
  }
  const longHaul: Unlock = {
    unlocked: longHaulDay !== null,
    date: longHaulDay,
    progress: Math.min(1, longestSessionSeconds / LONG_HAUL_SECONDS),
  };

  /* Perfect Week: 3+ planned sessions, all done, 100% weekly score. */
  let perfectWeekDay: DateKey | null = null;
  let bestPlannedWeekScore = 0;
  for (const week of history) {
    if (!week.isComplete) continue;
    if (
      week.breakdown.mode !== "planned" ||
      !week.breakdown.hasPlannedSessions
    ) {
      continue;
    }
    if (week.planned.length < 3) continue;
    const score = Math.round(week.breakdown.overallScore);
    if (score > bestPlannedWeekScore) bestPlannedWeekScore = score;
    if (week.breakdown.sessionCompletion < 100 || score < 100) continue;
    if (perfectWeekDay === null) perfectWeekDay = week.weekEnd;
  }
  const perfectWeek: Unlock = {
    unlocked: perfectWeekDay !== null,
    date: perfectWeekDay,
    progress: Math.min(1, bestPlannedWeekScore / 100),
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
    buildAchievement({
      id: "smart-swap",
      slug: "smart-swap",
      title: "Smart Swap",
      category: "recovery",
      description:
        "Took a recovery swap on a low-readiness day and let the plan adapt.",
      criteriaText:
        "Accept a recovery swap on a planned day when readiness is low.",
      xpReward: 100,
      unlock: smartSwap,
      progressLabel: smartSwap.unlocked ? "Recovery swap taken" : "0 of 1 swap",
    }),
    buildAchievement({
      id: "two-week-rhythm",
      slug: "two-week-rhythm",
      title: "Two-Week Rhythm",
      category: "discipline",
      description: "Logged 70% or higher weekly compliance for 2 weeks in a row.",
      criteriaText:
        "Two completed weeks in a row, each scoring 70% or higher on the weekly Progress score.",
      xpReward: 125,
      unlock: rhythmUnlock,
      progressLabel: `${Math.min(2, rhythmStreak.best)} of 2 weeks`,
    }),
    buildAchievement({
      id: "three-sport-week",
      slug: "three-sport-week",
      title: "Three-Sport Week",
      category: "endurance",
      description: "Swam, rode, and ran in the same Monday to Sunday week.",
      criteriaText:
        "Log a swim, a ride, and a run in the same week.",
      xpReward: 150,
      unlock: threeSport,
      progressLabel: threeSport.unlocked
        ? "Three sports in one week"
        : `${bestSportsInWeek} of 3 sports in a week`,
    }),
    buildAchievement({
      id: "early-bird",
      slug: "early-bird",
      title: "Early Bird",
      category: "execution",
      description: "Finished a 20+ minute session that started before 07:00.",
      criteriaText:
        "A run, ride, swim, walk, or strength session of 20 minutes or more that started before 07:00 local time.",
      xpReward: 100,
      unlock: earlyBird,
      progressLabel: earlyBird.unlocked ? "Early session logged" : "0 of 1 session",
    }),
    buildAchievement({
      id: "long-haul",
      slug: "long-haul",
      title: "Long Haul",
      category: "endurance",
      description: "Completed a single run, ride, or swim of 2 hours or more.",
      criteriaText:
        "One run, ride, or swim with a moving time of at least 2 hours.",
      xpReward: 200,
      unlock: longHaul,
      progressLabel: longHaul.unlocked
        ? "2-hour session logged"
        : `${Math.min(120, Math.floor(longestSessionSeconds / 60))} of 120 min`,
    }),
    buildAchievement({
      id: "perfect-week",
      slug: "perfect-week",
      title: "Perfect Week",
      category: "execution",
      description:
        "Completed a planned week with 3 or more sessions and a 100% score.",
      criteriaText:
        "A completed week with at least 3 planned sessions, every session done, and a weekly Progress score of 100%.",
      xpReward: 250,
      unlock: perfectWeek,
      progressLabel: perfectWeek.unlocked
        ? "Perfect planned week"
        : `${bestPlannedWeekScore}% best week`,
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
