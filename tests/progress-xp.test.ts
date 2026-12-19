import { describe, expect, it } from "vitest";
import { evaluateAchievements } from "@/lib/progress/achievements";
import { analyzeWeek } from "@/lib/progress/compliance";
import type { SilentPr } from "@/lib/progress/types";
import {
  RANK_TIERS,
  computeXpSummary,
  countConsistentWeeks,
  getRankProgress,
} from "@/lib/progress/xp";
import {
  makeActivity,
  makeEvent,
  makeGarminDay,
  makeWeekAnalysis,
  makeZones,
} from "./helpers/progress-fixtures";

const WEEK_START = "2026-12-07";
const TODAY = "2026-12-14";

describe("ranks", () => {
  it("defines the seven tiers", () => {
    expect(RANK_TIERS.map((tier) => [tier.name, tier.minXp, tier.minConsistentWeeks])).toEqual([
      ["Starter", 0, 0],
      ["Consistent", 500, 1],
      ["Disciplined", 1500, 2],
      ["Durable", 3500, 4],
      ["Peak Builder", 7000, 6],
      ["Race Ready", 12000, 8],
      ["Endurance Strategist", 20000, 10],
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
  it("builds an auditable ledger for training, rest, bonuses, badges, and PRs", () => {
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
    });

    expect(summary.totalXp).toBe(865);
    expect(summary.consistentWeeks).toBe(1);
    expect(summary.xpByType).toEqual({
      planned_workout_completed: 100,
      easy_day_discipline: 50,
      rest_day_honored: 240,
      smart_recovery_swap: 0,
      weekly_compliance_bonus: 150,
      achievement_unlocked: 175,
      silent_pr_unlocked: 150,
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
    expect(
      summary.events.find((event) => event.type === "silent_pr_unlocked")?.xp,
    ).toBe(150);

    for (let index = 1; index < summary.events.length; index += 1) {
      const previous = summary.events[index - 1]!;
      const current = summary.events[index]!;
      expect(
        previous.timestampIso.localeCompare(current.timestampIso),
      ).toBeGreaterThanOrEqual(0);
    }

    const again = computeXpSummary({ history: [week], achievements, prs });
    expect(again.totalXp).toBe(summary.totalXp);
    expect(again.events.map((event) => event.id)).toEqual(
      summary.events.map((event) => event.id),
    );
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
    expect(summary.xpByType.planned_workout_completed).toBe(100);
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
    expect(easyEvents[0]?.xp).toBe(25);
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
    expect(summary.xpByType.weekly_compliance_bonus).toBe(150);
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
});
