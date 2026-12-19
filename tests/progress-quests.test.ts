import { describe, expect, it } from "vitest";
import { addDays } from "@/lib/date-keys";
import {
  QUEST_PRESET_OPTIONS,
  buildQuestRecord,
  evaluateQuest,
  getQuestPreset,
  getUpcomingRaces,
} from "@/lib/progress/quests";
import type { QuestRecord } from "@/lib/progress/types";
import {
  makeEvent,
  makePlannedResult,
  makeWeekAnalysis,
} from "./helpers/progress-fixtures";

const TODAY = "2026-12-19";

function raceEvent(
  id: string,
  day: string,
  options: { category?: string; name?: string } = {},
) {
  return makeEvent({
    id,
    category: options.category ?? "RACE_A",
    type: "Run",
    name: options.name ?? "Spring Half",
    startDateLocal: `${day}T08:00:00`,
  });
}

function baseQuest(overrides: Partial<QuestRecord> = {}): QuestRecord {
  return {
    presetId: "base-8",
    name: "8-Week Base",
    startDateIso: "2026-10-19",
    endDateIso: addDays("2026-10-19", 55),
    raceName: null,
    raceEventId: null,
    ...overrides,
  };
}

describe("quest presets", () => {
  it("offers 8-Week Base, 12-Week Build, and Race Taper", () => {
    expect(QUEST_PRESET_OPTIONS.map((preset) => [preset.id, preset.name, preset.weeks])).toEqual([
      ["base-8", "8-Week Base", 8],
      ["build-12", "12-Week Build", 12],
      ["race-taper", "Race Taper", 3],
    ]);
    expect(getQuestPreset("build-12").weeks).toBe(12);
    expect(getQuestPreset("base-8").name).toBe("8-Week Base");
  });

  it("lists upcoming races soonest first with RACE_A ahead on the same day", () => {
    const events = [
      raceEvent("past", "2026-12-18"),
      raceEvent("b", "2026-12-27", { category: "RACE_B", name: "Winter 10K" }),
      raceEvent("a", "2026-12-27", { category: "RACE_A", name: "Holiday Half" }),
      raceEvent("c", "2027-01-10", { category: "RACE_C", name: "Trail Race" }),
      makeEvent({ id: "workout", startDateLocal: "2026-12-20T07:00:00" }),
      makeEvent({ id: "note", category: "NOTE", startDateLocal: "2026-12-21" }),
    ];
    const races = getUpcomingRaces(events, TODAY);
    expect(races.map((race) => race.id)).toEqual(["a", "b", "c"]);
  });

  it("builds Monday-aligned quests and binds upcoming races", () => {
    const base = buildQuestRecord("base-8", TODAY);
    expect(base).toMatchObject({
      presetId: "base-8",
      name: "8-Week Base",
      startDateIso: "2026-12-14",
      endDateIso: addDays("2026-12-14", 55),
    });

    const build = buildQuestRecord("build-12", TODAY);
    expect(build.startDateIso).toBe("2026-12-14");
    expect(build.endDateIso).toBe(addDays("2026-12-14", 83));

    const race = raceEvent("race-1", "2027-01-10");
    const taper = buildQuestRecord("race-taper", TODAY, race);
    expect(taper).toMatchObject({
      presetId: "race-taper",
      name: "Race Taper: Spring Half",
      startDateIso: "2026-12-21",
      endDateIso: "2027-01-10",
      raceName: "Spring Half",
      raceEventId: "race-1",
    });

    const taperNoRace = buildQuestRecord("race-taper", TODAY);
    expect(taperNoRace.startDateIso).toBe("2026-12-14");
    expect(taperNoRace.endDateIso).toBe(addDays("2026-12-14", 20));
    expect(taperNoRace.raceName).toBeNull();

    const baseWithRace = buildQuestRecord("base-8", TODAY, race);
    expect(baseWithRace.name).toBe("8-Week Base: Spring Half");
    expect(baseWithRace.raceName).toBe("Spring Half");

    const pastRace = raceEvent("old-race", "2026-12-01");
    expect(buildQuestRecord("base-8", TODAY, pastRace).raceName).toBeUndefined();
  });
});

describe("evaluateQuest", () => {
  it("completes the 8-week base milestones when all four are met", () => {
    const quest = baseQuest();
    const history = Array.from({ length: 8 }, (_, index) => {
      const weekStart = addDays(quest.startDateIso, index * 7);
      return makeWeekAnalysis(
        weekStart,
        {
          activeDays: [weekStart, addDays(weekStart, 1), addDays(weekStart, 2)],
        },
        {
          mode: "planned",
          hasPlannedSessions: true,
          overallScore: 80,
          plannedSessions: 2,
          completedSessions: 2,
        },
      );
    });
    const result = evaluateQuest(quest, { today: "2026-12-21", history });
    expect(result.milestones.map((item) => item.id)).toEqual([
      "settle-in",
      "base-builder",
      "habit",
      "strong-finish",
    ]);
    expect(result.completedCount).toBe(4);
    expect(result.totalCount).toBe(4);
    expect(result.progress).toBe(1);
    expect(result.nextMilestone).toBeNull();
    expect(result.status).toBe("completed");
    expect(result.weeksElapsed).toBe(8);
    expect(result.totalWeeks).toBe(8);
    expect(result.trainingQuest.status).toBe("completed");
    expect(
      result.milestones.find((item) => item.id === "base-builder")?.completedAtIso,
    ).toBe("2026-11-08T12:00:00");
  });

  it("marks an unfinished 8-week quest as ended after its end date", () => {
    const quest = baseQuest();
    const history = Array.from({ length: 8 }, (_, index) => {
      const weekStart = addDays(quest.startDateIso, index * 7);
      return makeWeekAnalysis(
        weekStart,
        { activeDays: [] },
        { mode: "planned", hasPlannedSessions: true, overallScore: 60 },
      );
    });
    const result = evaluateQuest(quest, { today: "2026-12-21", history });
    expect(result.completedCount).toBe(0);
    expect(result.progress).toBe(0);
    expect(result.status).toBe("ended");
    expect(result.nextMilestone?.id).toBe("settle-in");
    expect(result.weeksElapsed).toBe(8);
  });

  it("tracks an active 8-week quest in its first week", () => {
    const quest = buildQuestRecord("base-8", TODAY);
    const week = makeWeekAnalysis(
      "2026-12-14",
      {
        isComplete: false,
        today: TODAY,
        evaluatedThrough: TODAY,
        activeDays: ["2026-12-14", "2026-12-15", "2026-12-16"],
      },
      {
        mode: "planned",
        hasPlannedSessions: true,
        overallScore: 78,
        evaluatedDays: 6,
      },
    );
    const result = evaluateQuest(quest, { today: TODAY, history: [week] });
    expect(result.status).toBe("active");
    expect(result.weeksElapsed).toBe(1);
    expect(result.trainingQuest.status).toBe("active");
    expect(result.milestones.find((item) => item.id === "settle-in")).toMatchObject({
      completed: true,
      currentValue: 1,
      completedAtIso: `${TODAY}T12:00:00`,
    });
    expect(result.milestones.find((item) => item.id === "base-builder")?.currentValue).toBe(0);
    expect(result.milestones.find((item) => item.id === "habit")?.currentValue).toBe(1);
    expect(result.nextMilestone?.id).toBe("base-builder");
    expect(result.progress).toBeCloseTo((1 + 0 + 1 / 6 + 0) / 4);
  });

  it("completes the 12-week build milestones including peak week", () => {
    const start = "2026-09-21";
    const quest: QuestRecord = {
      presetId: "build-12",
      name: "12-Week Build",
      startDateIso: start,
      endDateIso: addDays(start, 83),
      raceName: null,
      raceEventId: null,
    };
    const history = Array.from({ length: 12 }, (_, index) => {
      const weekStart = addDays(start, index * 7);
      const isPeak = weekStart === "2026-11-30";
      return makeWeekAnalysis(
        weekStart,
        {
          activeDays: [weekStart, addDays(weekStart, 1), addDays(weekStart, 2)],
          plannedLoad: isPeak ? 500 : 300,
          actualLoad: isPeak ? 490 : 300,
          planned: [makePlannedResult(weekStart)],
        },
        {
          mode: "planned",
          hasPlannedSessions: true,
          overallScore: 80,
          sessionCompletion: 100,
          durationAdherence: 100,
          zoneDiscipline: 100,
          restDayCompliance: 100,
          plannedSessions: 3,
          completedSessions: 3,
        },
      );
    });
    const result = evaluateQuest(quest, { today: "2026-12-14", history });
    expect(result.milestones.map((item) => item.id)).toEqual([
      "lock-in",
      "base-builder",
      "peak-week",
      "consistency-anchor",
      "finish-block",
    ]);
    expect(result.completedCount).toBe(5);
    expect(result.status).toBe("completed");
    expect(result.weeksElapsed).toBe(12);
    expect(
      result.milestones.find((item) => item.id === "peak-week")?.completedAtIso,
    ).toBe("2026-12-06T12:00:00");
    expect(
      result.milestones.find((item) => item.id === "consistency-anchor")
        ?.completedAtIso,
    ).toBe("2026-10-18T12:00:00");
    expect(
      result.milestones.find((item) => item.id === "finish-block")?.completedAtIso,
    ).toBe("2026-11-29T12:00:00");
  });

  it("completes a race taper and requires recovery and a strong final week", () => {
    const race = raceEvent("race-1", "2027-01-10");
    const quest = buildQuestRecord("race-taper", TODAY, race);

    const fullWeek = (
      weekStart: string,
      plannedLoad: number,
      actualLoad: number,
      planned = [makePlannedResult(weekStart)],
    ) =>
      makeWeekAnalysis(
        weekStart,
        {
          plannedLoad,
          actualLoad,
          planned,
          restDays: [
            { day: addDays(weekStart, 2), honored: true, hardActivityIds: [] },
          ],
        },
        {
          mode: "planned",
          hasPlannedSessions: true,
          overallScore: 85,
          sessionCompletion: 100,
          restDayCompliance: 100,
        },
      );

    const easyItem = (day: string) =>
      makePlannedResult(day, {
        easyTarget: true,
        outcome: "completed",
        aboveTargetShare: 0.05,
      });

    const history = [
      fullWeek("2026-12-14", 400, 400),
      fullWeek("2026-12-21", 350, 400),
      fullWeek("2026-12-28", 200, 200, [
        easyItem("2026-12-29"),
        easyItem("2026-12-31"),
      ]),
      fullWeek("2027-01-04", 150, 140),
    ];

    const done = evaluateQuest(quest, {
      today: "2027-01-11",
      history,
      recoveryNow: 82,
      recoveryBaseline: 75,
    });
    expect(done.milestones.map((item) => item.id)).toEqual([
      "taper-master",
      "keep-it-easy",
      "race-ready",
    ]);
    expect(done.completedCount).toBe(3);
    expect(done.status).toBe("completed");
    expect(
      done.milestones.find((item) => item.id === "taper-master")?.completedAtIso,
    ).toBe("2027-01-03T12:00:00");
    expect(
      done.milestones.find((item) => item.id === "keep-it-easy")?.completedAtIso,
    ).toBe("2026-12-31T12:00:00");
    expect(
      done.milestones.find((item) => item.id === "race-ready")?.completedAtIso,
    ).toBe("2027-01-10T12:00:00");

    const lowRecovery = evaluateQuest(quest, {
      today: "2027-01-11",
      history,
      recoveryNow: 60,
      recoveryBaseline: 75,
    });
    expect(lowRecovery.status).toBe("ended");
    expect(
      lowRecovery.milestones.find((item) => item.id === "race-ready")
        ?.completed,
    ).toBe(false);
    expect(lowRecovery.nextMilestone?.id).toBe("race-ready");

    const beforeRace = evaluateQuest(quest, {
      today: "2027-01-05",
      history,
      recoveryNow: 82,
      recoveryBaseline: 75,
    });
    expect(beforeRace.status).toBe("active");
    expect(
      beforeRace.milestones.find((item) => item.id === "race-ready")?.completed,
    ).toBe(false);
    expect(beforeRace.weeksElapsed).toBe(3);
  });
});
