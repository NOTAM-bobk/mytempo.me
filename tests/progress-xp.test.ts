import { describe, expect, it } from "vitest";
import { evaluateAchievements } from "@/lib/progress/achievements";
import { analyzeWeek } from "@/lib/progress/compliance";
import type { SilentPr } from "@/lib/progress/types";
import {
  DAILY_XP_LIMIT,
  MONTHLY_XP_LIMIT,
  RANK_TIERS,
  WEEKLY_XP_LIMIT,
  XP_RULES,
  baseXpForCompletedWorkout,
  baseXpForEasyDay,
  baseXpForWeeklyBonus,
  computeXpSummary,
  countConsistentWeeks,
  getRankProgress,
  getRankTierStates,
} from "@/lib/progress/xp";
import {
  makeActivity,
  makeEvent,
  makeGarminDay,
  makePlannedResult,
  makeWeekAnalysis,
  makeZones,
} from "./helpers/progress-fixtures";

const WEEK_START = "2026-12-07";
const TODAY = "2026-12-14";

describe("ranks", () => {
  it("defines the seven tiers with XP multipliers", () => {
    expect(
      RANK_TIERS.map((tier) => [
        tier.name,
        tier.minXp,
        tier.minConsistentWeeks,
        tier.xpMultiplier,
      ]),
    ).toEqual([
      ["Starter", 0, 0, 1],
      ["Consistent", 500, 1, 1.1],
      ["Disciplined", 1500, 2, 1.2],
      ["Durable", 3500, 4, 1.3],
      ["Peak Builder", 7000, 6, 1.4],
      ["Race Ready", 12000, 8, 1.5],
      ["Endurance Strategist", 20000, 10, 1.6],
    ]);
  });

  it("requires both XP and consistent weeks to rank up", () => {
    const atStart = getRankProgress(0, 0);
    expect(atStart.current.name).toBe("Starter");
    expect(atStart.next?.name).toBe("Consistent");
    expect(atStart.xpToNext).toBe(500);
    expect(atStart.weeksNeededForNext).toBe(1);
    expect(atStart.progressRatio).toBe(0);

    const xpOnly = getRankProgress(500, 0);
    expect(xpOnly.current.name).toBe("Starter");
    expect(xpOnly.xpToNext).toBe(0);
    expect(xpOnly.weeksNeededForNext).toBe(1);
    expect(xpOnly.progressRatio).toBe(1);

    const ranked = getRankProgress(500, 1);
    expect(ranked.current.name).toBe("Consistent");
    expect(ranked.next?.name).toBe("Disciplined");
    expect(ranked.xpIntoRank).toBe(0);
    expect(ranked.xpForNext).toBe(1000);
    expect(ranked.xpToNext).toBe(1000);
    expect(ranked.weeksNeededForNext).toBe(1);

    expect(getRankProgress(1500, 2).current.name).toBe("Disciplined");
    expect(getRankProgress(3500, 4).current.name).toBe("Durable");
    expect(getRankProgress(7000, 6).current.name).toBe("Peak Builder");
    expect(getRankProgress(12000, 8).current.name).toBe("Race Ready");
    expect(getRankProgress(20000, 10).current.name).toBe("Endurance Strategist");

    const top = getRankProgress(25000, 12);
    expect(top.current.name).toBe("Endurance Strategist");
    expect(top.next).toBeNull();
    expect(top.progressRatio).toBe(1);
    expect(top.xpToNext).toBe(0);
  });

  it("lists every tier with reached, current, next, and locked states", () => {
    const states = getRankTierStates(1600, 2);
    expect(states).toHaveLength(RANK_TIERS.length);
    expect(states.map((state) => state.tier.name)).toEqual(
      RANK_TIERS.map((tier) => tier.name),
    );
    expect(states.map((state) => state.reached)).toEqual([
      true,
      true,
      true,
      false,
      false,
      false,
      false,
    ]);
    expect(states.map((state) => state.isCurrent)).toEqual([
      false,
      false,
      true,
      false,
      false,
      false,
      false,
    ]);
    expect(states.map((state) => state.isNext)).toEqual([
      false,
      false,
      false,
      true,
      false,
      false,
      false,
    ]);

    const next = states[3]!;
    expect(next.tier.name).toBe("Durable");
    expect(next.xpMissing).toBe(1900);
    expect(next.weeksMissing).toBe(2);
    expect(next.progressRatio).toBeCloseTo(100 / 2000, 5);
    expect(states[2]!.progressRatio).toBe(1);
    expect(states[6]!.weeksMissing).toBe(8);
    expect(states[6]!.xpMissing).toBe(18400);
  });

  it("counts only completed, scored weeks at 80% or more", () => {
    const weeks = [
      makeWeekAnalysis("2026-11-16", { isComplete: true }, { mode: "planned", overallScore: 80 }),
      makeWeekAnalysis("2026-11-23", { isComplete: true }, { mode: "fallback", overallScore: 95 }),
      makeWeekAnalysis("2026-11-30", { isComplete: false }, { mode: "planned", overallScore: 90 }),
      makeWeekAnalysis("2026-12-07", { isComplete: true }, { mode: "planned", overallScore: 79 }),
      makeWeekAnalysis("2026-12-14", { isComplete: true }, { mode: "empty", overallScore: 0 }),
    ];
    expect(countConsistentWeeks(weeks)).toBe(2);
  });
});

describe("XP scaling helpers", () => {
  it("scales completed workout XP with duration, from 30 to 90", () => {
    expect(baseXpForCompletedWorkout(0)).toBe(30);
    expect(baseXpForCompletedWorkout(null)).toBe(30);
    expect(baseXpForCompletedWorkout(30 * 60)).toBe(45);
    expect(baseXpForCompletedWorkout(60 * 60)).toBe(60);
    expect(baseXpForCompletedWorkout(90 * 60)).toBe(75);
    expect(baseXpForCompletedWorkout(10 * 60 * 60)).toBe(90);
  });

  it("scales easy-day XP with duration, from 20 to 40", () => {
    expect(baseXpForEasyDay(0)).toBe(20);
    expect(baseXpForEasyDay(30 * 60)).toBe(26);
    expect(baseXpForEasyDay(60 * 60)).toBe(32);
    expect(baseXpForEasyDay(5 * 60 * 60)).toBe(40);
  });

  it("scales the weekly bonus from 150 at 80% to 250 at 100%", () => {
    expect(baseXpForWeeklyBonus(80)).toBe(150);
    expect(baseXpForWeeklyBonus(90)).toBe(200);
    expect(baseXpForWeeklyBonus(100)).toBe(250);
    expect(baseXpForWeeklyBonus(120)).toBe(250);
    expect(baseXpForWeeklyBonus(10)).toBe(150);
  });

  it("keeps XP rules and limits exported for the UI", () => {
    expect(XP_RULES.plannedWorkoutCompletedBase).toBe(30);
    expect(DAILY_XP_LIMIT).toBeLessThan(WEEKLY_XP_LIMIT);
    expect(WEEKLY_XP_LIMIT).toBeLessThan(MONTHLY_XP_LIMIT);
  });
});

function mainWeek() {
  const events = [
    makeEvent({
      id: "e1",
      name: "Easy run",
      startDateLocal: "2026-12-07T07:00:00",
      plannedTimeSeconds: 3600,
      plannedLoad: 40,
    }),
    makeEvent({
      id: "e2",
      name: "Easy run",
      startDateLocal: "2026-12-07T17:00:00",
      plannedTimeSeconds: 3600,
      plannedLoad: 40,
    }),
  ];
  const activities = [
    makeActivity({
      id: "a1",
      startDateLocal: "2026-12-07T07:05:00",
      startDate: "2026-12-07T12:05:00Z",
      movingTimeSeconds: 3600,
      trainingLoad: 40,
      pairedEventId: "e1",
      compliance: 100,
    }),
    makeActivity({
      id: "a2",
      startDateLocal: "2026-12-07T17:05:00",
      startDate: "2026-12-07T22:05:00Z",
      movingTimeSeconds: 3600,
      trainingLoad: 40,
      pairedEventId: "e2",
      compliance: 100,
    }),
  ];
  const zoneSummaries = [
    makeZones("a1", [{ zone: 2, seconds: 3600 }]),
    makeZones("a2", [{ zone: 2, seconds: 3600 }]),
  ];
  return { events, activities, zoneSummaries };
}

describe("computeXpSummary", () => {
  it("builds an auditable ledger with activity scaling and limits", () => {
    const { events, activities, zoneSummaries } = mainWeek();
    const week = analyzeWeek({
      weekStart: WEEK_START,
      today: TODAY,
      activities,
      events,
      wellness: [],
      zoneSummaries,
      garminDays: [],
    });
    expect(week.breakdown.overallScore).toBe(100);

    const achievements = evaluateAchievements({
      history: [week],
      activities,
      events,
      today: TODAY,
      negativeSplitActivityIds: new Set(),
    });
    const unlocked = achievements.filter((item) => item.unlockedAtIso);
    expect(unlocked.map((item) => item.id).sort()).toEqual([
      "actually-rested",
      "zero-ego-day",
    ]);

    const prs: SilentPr[] = [
      {
        id: "power_hr_20m:a1",
        type: "power_hr_20m",
        title: "Best 20-minute power",
        metricLabel: "240 W @ 140 bpm",
        achievedDateIso: "2026-12-07",
        activityId: "a1",
      },
    ];

    const summary = computeXpSummary({
      history: [week],
      achievements,
      prs,
      activities,
    });

    // Dec 7: 60 (workout) + 32 (easy) + 100 (badge) hits the 300 daily limit,
    // so the 150 XP PR pays only 108 and the second workout and easy award pay 0.
    // Dec 13: the rest day is earned at Consistent rank (1.1x, so 44 XP), and
    // the weekly bonus (250 base -> 275 at 1.1x) is cut by the daily limit to
    // the 256 XP left that day.
    expect(summary.totalXp).toBe(875);
    expect(summary.consistentWeeks).toBe(1);
    expect(summary.xpByType).toEqual({
      planned_workout_completed: 60,
      easy_day_discipline: 32,
      rest_day_honored: 244,
      smart_recovery_swap: 0,
      weekly_compliance_bonus: 256,
      achievement_unlocked: 175,
      silent_pr_unlocked: 108,
    });

    expect(
      summary.events.filter((event) => event.type === "planned_workout_completed"),
    ).toHaveLength(2);
    expect(
      summary.events.filter((event) => event.type === "rest_day_honored"),
    ).toHaveLength(6);
    expect(
      summary.events.filter((event) => event.type === "easy_day_discipline"),
    ).toHaveLength(2);

    const firstWorkout = summary.events.find(
      (event) => event.id === "completed:e1",
    );
    expect(firstWorkout).toMatchObject({
      xp: 60,
      baseXp: 60,
      rawXp: 60,
      rankMultiplier: 1,
      rankId: "starter",
    });

    const cappedWorkout = summary.events.find(
      (event) => event.id === "completed:e2",
    );
    expect(cappedWorkout?.xp).toBe(0);
    expect(cappedWorkout?.limitedBy).toBe("daily");

    const prEvent = summary.events.find(
      (event) => event.type === "silent_pr_unlocked",
    );
    expect(prEvent).toMatchObject({
      baseXp: 150,
      rawXp: 150,
      xp: 108,
      limitedBy: "daily",
    });

    const dec13Rest = summary.events.find(
      (event) => event.id === "rest:2026-12-13",
    );
    expect(dec13Rest).toMatchObject({
      baseXp: 40,
      rawXp: 44,
      rankMultiplier: 1.1,
      rankId: "consistent",
      xp: 44,
    });

    const weekly = summary.events.find(
      (event) => event.type === "weekly_compliance_bonus",
    );
    expect(weekly).toMatchObject({
      baseXp: 250,
      rawXp: 275,
      rankMultiplier: 1.1,
      rankId: "consistent",
      xp: 256,
      limitedBy: "daily",
    });

    for (let index = 1; index < summary.events.length; index += 1) {
      const previous = summary.events[index - 1]!;
      const current = summary.events[index]!;
      expect(
        previous.timestampIso.localeCompare(current.timestampIso),
      ).toBeGreaterThanOrEqual(0);
    }

    const again = computeXpSummary({
      history: [week],
      achievements,
      prs,
      activities,
    });
    expect(again.totalXp).toBe(summary.totalXp);
    expect(again.events.map((event) => event.id)).toEqual(
      summary.events.map((event) => event.id),
    );
  });

  it("changes workout XP when the activity effort changes", () => {
    const planned = [
      makePlannedResult("2026-12-07", {
        event: makeEvent({
          id: "short",
          startDateLocal: "2026-12-07T07:00:00",
          plannedTimeSeconds: 7200,
        }),
        activityId: "a-short",
        activityStartIso: "2026-12-07T07:05:00",
      }),
      makePlannedResult("2026-12-08", {
        event: makeEvent({
          id: "long",
          startDateLocal: "2026-12-08T07:00:00",
          plannedTimeSeconds: 1800,
        }),
        activityId: "a-long",
        activityStartIso: "2026-12-08T07:05:00",
      }),
    ];
    const week = makeWeekAnalysis(
      WEEK_START,
      { planned },
      { mode: "planned", overallScore: 50, hasPlannedSessions: true },
    );
    const activities = [
      makeActivity({ id: "a-short", movingTimeSeconds: 30 * 60 }),
      makeActivity({ id: "a-long", movingTimeSeconds: 120 * 60 }),
    ];

    const summary = computeXpSummary({
      history: [week],
      achievements: [],
      prs: [],
      activities,
    });
    const short = summary.events.find((event) => event.id === "completed:short");
    const long = summary.events.find((event) => event.id === "completed:long");
    expect(short).toMatchObject({ baseXp: 45, xp: 45 });
    expect(long).toMatchObject({ baseXp: 90, xp: 90 });
    expect(summary.totalXp).toBe(135);

    // Without activity records, the planned duration is used instead.
    const fallback = computeXpSummary({
      history: [week],
      achievements: [],
      prs: [],
    });
    expect(
      fallback.events.find((event) => event.id === "completed:short")?.xp,
    ).toBe(90);
    expect(
      fallback.events.find((event) => event.id === "completed:long")?.xp,
    ).toBe(45);
  });

  it("applies the rank multiplier once a higher rank is reached", () => {
    const days = [
      "2026-12-07",
      "2026-12-08",
      "2026-12-09",
      "2026-12-10",
      "2026-12-11",
      "2026-12-12",
      "2026-12-13",
    ];
    const week1Planned = days.flatMap((day) =>
      ["a", "b"].map((suffix) =>
        makePlannedResult(day, {
          event: makeEvent({
            id: `w1-${day}-${suffix}`,
            name: "Long ride",
            startDateLocal: `${day}T07:00:00`,
            plannedTimeSeconds: 7200,
          }),
        }),
      ),
    );
    const week1 = makeWeekAnalysis(
      "2026-12-07",
      { planned: week1Planned, isComplete: true },
      { mode: "planned", overallScore: 100, hasPlannedSessions: true },
    );
    const week2 = makeWeekAnalysis(
      "2026-12-14",
      {
        planned: [
          makePlannedResult("2026-12-14", {
            event: makeEvent({
              id: "w2-session",
              name: "Steady run",
              startDateLocal: "2026-12-14T07:00:00",
              plannedTimeSeconds: 3600,
            }),
          }),
        ],
      },
      { mode: "planned", overallScore: 50, hasPlannedSessions: true },
    );

    const summary = computeXpSummary({
      history: [week1, week2],
      achievements: [],
      prs: [],
    });

    // Week 1 raw = 14 x 90 + 250 bonus = 1510, capped by the 1200 weekly limit.
    // Reaching 500 XP with one consistent week unlocks Consistent (1.1x).
    expect(summary.totalXp).toBe(1266);

    const early = summary.events.find((event) => event.id === "completed:w1-2026-12-07-a");
    expect(early).toMatchObject({ xp: 90, rankMultiplier: 1, rankId: "starter" });

    const weeklyBonus = summary.events.find(
      (event) => event.id === "weekly:2026-12-07",
    );
    expect(weeklyBonus).toMatchObject({
      baseXp: 250,
      rawXp: 275,
      rankMultiplier: 1.1,
      rankId: "consistent",
      xp: 0,
      limitedBy: "weekly",
    });
    expect(
      summary.events.filter(
        (event) =>
          event.type === "planned_workout_completed" &&
          event.limitedBy === "weekly",
      ).length,
    ).toBeGreaterThan(0);

    const week2Event = summary.events.find(
      (event) => event.id === "completed:w2-session",
    );
    expect(week2Event).toMatchObject({
      baseXp: 60,
      rawXp: 66,
      rankMultiplier: 1.1,
      rankId: "consistent",
      xp: 66,
    });
  });

  it("pays at most two completed-workout awards per day", () => {
    const events = [6, 8, 10].map((hour, index) =>
      makeEvent({
        id: `e${index + 1}`,
        name: "Workout",
        startDateLocal: `2026-12-07T0${hour}:00:00`,
        plannedTimeSeconds: 3600,
        plannedLoad: 40,
      }),
    );
    const activities = [6, 8, 10].map((hour, index) =>
      makeActivity({
        id: `a${index + 1}`,
        startDateLocal: `2026-12-07T0${hour}:05:00`,
        startDate: `2026-12-07T1${hour}:05:00Z`,
        movingTimeSeconds: 3600,
        trainingLoad: 40,
        pairedEventId: `e${index + 1}`,
        compliance: 100,
      }),
    );
    const week = analyzeWeek({
      weekStart: WEEK_START,
      today: TODAY,
      activities,
      events,
      wellness: [],
      zoneSummaries: [],
      garminDays: [],
    });
    const summary = computeXpSummary({
      history: [week],
      achievements: [],
      prs: [],
    });
    const completed = summary.events.filter(
      (event) => event.type === "planned_workout_completed",
    );
    expect(completed).toHaveLength(2);
    expect(completed.map((event) => event.id).sort()).toEqual([
      "completed:e1",
      "completed:e2",
    ]);
    expect(completed.some((event) => event.id === "completed:e3")).toBe(false);
    expect(summary.xpByType.planned_workout_completed).toBe(120);
  });

  it("gives easy-day XP only when 10% or less of zone time is above target", () => {
    const events = [
      makeEvent({
        id: "e1",
        name: "Easy run",
        startDateLocal: "2026-12-07T07:00:00",
        plannedLoad: 40,
      }),
      makeEvent({
        id: "e2",
        name: "Easy run",
        startDateLocal: "2026-12-08T07:00:00",
        plannedLoad: 40,
      }),
    ];
    const activities = [
      makeActivity({
        id: "a1",
        startDateLocal: "2026-12-07T07:05:00",
        startDate: "2026-12-07T12:05:00Z",
        trainingLoad: 40,
        pairedEventId: "e1",
        compliance: 100,
      }),
      makeActivity({
        id: "a2",
        startDateLocal: "2026-12-08T07:05:00",
        startDate: "2026-12-08T12:05:00Z",
        trainingLoad: 40,
        pairedEventId: "e2",
        compliance: 100,
      }),
    ];
    const zoneSummaries = [
      makeZones("a1", [
        { zone: 2, seconds: 3240 },
        { zone: 3, seconds: 360 },
      ]),
      makeZones("a2", [
        { zone: 2, seconds: 3000 },
        { zone: 3, seconds: 600 },
      ]),
    ];
    const week = analyzeWeek({
      weekStart: WEEK_START,
      today: TODAY,
      activities,
      events,
      wellness: [],
      zoneSummaries,
      garminDays: [],
    });
    const easy = week.planned.map((item) => item.aboveTargetShare);
    expect(easy[0]).toBeCloseTo(0.1);
    expect(easy[1]).toBeCloseTo(1 / 6);
    const summary = computeXpSummary({
      history: [week],
      achievements: [],
      prs: [],
    });
    const easyEvents = summary.events.filter(
      (event) => event.type === "easy_day_discipline",
    );
    expect(easyEvents).toHaveLength(1);
    expect(easyEvents[0]?.id).toBe("easy:e1");
    // Default 60-minute activity duration: 20 base + 12 duration bonus.
    expect(easyEvents[0]?.xp).toBe(32);
    expect(easyEvents[0]?.baseXp).toBe(32);
  });

  it("awards a smart recovery swap on a low-readiness day", () => {
    const week = analyzeWeek({
      weekStart: WEEK_START,
      today: TODAY,
      activities: [],
      events: [
        makeEvent({
          id: "e1",
          name: "Tempo ride",
          type: "Ride",
          startDateLocal: "2026-12-07T07:00:00",
          plannedLoad: 100,
        }),
      ],
      wellness: [],
      zoneSummaries: [],
      garminDays: [makeGarminDay("2026-12-07", { hrvStatus: "LOW" })],
    });
    const summary = computeXpSummary({
      history: [week],
      achievements: [],
      prs: [],
    });
    const swaps = summary.events.filter(
      (event) => event.type === "smart_recovery_swap",
    );
    expect(swaps).toHaveLength(1);
    expect(swaps[0]?.xp).toBe(35);
    expect(summary.xpByType.smart_recovery_swap).toBe(35);
    expect(summary.xpByType.planned_workout_completed).toBe(0);
    // 100% score: 150 + 20 x 5 = 250 XP weekly bonus.
    expect(summary.xpByType.weekly_compliance_bonus).toBe(250);
    expect(summary.totalXp).toBe(525);
  });

  it("does not pay a weekly bonus below 80%", () => {
    const week = analyzeWeek({
      weekStart: WEEK_START,
      today: TODAY,
      activities: [],
      events: [
        makeEvent({
          id: "e1",
          startDateLocal: "2026-12-07T07:00:00",
          plannedLoad: 80,
        }),
      ],
      wellness: [],
      zoneSummaries: [],
      garminDays: [],
    });
    expect(week.breakdown.overallScore).toBe(20);
    const summary = computeXpSummary({
      history: [week],
      achievements: [],
      prs: [],
    });
    expect(summary.xpByType.weekly_compliance_bonus).toBe(0);
    expect(summary.xpByType.rest_day_honored).toBe(240);
    expect(summary.totalXp).toBe(240);
  });

  it("pays no rest-day XP in a week with no planned sessions", () => {
    const week = analyzeWeek({
      weekStart: WEEK_START,
      today: TODAY,
      activities: [
        makeActivity({
          id: "a1",
          startDateLocal: "2026-12-07T07:05:00",
          startDate: "2026-12-07T12:05:00Z",
          movingTimeSeconds: 1800,
          trainingLoad: 20,
        }),
      ],
      events: [],
      wellness: [],
      zoneSummaries: [],
      garminDays: [],
    });
    expect(week.breakdown.mode).toBe("fallback");
    const summary = computeXpSummary({
      history: [week],
      achievements: [],
      prs: [],
    });
    expect(summary.xpByType.rest_day_honored).toBe(0);
    expect(summary.totalXp).toBe(0);
  });

  it("caps XP at the daily limit", () => {
    const prs: SilentPr[] = ["p1", "p2", "p3", "p4"].map((id) => ({
      id,
      type: "power_hr_20m",
      title: "Best 20-minute power",
      metricLabel: "240 W @ 140 bpm",
      achievedDateIso: "2026-12-07",
    }));
    const summary = computeXpSummary({
      history: [],
      achievements: [],
      prs,
    });
    expect(summary.totalXp).toBe(DAILY_XP_LIMIT);
    expect(summary.xpByType.silent_pr_unlocked).toBe(DAILY_XP_LIMIT);
    expect(summary.events.find((event) => event.id === "pr:p1")?.xp).toBe(150);
    expect(summary.events.find((event) => event.id === "pr:p2")?.xp).toBe(150);
    expect(summary.events.find((event) => event.id === "pr:p3")).toMatchObject({
      xp: 0,
      limitedBy: "daily",
    });
    expect(summary.events.find((event) => event.id === "pr:p4")).toMatchObject({
      xp: 0,
      limitedBy: "daily",
    });
  });

  it("caps XP at the weekly limit across days of the same week", () => {
    const prs: SilentPr[] = [];
    for (const day of [
      "2026-12-07",
      "2026-12-08",
      "2026-12-09",
      "2026-12-10",
      "2026-12-11",
    ]) {
      for (const suffix of ["a", "b"]) {
        prs.push({
          id: `${day}-${suffix}`,
          type: "power_hr_20m",
          title: "Best 20-minute power",
          metricLabel: "240 W @ 140 bpm",
          achievedDateIso: day,
        });
      }
    }
    const summary = computeXpSummary({
      history: [],
      achievements: [],
      prs,
    });
    expect(summary.totalXp).toBe(WEEKLY_XP_LIMIT);
    expect(summary.events.find((event) => event.id === "pr:2026-12-10-b")?.xp).toBe(
      150,
    );
    expect(summary.events.find((event) => event.id === "pr:2026-12-11-a")).toMatchObject(
      { xp: 0, limitedBy: "weekly" },
    );
    expect(summary.events.find((event) => event.id === "pr:2026-12-11-b")).toMatchObject(
      { xp: 0, limitedBy: "weekly" },
    );
  });

  it("caps XP at the monthly limit without leaking into the next month", () => {
    const prs: SilentPr[] = [];
    const days = [
      "2026-12-01",
      "2026-12-02",
      "2026-12-03",
      "2026-12-04",
      "2026-12-08",
      "2026-12-09",
      "2026-12-10",
      "2026-12-11",
      "2026-12-15",
      "2026-12-16",
      "2026-12-17",
      "2026-12-18",
      "2026-12-22",
      "2026-12-23",
      "2026-12-24",
      "2027-01-01",
    ];
    for (const day of days) {
      for (const suffix of ["a", "b"]) {
        prs.push({
          id: `${day}-${suffix}`,
          type: "power_hr_20m",
          title: "Best 20-minute power",
          metricLabel: "240 W @ 140 bpm",
          achievedDateIso: day,
        });
      }
    }
    const summary = computeXpSummary({
      history: [],
      achievements: [],
      prs,
    });
    // December earns 4000 XP; the 100 XP left on Dec 23 pays one 100 XP award
    // and the next awards pay 0. January starts a fresh monthly limit.
    expect(summary.totalXp).toBe(MONTHLY_XP_LIMIT + 300);
    expect(summary.events.find((event) => event.id === "pr:2026-12-23-a")).toMatchObject(
      { xp: 100, rawXp: 150, limitedBy: "monthly" },
    );
    expect(summary.events.find((event) => event.id === "pr:2026-12-23-b")).toMatchObject(
      { xp: 0, limitedBy: "monthly" },
    );
    expect(summary.events.find((event) => event.id === "pr:2026-12-24-a")).toMatchObject(
      { xp: 0, limitedBy: "monthly" },
    );
    expect(summary.events.find((event) => event.id === "pr:2027-01-01-a")?.xp).toBe(150);
    expect(summary.events.find((event) => event.id === "pr:2027-01-01-b")?.xp).toBe(150);
  });
});
