import { describe, expect, it } from "vitest";
import { addDays } from "@/lib/date-keys";
import { evaluateAchievements } from "@/lib/progress/achievements";
import type { Achievement } from "@/lib/progress/types";
import {
  makeActivity,
  makeEvent,
  makePlannedResult,
  makeWeekAnalysis,
} from "./helpers/progress-fixtures";

const TODAY = "2026-12-19";

function evaluate(
  history: Parameters<typeof evaluateAchievements>[0]["history"],
  options: {
    activities?: Parameters<typeof evaluateAchievements>[0]["activities"];
    events?: Parameters<typeof evaluateAchievements>[0]["events"];
    negativeSplitActivityIds?: Set<string>;
  } = {},
): Achievement[] {
  return evaluateAchievements({
    history,
    activities: options.activities ?? [],
    events: options.events ?? [],
    today: TODAY,
    negativeSplitActivityIds: options.negativeSplitActivityIds ?? new Set(),
  });
}

function badge(list: readonly Achievement[], id: string): Achievement {
  return list.find((item) => item.id === id)!;
}

describe("evaluateAchievements", () => {
  it("returns six locked badges with stable ids and XP rewards", () => {
    const result = evaluate([]);
    expect(result.map((item) => item.id)).toEqual([
      "actually-rested",
      "zero-ego-day",
      "negative-split",
      "recovery-streak",
      "taper-master",
      "consistency-anchor",
    ]);
    expect(result.map((item) => item.xpReward)).toEqual([
      75, 100, 100, 150, 150, 200,
    ]);
    expect(result.every((item) => item.unlockedAtIso === undefined)).toBe(true);
    expect(result.every((item) => item.progress === 0)).toBe(true);
  });

  it("unlocks Actually Rested for an honored rest day in a planned week", () => {
    const week = makeWeekAnalysis(
      "2026-12-07",
      {
        restDays: [{ day: "2026-12-08", honored: true, hardActivityIds: [] }],
        activeDays: ["2026-12-07"],
      },
      { mode: "planned", hasPlannedSessions: true, overallScore: 80 },
    );
    const rested = badge(evaluate([week]), "actually-rested");
    expect(rested.unlockedAtIso).toBe("2026-12-08T12:00:00");
    expect(rested.progress).toBe(1);

    const broken = makeWeekAnalysis(
      "2026-12-07",
      {
        restDays: [
          { day: "2026-12-08", honored: false, hardActivityIds: ["a1"] },
        ],
      },
      { mode: "planned", hasPlannedSessions: true, overallScore: 60 },
    );
    expect(badge(evaluate([broken]), "actually-rested").unlockedAtIso).toBeUndefined();

    const noPlan = makeWeekAnalysis(
      "2026-12-07",
      {
        restDays: [{ day: "2026-12-08", honored: true, hardActivityIds: [] }],
      },
      { mode: "fallback", hasPlannedSessions: false, overallScore: 90 },
    );
    expect(badge(evaluate([noPlan]), "actually-rested").unlockedAtIso).toBeUndefined();
  });

  it("unlocks Zero Ego Day for a completed easy session inside zones 1-2", () => {
    const easy = makePlannedResult("2026-12-08", {
      easyTarget: true,
      outcome: "completed",
      aboveTargetShare: 0.04,
    });
    const week = makeWeekAnalysis(
      "2026-12-07",
      { planned: [easy] },
      { mode: "planned", hasPlannedSessions: true, overallScore: 90 },
    );
    expect(badge(evaluate([week]), "zero-ego-day").unlockedAtIso).toBe(
      "2026-12-08T12:00:00",
    );

    const tooHard = makePlannedResult("2026-12-08", {
      easyTarget: true,
      outcome: "completed",
      aboveTargetShare: 0.2,
    });
    const hardWeek = makeWeekAnalysis(
      "2026-12-07",
      { planned: [tooHard] },
      { mode: "planned", hasPlannedSessions: true, overallScore: 70 },
    );
    expect(
      badge(evaluate([hardWeek]), "zero-ego-day").unlockedAtIso,
    ).toBeUndefined();

    const regularDay = makePlannedResult("2026-12-08", {
      easyTarget: false,
      outcome: "completed",
      aboveTargetShare: 0,
    });
    const regularWeek = makeWeekAnalysis(
      "2026-12-07",
      { planned: [regularDay] },
      { mode: "planned", hasPlannedSessions: true, overallScore: 90 },
    );
    expect(
      badge(evaluate([regularWeek]), "zero-ego-day").unlockedAtIso,
    ).toBeUndefined();
  });

  it("unlocks Negative Split from stream detections", () => {
    const activity = makeActivity({
      id: "a1",
      type: "Run",
      startDateLocal: "2026-12-10T07:05:00",
    });
    const unlocked = badge(
      evaluate([], {
        activities: [activity],
        negativeSplitActivityIds: new Set(["a1"]),
      }),
      "negative-split",
    );
    expect(unlocked.unlockedAtIso).toBe("2026-12-10T12:00:00");
    expect(
      badge(evaluate([], { activities: [activity] }), "negative-split")
        .unlockedAtIso,
    ).toBeUndefined();
  });

  it("tracks Recovery Streak across four consecutive completed weeks", () => {
    const starts = ["2026-11-16", "2026-11-23", "2026-11-30", "2026-12-07"];
    const recoveryWeek = (weekStart: string) =>
      makeWeekAnalysis(
        weekStart,
        {
          restDays: [
            { day: addDays(weekStart, 2), honored: true, hardActivityIds: [] },
          ],
        },
        { mode: "planned", hasPlannedSessions: true, overallScore: 75 },
      );
    const fourInRow = evaluate(starts.map(recoveryWeek));
    const streak = badge(fourInRow, "recovery-streak");
    expect(streak.unlockedAtIso).toBe("2026-12-13T12:00:00");
    expect(streak.progressLabel).toBe("4 of 4 weeks");

    const broken = evaluate([
      recoveryWeek("2026-11-16"),
      makeWeekAnalysis(
        "2026-11-23",
        {},
        { mode: "planned", hasPlannedSessions: true, overallScore: 75 },
      ),
      recoveryWeek("2026-11-30"),
      recoveryWeek("2026-12-07"),
    ]);
    const brokenStreak = badge(broken, "recovery-streak");
    expect(brokenStreak.unlockedAtIso).toBeUndefined();
    expect(brokenStreak.progress).toBe(0.5);
    expect(brokenStreak.progressLabel).toBe("2 of 4 weeks");

    const easyAction = makeWeekAnalysis(
      "2026-11-23",
      {
        planned: [
          makePlannedResult("2026-11-24", {
            easyTarget: true,
            outcome: "completed",
          }),
        ],
      },
      { mode: "planned", hasPlannedSessions: true, overallScore: 75 },
    );
    expect(
      badge(evaluate([recoveryWeek("2026-11-16"), easyAction]), "recovery-streak")
        .progress,
    ).toBe(0.5);
  });

  it("tracks Consistency Anchor across four consecutive 80%+ weeks", () => {
    const highWeek = (weekStart: string, score: number, isComplete = true) =>
      makeWeekAnalysis(
        weekStart,
        { isComplete },
        { mode: "planned", hasPlannedSessions: true, overallScore: score },
      );
    const four = evaluate([
      highWeek("2026-11-16", 85),
      highWeek("2026-11-23", 80),
      highWeek("2026-11-30", 95),
      highWeek("2026-12-07", 82),
    ]);
    const anchor = badge(four, "consistency-anchor");
    expect(anchor.unlockedAtIso).toBe("2026-12-13T12:00:00");
    expect(anchor.progress).toBe(1);

    const broken = badge(
      evaluate([
        highWeek("2026-11-16", 85),
        highWeek("2026-11-23", 70),
        highWeek("2026-11-30", 85),
        highWeek("2026-12-07", 85),
      ]),
      "consistency-anchor",
    );
    expect(broken.unlockedAtIso).toBeUndefined();
    expect(broken.progressLabel).toBe("2 of 4 weeks");

    const incomplete = badge(
      evaluate([
        highWeek("2026-11-16", 95),
        highWeek("2026-11-23", 95),
        highWeek("2026-11-30", 95, false),
        highWeek("2026-12-07", 95),
      ]),
      "consistency-anchor",
    );
    expect(incomplete.unlockedAtIso).toBeUndefined();
  });

  it("unlocks Taper Master only for a controlled taper week before a race", () => {
    const race = makeEvent({
      id: "race-1",
      category: "RACE_A",
      name: "Spring Half",
      startDateLocal: "2026-12-20T08:00:00",
    });
    const previous = makeWeekAnalysis(
      "2026-11-30",
      { plannedLoad: 250, actualLoad: 250 },
      { mode: "planned", hasPlannedSessions: true, overallScore: 80 },
    );
    const taper = (overrides: {
      plannedLoad?: number;
      actualLoad?: number;
      sessionCompletion?: number;
    } = {}) =>
      makeWeekAnalysis(
        "2026-12-07",
        {
          plannedLoad: overrides.plannedLoad ?? 200,
          actualLoad: overrides.actualLoad ?? 205,
          planned: [makePlannedResult("2026-12-08")],
          restDays: [
            { day: "2026-12-10", honored: true, hardActivityIds: [] },
          ],
        },
        {
          mode: "planned",
          hasPlannedSessions: true,
          overallScore: 90,
          sessionCompletion: overrides.sessionCompletion ?? 100,
          restDayCompliance: 100,
        },
      );

    const good = badge(evaluate([previous, taper()], { events: [race] }), "taper-master");
    expect(good.unlockedAtIso).toBe("2026-12-13T12:00:00");

    const tooMuchLoad = badge(
      evaluate([previous, taper({ actualLoad: 220 })], { events: [race] }),
      "taper-master",
    );
    expect(tooMuchLoad.unlockedAtIso).toBeUndefined();

    const notLower = badge(
      evaluate([previous, taper({ plannedLoad: 250, actualLoad: 250 })], {
        events: [race],
      }),
      "taper-master",
    );
    expect(notLower.unlockedAtIso).toBeUndefined();

    const missedSession = badge(
      evaluate([previous, taper({ sessionCompletion: 80 })], { events: [race] }),
      "taper-master",
    );
    expect(missedSession.unlockedAtIso).toBeUndefined();

    const farRace = makeEvent({
      id: "race-2",
      category: "RACE_A",
      name: "Spring Marathon",
      startDateLocal: "2027-01-10T08:00:00",
    });
    expect(
      badge(evaluate([previous, taper()], { events: [farRace] }), "taper-master")
        .unlockedAtIso,
    ).toBeUndefined();
  });
});
