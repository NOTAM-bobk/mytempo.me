import { getEventStartKey } from "@/lib/calendar";
import {
  addDays,
  diffDays,
  startOfWeekKey,
  type DateKey,
} from "@/lib/date-keys";
import type { CalendarEventSummary } from "@/lib/intervals/types";
import type { WeekAnalysis } from "./compliance";
import type {
  QuestMilestone,
  QuestPresetId,
  QuestRecord,
  TrainingQuest,
} from "./types";

/* -------------------------------------------------------------------------- */
/* Presets                                                                    */
/* -------------------------------------------------------------------------- */

export type QuestPresetOption = {
  id: QuestPresetId;
  name: string;
  weeks: number;
  tagline: string;
  description: string;
  milestoneSummary: string;
};

export const QUEST_PRESET_OPTIONS: readonly QuestPresetOption[] = [
  {
    id: "base-8",
    name: "8-Week Base",
    weeks: 8,
    tagline: "A calm on-ramp",
    description:
      "Eight weeks to settle into a rhythm: score well, keep easy days easy, and protect rest days.",
    milestoneSummary:
      "Settle in, hold 3 weeks in a row, stay active for 6 weeks, finish strong.",
  },
  {
    id: "build-12",
    name: "12-Week Build",
    weeks: 12,
    tagline: "Steady load, steady habits",
    description:
      "A full build block that rewards consistency, honors rest, and survives the biggest training week.",
    milestoneSummary:
      "Lock in, build a streak, survive peak week, anchor consistency, finish the block.",
  },
  {
    id: "race-taper",
    name: "Race Taper",
    weeks: 3,
    tagline: "Arrive ready",
    description:
      "Three weeks before a race: cut load with control, keep sessions easy, and show up recovered.",
    milestoneSummary:
      "Taper Master, Keep it easy, Race Ready. Binds to your upcoming race.",
  },
];

export function getQuestPreset(id: QuestPresetId): QuestPresetOption {
  return (
    QUEST_PRESET_OPTIONS.find((preset) => preset.id === id) ??
    QUEST_PRESET_OPTIONS[0]!
  );
}

const RACE_CATEGORIES = new Set(["RACE_A", "RACE_B", "RACE_C"]);

/** Upcoming races from today forward, soonest first (RACE_A first on a tie). */
export function getUpcomingRaces(
  events: readonly CalendarEventSummary[],
  today: DateKey,
  limit = 5,
): CalendarEventSummary[] {
  const races: { event: CalendarEventSummary; day: DateKey; priority: number }[] =
    [];
  for (const event of events) {
    if (!RACE_CATEGORIES.has(event.category)) continue;
    const day = getEventStartKey(event);
    if (!day || day < today) continue;
    const priority =
      event.category === "RACE_A" ? 0 : event.category === "RACE_B" ? 1 : 2;
    races.push({ event, day, priority });
  }
  races.sort(
    (a, b) =>
      a.day.localeCompare(b.day) ||
      a.priority - b.priority ||
      a.event.name.localeCompare(b.event.name),
  );
  return races.slice(0, limit).map((item) => item.event);
}

/**
 * Build the saved quest for a preset. Blocks start on Monday. Race Taper
 * starts 20 days before the bound race and ends on race day; when no future
 * race is given it starts on the current Monday instead.
 */
export function buildQuestRecord(
  presetId: QuestPresetId,
  today: DateKey,
  race?: CalendarEventSummary | null,
): QuestRecord {
  const preset = getQuestPreset(presetId);
  const raceDay = race ? getEventStartKey(race) : null;
  const bindRace = Boolean(race && raceDay && raceDay >= today);

  if (presetId === "race-taper") {
    if (race && raceDay && bindRace) {
      return {
        presetId,
        name: `${preset.name}: ${race.name}`,
        startDateIso: addDays(raceDay, -20),
        endDateIso: raceDay,
        raceName: race.name,
        raceEventId: race.id,
      };
    }
    const start = startOfWeekKey(today, 1);
    return {
      presetId,
      name: preset.name,
      startDateIso: start,
      endDateIso: addDays(start, 20),
      raceName: null,
      raceEventId: null,
    };
  }

  const start = startOfWeekKey(today, 1);
  const end = addDays(start, preset.weeks * 7 - 1);
  return {
    presetId,
    name: bindRace && race ? `${preset.name}: ${race.name}` : preset.name,
    startDateIso: start,
    endDateIso: end,
    ...(bindRace && race
      ? {
          raceName: race.name,
          raceEventId: race.id,
        }
      : {}),
  };
}

/* -------------------------------------------------------------------------- */
/* Evaluation                                                                 */
/* -------------------------------------------------------------------------- */

export type QuestContext = {
  today: DateKey;
  /** Chronological weekly history, oldest first, including the current week. */
  history: readonly WeekAnalysis[];
  /** Recovery score for the last 14 days, when data exists. */
  recoveryNow?: number | null;
  /** Recovery score for the 14 days ending 30 days ago, when data exists. */
  recoveryBaseline?: number | null;
};

export type QuestStatus = "active" | "completed" | "ended";

export type QuestEvaluation = {
  quest: QuestRecord;
  milestones: QuestMilestone[];
  completedCount: number;
  totalCount: number;
  /** Average milestone progress, 0..1. */
  progress: number;
  nextMilestone: QuestMilestone | null;
  status: QuestStatus;
  weeksElapsed: number;
  totalWeeks: number;
  trainingQuest: TrainingQuest;
};

function weekScore(week: WeekAnalysis): number | null {
  return week.breakdown.mode === "empty" ? null : week.breakdown.overallScore;
}

function milestoneDay(week: WeekAnalysis): DateKey {
  if (week.isComplete) return week.weekEnd;
  return week.evaluatedThrough ?? week.weekStart;
}

function makeMilestone(args: {
  id: string;
  title: string;
  description: string;
  current: number;
  target: number;
  completedAt?: DateKey | null;
}): QuestMilestone {
  const completedAt = args.completedAt ?? null;
  const current = Math.max(0, Math.min(args.target, args.current));
  return {
    id: args.id,
    title: args.title,
    description: args.description,
    targetValue: args.target,
    currentValue: current,
    completed: completedAt !== null,
    ...(completedAt !== null
      ? { completedAtIso: `${completedAt}T12:00:00` }
      : {}),
  };
}

type StreakResult = { best: number; reachedAt: DateKey | null };

function bestStreak(
  weeks: readonly WeekAnalysis[],
  predicate: (week: WeekAnalysis) => boolean,
  target: number,
): StreakResult {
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

function scheduledWeekStarts(quest: QuestRecord, totalWeeks: number): DateKey[] {
  const first = startOfWeekKey(quest.startDateIso, 1);
  const starts: DateKey[] = [];
  for (let index = 0; index < totalWeeks; index += 1) {
    const start = addDays(first, index * 7);
    if (start > quest.endDateIso) break;
    starts.push(start);
  }
  return starts;
}

function settleInMilestone(
  id: string,
  title: string,
  description: string,
  firstWeek: WeekAnalysis | undefined,
  threshold: number,
): QuestMilestone {
  const score = firstWeek ? weekScore(firstWeek) : null;
  const passed = score !== null && score >= threshold;
  return makeMilestone({
    id,
    title,
    description,
    target: 1,
    current: passed ? 1 : 0,
    completedAt: passed && firstWeek ? milestoneDay(firstWeek) : null,
  });
}

function buildBaseMilestones(
  questWeeks: readonly WeekAnalysis[],
  weekByStart: ReadonlyMap<DateKey, WeekAnalysis>,
  scheduledStarts: readonly DateKey[],
): QuestMilestone[] {
  const firstWeek = weekByStart.get(scheduledStarts[0] ?? "");

  const settle = settleInMilestone(
    "settle-in",
    "Settle in",
    "Score 75% or more in your first week.",
    firstWeek,
    75,
  );

  const streak = bestStreak(
    questWeeks,
    (week) => {
      if (!week.isComplete) return false;
      const score = weekScore(week);
      return score !== null && score >= 75;
    },
    3,
  );
  const baseBuilder = makeMilestone({
    id: "base-builder",
    title: "Base Builder",
    description: "Score 75% or more for 3 weeks in a row.",
    target: 3,
    current: streak.best,
    completedAt: streak.reachedAt,
  });

  let activeWeeks = 0;
  let activeAt: DateKey | null = null;
  for (const week of questWeeks) {
    if (week.activeDays.length >= 3) {
      activeWeeks += 1;
      if (activeWeeks === 6 && activeAt === null) activeAt = milestoneDay(week);
    }
  }
  const habit = makeMilestone({
    id: "habit",
    title: "Build the habit",
    description: "Train on 3 or more days in 6 different weeks.",
    target: 6,
    current: activeWeeks,
    completedAt: activeAt,
  });

  const lastTwoStarts = scheduledStarts.slice(-2);
  let strongWeeks = 0;
  let strongAt: DateKey | null = null;
  for (const start of lastTwoStarts) {
    const week = weekByStart.get(start);
    if (!week || !week.isComplete) continue;
    const score = weekScore(week);
    if (score !== null && score >= 75) {
      strongWeeks += 1;
      strongAt = week.weekEnd;
    }
  }
  const strongFinish = makeMilestone({
    id: "strong-finish",
    title: "Strong finish",
    description: "Score 75% or more in each of the last 2 weeks.",
    target: Math.min(2, Math.max(1, lastTwoStarts.length)),
    current: strongWeeks,
    completedAt: strongWeeks >= Math.min(2, Math.max(1, lastTwoStarts.length)) ? strongAt : null,
  });

  return [settle, baseBuilder, habit, strongFinish];
}

function buildBuildMilestones(
  history: readonly WeekAnalysis[],
  questWeeks: readonly WeekAnalysis[],
  weekByStart: ReadonlyMap<DateKey, WeekAnalysis>,
  scheduledStarts: readonly DateKey[],
): QuestMilestone[] {
  const firstWeek = weekByStart.get(scheduledStarts[0] ?? "");

  const lockIn = settleInMilestone(
    "lock-in",
    "Lock in",
    "Score 75% or more in your first week.",
    firstWeek,
    75,
  );

  const streak = bestStreak(
    questWeeks,
    (week) => {
      if (!week.isComplete) return false;
      const score = weekScore(week);
      return score !== null && score >= 75;
    },
    3,
  );
  const baseBuilder = makeMilestone({
    id: "base-builder",
    title: "Base Builder",
    description: "Score 75% or more for 3 weeks in a row.",
    target: 3,
    current: streak.best,
    completedAt: streak.reachedAt,
  });

  let peakWeek: WeekAnalysis | null = null;
  for (const week of questWeeks) {
    if (week.evaluatedDays <= 0) continue;
    if (week.plannedLoad === null || week.plannedLoad <= 0) continue;
    if (!peakWeek || week.plannedLoad >= (peakWeek.plannedLoad ?? 0)) {
      peakWeek = week;
    }
  }
  let peakDone = false;
  if (peakWeek && peakWeek.isComplete) {
    const score = weekScore(peakWeek);
    const restOk =
      peakWeek.restDays.length === 0 ||
      peakWeek.breakdown.restDayCompliance >= 100;
    peakDone = score !== null && score >= 75 && restOk;
  }
  const peak = makeMilestone({
    id: "peak-week",
    title: "Peak Week Survived",
    description:
      "Finish your highest planned-load week at 75% or more with rest days honored.",
    target: 1,
    current: peakDone ? 1 : 0,
    completedAt: peakDone && peakWeek ? peakWeek.weekEnd : null,
  });

  const consistencyStreak = bestStreak(
    questWeeks,
    (week) => {
      if (!week.isComplete) return false;
      const score = weekScore(week);
      return score !== null && score >= 80;
    },
    4,
  );
  const anchor = makeMilestone({
    id: "consistency-anchor",
    title: "Consistency Anchor",
    description: "Score 80% or more for 4 weeks in a row.",
    target: 4,
    current: consistencyStreak.best,
    completedAt: consistencyStreak.reachedAt,
  });

  let solidWeeks = 0;
  let solidAt: DateKey | null = null;
  for (const week of questWeeks) {
    const score = weekScore(week);
    if (score === null || score < 75) continue;
    solidWeeks += 1;
    if (solidWeeks === 10 && solidAt === null) solidAt = milestoneDay(week);
  }
  const finish = makeMilestone({
    id: "finish-block",
    title: "Finish the block",
    description: "Score 75% or more in 10 of the 12 weeks.",
    target: 10,
    current: solidWeeks,
    completedAt: solidAt,
  });

  void history;
  return [lockIn, baseBuilder, peak, anchor, finish];
}

function buildTaperMilestones(
  history: readonly WeekAnalysis[],
  questWeeks: readonly WeekAnalysis[],
  quest: QuestRecord,
): QuestMilestone[] {
  const raceDay = quest.endDateIso;
  const historyIndex = new Map<WeekAnalysis, number>();
  history.forEach((week, index) => historyIndex.set(week, index));

  let taperWeek: WeekAnalysis | null = null;
  for (const week of questWeeks) {
    if (!week.isComplete) continue;
    if (raceDay <= week.weekEnd) continue;
    if (diffDays(raceDay, week.weekEnd) > 14) continue;
    if (week.breakdown.mode !== "planned" || week.planned.length === 0) continue;
    if (week.breakdown.sessionCompletion < 100) continue;
    const restOk =
      week.restDays.length === 0 || week.breakdown.restDayCompliance >= 100;
    if (!restOk) continue;
    const plannedLoad = week.plannedLoad;
    if (plannedLoad === null || plannedLoad <= 0) continue;
    if (week.actualLoad > plannedLoad * 1.05) continue;
    const index = historyIndex.get(week) ?? -1;
    const previous = index > 0 ? history[index - 1] : undefined;
    if (
      previous &&
      previous.plannedLoad !== null &&
      previous.plannedLoad > 0 &&
      plannedLoad >= previous.plannedLoad
    ) {
      continue;
    }
    taperWeek = week;
    break;
  }
  const taperMaster = makeMilestone({
    id: "taper-master",
    title: "Taper Master",
    description:
      "Complete a taper week as planned: every session done, rest days honored, load within 105% of plan, and planned load below the week before.",
    target: 1,
    current: taperWeek ? 1 : 0,
    completedAt: taperWeek ? taperWeek.weekEnd : null,
  });

  let easyKept = 0;
  let easyAt: DateKey | null = null;
  for (const week of questWeeks) {
    for (const item of week.planned) {
      if (item.outcome !== "completed" || !item.easyTarget) continue;
      if (item.aboveTargetShare === null) continue;
      if (item.aboveTargetShare > 0.1) continue;
      easyKept += 1;
      if (easyKept === 2 && easyAt === null) easyAt = item.day;
    }
  }
  const keepItEasy = makeMilestone({
    id: "keep-it-easy",
    title: "Keep it easy",
    description:
      "Finish 2 easy taper sessions with 90% or more of zone time in easy zones.",
    target: 2,
    current: easyKept,
    completedAt: easyAt,
  });

  return [taperMaster, keepItEasy];
}

function evaluateRaceReady(
  questWeeks: readonly WeekAnalysis[],
  context: QuestContext,
  raceDay: DateKey,
): QuestMilestone {
  const completedWeeks = questWeeks.filter((week) => week.isComplete);
  const lastWeek = completedWeeks[completedWeeks.length - 1];
  const lastScore = lastWeek ? weekScore(lastWeek) : null;
  const recoveryOk =
    typeof context.recoveryNow === "number" &&
    typeof context.recoveryBaseline === "number"
      ? context.recoveryNow >= context.recoveryBaseline
      : true;
  const ready =
    context.today >= raceDay &&
    lastScore !== null &&
    lastScore >= 80 &&
    recoveryOk;
  return makeMilestone({
    id: "race-ready",
    title: "Race Ready",
    description:
      "Reach race day with your last completed week at 80% or higher and recovery at or above where it was 30 days ago.",
    target: 1,
    current: ready ? 1 : 0,
    completedAt: ready ? raceDay : null,
  });
}

/**
 * Evaluate a quest against the weekly history. Pure and deterministic.
 */
export function evaluateQuest(
  quest: QuestRecord,
  context: QuestContext,
): QuestEvaluation {
  const preset = getQuestPreset(quest.presetId);
  const totalWeeks = preset.weeks;
  const scheduledStarts = scheduledWeekStarts(quest, totalWeeks);
  const questWeeks = context.history
    .filter(
      (week) =>
        week.weekStart <= quest.endDateIso &&
        week.weekEnd >= quest.startDateIso,
    )
    .sort((a, b) => a.weekStart.localeCompare(b.weekStart));
  const weekByStart = new Map<DateKey, WeekAnalysis>();
  for (const week of questWeeks) weekByStart.set(week.weekStart, week);

  let milestones: QuestMilestone[];
  if (quest.presetId === "base-8") {
    milestones = buildBaseMilestones(questWeeks, weekByStart, scheduledStarts);
  } else if (quest.presetId === "build-12") {
    milestones = buildBuildMilestones(
      context.history,
      questWeeks,
      weekByStart,
      scheduledStarts,
    );
  } else {
    milestones = [
      ...buildTaperMilestones(context.history, questWeeks, quest),
      evaluateRaceReady(questWeeks, context, quest.endDateIso),
    ];
  }

  const completedCount = milestones.filter((item) => item.completed).length;
  const totalCount = milestones.length;
  const progress =
    totalCount > 0
      ? milestones.reduce(
          (sum, item) =>
            sum +
            Math.min(1, Math.max(0, item.currentValue / item.targetValue)),
          0,
        ) / totalCount
      : 0;
  const nextMilestone = milestones.find((item) => !item.completed) ?? null;

  const allDone = totalCount > 0 && completedCount === totalCount;
  const status: QuestStatus = allDone
    ? "completed"
    : context.today > quest.endDateIso
      ? "ended"
      : "active";

  const elapsedStarts = scheduledStarts.filter(
    (start) => start <= context.today,
  ).length;
  const weeksElapsed =
    context.today > quest.endDateIso
      ? totalWeeks
      : Math.min(totalWeeks, elapsedStarts);

  const trainingQuest: TrainingQuest = {
    id: `${quest.presetId}:${quest.startDateIso}`,
    name: quest.name,
    startDateIso: quest.startDateIso,
    endDateIso: quest.endDateIso,
    status: status === "active" ? "active" : "completed",
    milestones,
  };

  return {
    quest,
    milestones,
    completedCount,
    totalCount,
    progress: Math.min(1, Math.max(0, progress)),
    nextMilestone,
    status,
    weeksElapsed,
    totalWeeks,
    trainingQuest,
  };
}
