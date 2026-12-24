import { describe, expect, it } from "vitest";
import { addDays, diffDays, weekdayOfKey } from "@/lib/date-keys";
import {
  PLAN_TEMPLATES,
  buildTrainingPlan,
  defaultPlanForm,
  flattenPlanSessions,
  formatTargetTime,
  getPlanTemplate,
  parseTargetTimeInput,
  planSessionToEventInput,
  type PlanFormValues,
  type PlanSession,
  type PlanWeek,
} from "@/lib/plan-templates";

const TODAY = "2026-12-20";

function raceDateForWeeks(weeks: number): string {
  // Monday of today's week plus N weeks, minus one day (Sunday).
  const startWeek = "2026-12-14";
  return addDays(startWeek, weeks * 7 - 1);
}

function baseValues(overrides: Partial<PlanFormValues> = {}): PlanFormValues {
  return {
    templateId: "10k",
    raceDate: raceDateForWeeks(10),
    daysPerWeek: "4",
    weeklyDistance: "30",
    level: "intermediate",
    targetTime: "",
    longRunDay: "0",
    ...overrides,
  };
}

function allSessions(weeks: readonly PlanWeek[]): PlanSession[] {
  return weeks.flatMap((week) => week.sessions);
}

describe("plan templates", () => {
  it("offers running, cycling, swimming, and triathlon templates", () => {
    expect(PLAN_TEMPLATES.map((template) => template.id)).toEqual([
      "mile",
      "5k",
      "10k",
      "15k",
      "10mile",
      "half",
      "marathon",
      "50k",
      "cycling",
      "century",
      "swimming",
      "5k-swim",
      "triathlon",
      "olympic",
      "half-iron",
      "year",
    ]);
    expect(getPlanTemplate("10k").distanceMeters).toBe(10_000);
    expect(getPlanTemplate("marathon").distanceMeters).toBe(42_195);
    expect(getPlanTemplate("cycling").distanceMeters).toBe(100_000);
    expect(getPlanTemplate("swimming").distanceMeters).toBe(1_500);
    expect(getPlanTemplate("triathlon").distanceMeters).toBe(25_750);
    expect(getPlanTemplate("triathlon").family).toBe("tri");
    expect(getPlanTemplate("mile").distanceMeters).toBeCloseTo(1_609.344, 2);
    expect(getPlanTemplate("10mile").distanceMeters).toBeCloseTo(16_093.44, 2);
    expect(getPlanTemplate("century").distanceMeters).toBeCloseTo(160_934.4, 1);
    expect(getPlanTemplate("half-iron").distanceMeters).toBe(113_000);
    expect(getPlanTemplate("half-iron").family).toBe("tri");
    expect(defaultPlanForm("triathlon", TODAY, "metric").daysPerWeek).toBe(
      "5",
    );
    for (const template of PLAN_TEMPLATES) {
      expect(template.minWeeks).toBeGreaterThanOrEqual(4);
      expect(template.maxWeeks).toBeGreaterThan(template.minWeeks);
      expect(template.defaultWeeks).toBeGreaterThanOrEqual(template.minWeeks);
      expect(template.defaultWeeks).toBeLessThanOrEqual(template.maxWeeks);
    }
  });

  it("suggests form defaults in the athlete's units", () => {
    const metric = defaultPlanForm("10k", TODAY, "metric");
    expect(metric.templateId).toBe("10k");
    expect(metric.raceDate > TODAY).toBe(true);
    expect(Number(metric.weeklyDistance)).toBe(30);
    expect(metric.longRunDay).toBe("0");

    const imperial = defaultPlanForm("10k", TODAY, "imperial");
    expect(Number(imperial.weeklyDistance)).toBeLessThan(
      Number(metric.weeklyDistance),
    );
    expect(Number(imperial.weeklyDistance)).toBeGreaterThan(15);
  });
});

describe("goal time parsing", () => {
  it("parses 10K and 5K times as minutes and seconds", () => {
    expect(parseTargetTimeInput("50:00", "10k")).toEqual({
      ok: true,
      seconds: 3_000,
    });
    expect(parseTargetTimeInput("25:30", "5k")).toEqual({
      ok: true,
      seconds: 1_530,
    });
    expect(parseTargetTimeInput("1:00:00", "10k")).toEqual({
      ok: true,
      seconds: 3_600,
    });
    expect(parseTargetTimeInput("", "10k")).toEqual({ ok: true, seconds: null });
  });

  it("parses cycling, swimming, and triathlon goal times", () => {
    expect(parseTargetTimeInput("3:30", "cycling")).toEqual({
      ok: true,
      seconds: 12_600,
    });
    expect(parseTargetTimeInput("30:00", "swimming")).toEqual({
      ok: true,
      seconds: 1_800,
    });
    expect(parseTargetTimeInput("1:30", "triathlon")).toEqual({
      ok: true,
      seconds: 5_400,
    });
    expect(parseTargetTimeInput("1:30:00", "triathlon")).toEqual({
      ok: true,
      seconds: 5_400,
    });
  });

  it("parses half marathon and marathon times as hours and minutes", () => {
    expect(parseTargetTimeInput("1:45", "half")).toEqual({
      ok: true,
      seconds: 6_300,
    });
    expect(parseTargetTimeInput("3:45", "marathon")).toEqual({
      ok: true,
      seconds: 13_500,
    });
    expect(parseTargetTimeInput("3:45:30", "marathon")).toEqual({
      ok: true,
      seconds: 13_530,
    });
  });

  it("rejects malformed, unrealistic, or out-of-range times", () => {
    expect(parseTargetTimeInput("abc", "10k").ok).toBe(false);
    expect(parseTargetTimeInput("50:75", "10k").ok).toBe(false);
    expect(parseTargetTimeInput("10:00", "10k").ok).toBe(false);
    expect(parseTargetTimeInput("9:00", "marathon").ok).toBe(false);
    expect(parseTargetTimeInput("1:2:3:4", "marathon").ok).toBe(false);
  });

  it("formats times compactly", () => {
    expect(formatTargetTime(3_000)).toBe("50:00");
    expect(formatTargetTime(6_300)).toBe("1:45");
    expect(formatTargetTime(13_530)).toBe("3:45:30");
  });
});

describe("buildTrainingPlan", () => {
  it("builds a 10K plan that ends with a taper and a race day", () => {
    const raceDate = raceDateForWeeks(12);
    const result = buildTrainingPlan(
      baseValues({ raceDate, targetTime: "50:00" }),
      { today: TODAY, units: "metric" },
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const { plan } = result;
    expect(plan.templateId).toBe("10k");
    expect(plan.weeks).toHaveLength(12);
    expect(plan.summary.totalWeeks).toBe(12);
    expect(plan.raceDate).toBe(raceDate);

    const lastWeek = plan.weeks[plan.weeks.length - 1]!;
    expect(lastWeek.phase).toBe("race");
    const race = lastWeek.sessions.find((session) => session.type === "race");
    expect(race).toBeDefined();
    expect(race!.date).toBe(raceDate);
    expect(race!.distanceMeters).toBe(10_000);
    expect(race!.durationMinutes).toBe(50);
    expect(race!.sport).toBe("Run");
    expect(lastWeek.endDate).toBe(raceDate);

    expect(plan.weeks[plan.weeks.length - 2]!.phase).toBe("taper");
    expect(plan.notes.join(" ")).toContain("50:00");

    const sessions = allSessions(plan.weeks);
    expect(sessions.length).toBeGreaterThan(30);
    for (const session of sessions) {
      expect(session.date >= TODAY).toBe(true);
      expect(session.date <= raceDate).toBe(true);
    }
  });

  it("keeps every session inside its week and never schedules before today", () => {
    const result = buildTrainingPlan(baseValues(), {
      today: "2026-12-17", // Thursday: part of week one is already past
      units: "metric",
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    for (const week of result.plan.weeks) {
      const sorted = week.sessions.map((session) => session.date);
      expect(sorted).toEqual([...sorted].sort());
      for (const session of week.sessions) {
        expect(session.date >= "2026-12-17").toBe(true);
        expect(session.date >= week.startDate).toBe(true);
        expect(session.date <= week.endDate).toBe(true);
      }
    }
    const firstWeek = result.plan.weeks[0]!;
    expect(firstWeek.startDate).toBe("2026-12-17");
  });

  it("respects days per week and adds two quality days for five or more days", () => {
    const fourDays = buildTrainingPlan(baseValues({ daysPerWeek: "4" }), {
      today: TODAY,
      units: "metric",
    });
    const fiveDays = buildTrainingPlan(baseValues({ daysPerWeek: "5" }), {
      today: TODAY,
      units: "metric",
    });
    const threeDays = buildTrainingPlan(baseValues({ daysPerWeek: "3" }), {
      today: TODAY,
      units: "metric",
    });
    expect(fourDays.ok && fiveDays.ok && threeDays.ok).toBe(true);
    if (!fourDays.ok || !fiveDays.ok || !threeDays.ok) return;

    for (const [result, days] of [
      [fourDays, 4],
      [fiveDays, 5],
      [threeDays, 3],
    ] as const) {
      for (const week of result.plan.weeks) {
        expect(week.sessions.length).toBeLessThanOrEqual(days);
      }
    }

    const fullFour = fourDays.plan.weeks[1]!;
    const fullFive = fiveDays.plan.weeks[1]!;
    const fullThree = threeDays.plan.weeks[1]!;
    expect(fullFour.sessions).toHaveLength(4);
    expect(fullFive.sessions).toHaveLength(5);
    expect(fullThree.sessions).toHaveLength(3);
    expect(
      fullFour.sessions.filter(
        (session) => session.type === "tempo" || session.type === "intervals",
      ),
    ).toHaveLength(1);
    expect(
      fullFive.sessions.filter(
        (session) => session.type === "tempo" || session.type === "intervals",
      ),
    ).toHaveLength(2);
  });

  it("places long runs on the chosen weekday", () => {
    const result = buildTrainingPlan(
      baseValues({ longRunDay: "6", raceDate: raceDateForWeeks(10) }),
      { today: TODAY, units: "metric" },
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const longRuns = allSessions(result.plan.weeks).filter(
      (session) => session.type === "long",
    );
    expect(longRuns.length).toBeGreaterThan(5);
    for (const longRun of longRuns) {
      expect(weekdayOfKey(longRun.date)).toBe(6);
    }
  });

  it("builds volume, includes cutbacks, and tapers before the race", () => {
    const result = buildTrainingPlan(
      baseValues({ raceDate: raceDateForWeeks(12) }),
      { today: TODAY, units: "metric" },
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const weeks = result.plan.weeks;
    const peak = Math.max(...weeks.map((week) => week.targetDistanceMeters));
    expect(result.plan.summary.peakWeekMeters).toBe(peak);
    const peakIndex = weeks.findIndex(
      (week) => week.targetDistanceMeters === peak,
    );
    expect(peakIndex).toBeGreaterThanOrEqual(7);
    expect(peakIndex).toBeLessThan(10);

    // Week 1 (full week, index 1) is smaller than the peak week.
    expect(weeks[1]!.targetDistanceMeters).toBeLessThan(peak);
    // Cutback week (index 3) is lighter than week 2.
    expect(weeks[3]!.targetDistanceMeters).toBeLessThan(
      weeks[2]!.targetDistanceMeters,
    );
    // Taper weeks drop below the peak, and race week is the lightest.
    expect(weeks[10]!.targetDistanceMeters).toBeLessThan(peak);
    expect(weeks[11]!.targetDistanceMeters).toBeLessThan(
      weeks[10]!.targetDistanceMeters,
    );
    expect(
      weeks[10]!.sessions.every(
        (session) => session.type === "long" || session.type === "easy" ||
          session.type === "tempo" || session.type === "intervals",
      ),
    ).toBe(true);
    expect(result.plan.summary.sessionsPerWeek).toBeGreaterThan(0);
  });

  it("scales the plan with current weekly distance and level", () => {
    const low = buildTrainingPlan(baseValues({ weeklyDistance: "25" }), {
      today: TODAY,
      units: "metric",
    });
    const high = buildTrainingPlan(baseValues({ weeklyDistance: "45" }), {
      today: TODAY,
      units: "metric",
    });
    const beginner = buildTrainingPlan(baseValues({ level: "beginner" }), {
      today: TODAY,
      units: "metric",
    });
    const advanced = buildTrainingPlan(baseValues({ level: "advanced" }), {
      today: TODAY,
      units: "metric",
    });
    expect(low.ok && high.ok && beginner.ok && advanced.ok).toBe(true);
    if (!low.ok || !high.ok || !beginner.ok || !advanced.ok) return;
    expect(high.plan.summary.totalDistanceMeters).toBeGreaterThan(
      low.plan.summary.totalDistanceMeters,
    );
    expect(advanced.plan.summary.totalDistanceMeters).toBeGreaterThan(
      beginner.plan.summary.totalDistanceMeters,
    );
  });

  it("converts imperial weekly distance into meters", () => {
    const metric = buildTrainingPlan(baseValues({ weeklyDistance: "30" }), {
      today: TODAY,
      units: "metric",
    });
    const imperial = buildTrainingPlan(baseValues({ weeklyDistance: "30" }), {
      today: TODAY,
      units: "imperial",
    });
    expect(metric.ok && imperial.ok).toBe(true);
    if (!metric.ok || !imperial.ok) return;
    expect(imperial.plan.summary.totalDistanceMeters).toBeGreaterThan(
      metric.plan.summary.totalDistanceMeters,
    );
  });

  it("builds a marathon plan with long runs, marathon-pace work, and a full taper", () => {
    const raceDate = raceDateForWeeks(16);
    const result = buildTrainingPlan(
      baseValues({
        templateId: "marathon",
        raceDate,
        daysPerWeek: "5",
        weeklyDistance: "55",
        longRunDay: "6",
        targetTime: "3:45",
      }),
      { today: TODAY, units: "metric" },
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const { plan } = result;
    expect(plan.weeks).toHaveLength(16);
    const race = allSessions(plan.weeks).find(
      (session) => session.type === "race",
    );
    expect(race?.distanceMeters).toBe(42_195);
    expect(race?.date).toBe(raceDate);
    expect(race?.durationMinutes).toBe(225);
    const longs = allSessions(plan.weeks).filter(
      (session) => session.type === "long",
    );
    expect(Math.max(...longs.map((run) => run.distanceMeters ?? 0))).toBeGreaterThanOrEqual(
      25_000,
    );
    expect(
      allSessions(plan.weeks).some((session) =>
        session.name.startsWith("Marathon-pace"),
      ),
    ).toBe(true);
    expect(
      plan.weeks.filter((week) => week.phase === "taper").length,
    ).toBeGreaterThanOrEqual(2);
  });

  it("delays the start of a plan when the race is very far away", () => {
    const farRace = "2028-06-04";
    const result = buildTrainingPlan(
      baseValues({ raceDate: farRace, longRunDay: "6" }),
      { today: TODAY, units: "metric" },
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const template = getPlanTemplate("10k");
    expect(result.plan.weeks).toHaveLength(template.maxWeeks);
    expect(result.plan.summary.totalWeeks).toBe(template.maxWeeks);
    expect(result.plan.startDate > TODAY).toBe(true);
    expect(result.plan.notes.join(" ")).toContain("starts later");
    expect(result.plan.raceDate).toBe(farRace);
  });

  it("rejects missing, past, and too-soon race dates", () => {
    const yesterday = addDays(TODAY, -1);
    const tooSoon = buildTrainingPlan(baseValues({ raceDate: yesterday }), {
      today: TODAY,
      units: "metric",
    });
    expect(tooSoon.ok).toBe(false);
    if (!tooSoon.ok) expect(tooSoon.errors.raceDate).toContain("future");

    const soon = buildTrainingPlan(
      baseValues({ raceDate: addDays(TODAY, 7) }),
      { today: TODAY, units: "metric" },
    );
    expect(soon.ok).toBe(false);
    if (!soon.ok) expect(soon.errors.raceDate).toContain("at least 6 weeks");

    const bad = buildTrainingPlan(baseValues({ raceDate: "not-a-date" }), {
      today: TODAY,
      units: "metric",
    });
    expect(bad.ok).toBe(false);
    if (!bad.ok) expect(bad.errors.raceDate).toBe("Pick a valid race date.");

    const marathonSoon = buildTrainingPlan(
      baseValues({ templateId: "marathon", raceDate: addDays(TODAY, 50) }),
      { today: TODAY, units: "metric" },
    );
    expect(marathonSoon.ok).toBe(false);
    if (!marathonSoon.ok) {
      expect(marathonSoon.errors.raceDate).toContain("at least 12 weeks");
    }
  });

  it("reports every invalid form field together", () => {
    const result = buildTrainingPlan(
      {
        templateId: "10k",
        raceDate: "",
        daysPerWeek: "9",
        weeklyDistance: "0",
        level: "beginner",
        targetTime: "nope",
        longRunDay: "12",
      },
      { today: TODAY, units: "metric" },
    );
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.errors.raceDate).toBeDefined();
    expect(result.errors.daysPerWeek).toContain("3 to 6");
    expect(result.errors.weeklyDistance).toBeDefined();
    expect(result.errors.targetTime).toBeDefined();
    expect(result.errors.longRunDay).toBeDefined();
  });

  it("returns the same plan for the same inputs", () => {
    const values = baseValues({ raceDate: raceDateForWeeks(12) });
    const first = buildTrainingPlan(values, { today: TODAY, units: "metric" });
    const second = buildTrainingPlan(values, { today: TODAY, units: "metric" });
    expect(first).toEqual(second);
  });

  it("starts on the next training week when today is not Monday", () => {
    const result = buildTrainingPlan(
      baseValues({
        raceDate: addDays("2026-12-21", 9 * 7 - 1),
        longRunDay: "1", // Monday: today's Monday is already past
      }),
      { today: "2026-12-23", units: "metric" },
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const sessions = allSessions(result.plan.weeks);
    expect(sessions.every((session) => session.date >= "2026-12-23")).toBe(
      true,
    );
    const firstWeek = result.plan.weeks[0]!;
    expect(diffDays("2026-12-23", firstWeek.startDate)).toBe(0);
  });
});

describe("calendar helpers", () => {
  it("flattens plan weeks in date order and skips rest days", () => {
    const weeks: PlanWeek[] = [
      {
        weekNumber: 1,
        startDate: "2026-12-21",
        endDate: "2026-12-27",
        phase: "base",
        focus: "Base",
        targetDistanceMeters: 8_000,
        sessions: [
          {
            date: "2026-12-23",
            type: "rest",
            sport: "Other",
            name: "Rest day",
            description: "Rest.",
            durationMinutes: null,
            distanceMeters: null,
          },
          {
            date: "2026-12-24",
            type: "easy",
            sport: "Run",
            name: "Easy run",
            description: "Easy.",
            durationMinutes: 30,
            distanceMeters: 5_000,
          },
          {
            date: "2026-12-22",
            type: "tempo",
            sport: "Run",
            name: "Tempo run",
            description: "Tempo.",
            durationMinutes: 35,
            distanceMeters: 6_000,
          },
        ],
      },
    ];
    const sessions = flattenPlanSessions(weeks);
    expect(sessions.map((session) => session.name)).toEqual([
      "Tempo run",
      "Easy run",
    ]);
  });

  it("builds a 100 km cycling plan with long rides and a taper", () => {
    const raceDate = raceDateForWeeks(12);
    const result = buildTrainingPlan(
      baseValues({
        templateId: "cycling",
        raceDate,
        daysPerWeek: "4",
        weeklyDistance: "110",
        longRunDay: "6",
        targetTime: "3:30",
      }),
      { today: TODAY, units: "metric" },
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const { plan } = result;
    expect(plan.weeks).toHaveLength(12);
    const sessions = allSessions(plan.weeks);
    expect(sessions.every((session) => session.sport === "Ride")).toBe(true);
    const race = sessions.find((session) => session.type === "race");
    expect(race?.date).toBe(raceDate);
    expect(race?.sport).toBe("Ride");
    expect(race?.distanceMeters).toBe(100_000);
    expect(race?.durationMinutes).toBe(210);
    expect(plan.weeks.at(-1)?.phase).toBe("race");
    expect(plan.weeks.some((week) => week.phase === "taper")).toBe(true);
    const longRides = sessions.filter(
      (session) => session.type === "long" && session.sport === "Ride",
    );
    expect(longRides.length).toBeGreaterThan(5);
    for (const ride of longRides) {
      expect(weekdayOfKey(ride.date)).toBe(6);
    }
    expect(plan.notes.join(" ")).toContain("3:30");
  });

  it("builds a 1.5 km swimming plan in meters", () => {
    const raceDate = raceDateForWeeks(8);
    const result = buildTrainingPlan(
      baseValues({
        templateId: "swimming",
        raceDate,
        daysPerWeek: "4",
        weeklyDistance: "4",
        longRunDay: "3",
        targetTime: "30:00",
      }),
      { today: TODAY, units: "metric" },
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const { plan } = result;
    expect(plan.weeks).toHaveLength(8);
    const sessions = allSessions(plan.weeks);
    expect(sessions.every((session) => session.sport === "Swim")).toBe(true);
    const race = sessions.find((session) => session.type === "race");
    expect(race?.date).toBe(raceDate);
    expect(race?.distanceMeters).toBe(1_500);
    expect(race?.durationMinutes).toBe(30);
    const longSwims = sessions.filter((session) => session.type === "long");
    expect(longSwims.length).toBeGreaterThan(4);
    for (const swim of longSwims) {
      expect(weekdayOfKey(swim.date)).toBe(3);
      expect(swim.distanceMeters ?? 0).toBeGreaterThanOrEqual(800);
    }
    expect(plan.weeks.at(-1)?.phase).toBe("race");
    expect(plan.weeks.some((week) => week.phase === "taper")).toBe(true);
  });

  it("builds a sprint triathlon plan with swim, bike, run, and weekly bricks", () => {
    const raceDate = raceDateForWeeks(12);
    const result = buildTrainingPlan(
      baseValues({
        templateId: "triathlon",
        raceDate,
        daysPerWeek: "5",
        weeklyDistance: "50",
        longRunDay: "6",
        targetTime: "1:30",
      }),
      { today: TODAY, units: "metric" },
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const { plan } = result;
    expect(plan.weeks).toHaveLength(12);
    const sessions = allSessions(plan.weeks);
    const sports = new Set(sessions.map((session) => session.sport));
    expect(sports.has("Swim")).toBe(true);
    expect(sports.has("Ride")).toBe(true);
    expect(sports.has("Run")).toBe(true);

    const bricks = sessions.filter((session) => session.type === "brick");
    expect(bricks.length).toBeGreaterThanOrEqual(6);
    for (const brick of bricks) {
      expect(brick.name).toContain("Brick");
      expect(brick.distanceMeters ?? 0).toBeGreaterThan(0);
      expect(brick.durationMinutes ?? 0).toBeGreaterThan(0);
    }

    for (const week of plan.weeks) {
      expect(week.sessions.length).toBeLessThanOrEqual(5);
    }
    const fullWeek = plan.weeks[2]!;
    expect(fullWeek.sessions).toHaveLength(5);
    expect(fullWeek.sessions.some((session) => session.type === "brick")).toBe(
      true,
    );

    const race = sessions.find((session) => session.type === "race");
    expect(race?.date).toBe(raceDate);
    expect(race?.name).toContain("Sprint Triathlon");
    expect(race?.sport).toBe("Other");
    expect(race?.distanceMeters).toBe(25_750);
    expect(race?.durationMinutes).toBe(90);
    expect(race?.description).toContain("1:30");
    expect(plan.weeks.at(-1)?.phase).toBe("race");
    expect(plan.weeks.some((week) => week.phase === "taper")).toBe(true);

    for (const session of sessions) {
      expect(session.date >= TODAY).toBe(true);
      expect(session.date <= raceDate).toBe(true);
    }
  });

  it("keeps triathlon sessions realistic and calendar-ready for every level and day count", () => {
    const levels = ["beginner", "intermediate", "advanced"] as const;
    const dayCounts = ["3", "4", "5", "6"] as const;
    for (const level of levels) {
      for (const daysPerWeek of dayCounts) {
        const result = buildTrainingPlan(
          baseValues({
            templateId: "triathlon",
            raceDate: raceDateForWeeks(12),
            daysPerWeek,
            weeklyDistance: "50",
            level,
            longRunDay: "6",
          }),
          { today: TODAY, units: "metric" },
        );
        expect(result.ok).toBe(true);
        if (!result.ok) return;
        const { plan } = result;
        let peakWeek = 0;
        for (const week of plan.weeks) {
          peakWeek = Math.max(peakWeek, week.targetDistanceMeters);
          expect(week.targetDistanceMeters).toBeLessThanOrEqual(130_000);
          if (week.phase !== "race") {
            expect(week.sessions.length).toBeLessThanOrEqual(
              Number(daysPerWeek),
            );
          }
        }
        expect(peakWeek).toBeGreaterThan(18_000);

        for (const session of allSessions(plan.weeks)) {
          const distance = session.distanceMeters ?? 0;
          const duration = session.durationMinutes ?? 0;
          expect(distance).toBeGreaterThan(0);
          expect(duration).toBeGreaterThan(0);
          expect(duration).toBeLessThanOrEqual(240);
          if (session.sport === "Swim") {
            expect(distance).toBeLessThanOrEqual(2_600);
          } else if (session.sport === "Ride") {
            expect(distance).toBeLessThanOrEqual(35_000);
          } else if (session.sport === "Run") {
            expect(distance).toBeLessThanOrEqual(15_000);
          }
          if (session.type === "brick") {
            expect(distance).toBeLessThanOrEqual(25_000);
            expect(duration).toBeLessThanOrEqual(180);
          }
          expect(planSessionToEventInput(session).ok).toBe(true);
        }
      }
    }
  });

  it("turns a session into a calendar event payload", () => {
    const result = planSessionToEventInput({
      date: "2026-12-24",
      type: "easy",
      sport: "Run",
      name: "Easy run",
      description: "Keep it relaxed.",
      durationMinutes: 30,
      distanceMeters: 5_000,
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.input).toEqual({
      category: "WORKOUT",
      type: "Run",
      name: "Easy run",
      description: "Keep it relaxed.",
      startDateLocal: "2026-12-24",
      endDateLocal: null,
      plannedTimeSeconds: 1_800,
      plannedDistanceMeters: 5_000,
      plannedLoad: null,
    });
  });

  it("truncates long names and descriptions and rejects bad dates", () => {
    const long = planSessionToEventInput({
      date: "2026-12-24",
      type: "long",
      sport: "Run",
      name: "L".repeat(200),
      description: "D".repeat(1_200),
      durationMinutes: 120,
      distanceMeters: 20_000,
    });
    expect(long.ok).toBe(true);
    if (long.ok) {
      expect(long.input.name).toHaveLength(160);
      expect(long.input.description?.length).toBeLessThanOrEqual(1_000);
    }

    const bad = planSessionToEventInput({
      date: "not-a-date",
      type: "easy",
      sport: "Run",
      name: "Easy run",
      description: "",
      durationMinutes: 30,
      distanceMeters: null,
    });
    expect(bad.ok).toBe(false);
  });
});

describe("new race templates and plan options", () => {
  it("builds a valid default plan for every template", () => {
    for (const template of PLAN_TEMPLATES) {
      const form = defaultPlanForm(template.id, TODAY, "metric");
      const result = buildTrainingPlan(form, { today: TODAY, units: "metric" });
      expect(result.ok, template.id).toBe(true);
      if (!result.ok) continue;
      expect(result.plan.templateId).toBe(template.id);
      expect(result.plan.summary.totalWeeks).toBe(template.defaultWeeks);
      expect(result.plan.raceDate).toBe(form.raceDate);
      const sessions = allSessions(result.plan.weeks);
      expect(sessions.length, template.id).toBeGreaterThan(0);
      expect(sessions.some((session) => session.type === "race")).toBe(true);
      for (const week of result.plan.weeks) {
        for (const session of week.sessions) {
          expect(session.date >= week.startDate).toBe(true);
          expect(session.date <= week.endDate).toBe(true);
          expect(session.date >= TODAY).toBe(true);
        }
      }
    }
  });

  it("uses the right race-day distances for longer triathlons", () => {
    const olympic = buildTrainingPlan(
      baseValues({
        templateId: "olympic",
        raceDate: raceDateForWeeks(12),
        daysPerWeek: "5",
        weeklyDistance: "65",
      }),
      { today: TODAY, units: "metric" },
    );
    expect(olympic.ok).toBe(true);
    if (olympic.ok) {
      const race = allSessions(olympic.plan.weeks).find(
        (session) => session.type === "race",
      );
      expect(race?.distanceMeters).toBe(51_500);
      expect(race?.description).toContain(
        "1.5 km swim, 40 km bike, 10 km run",
      );
    }

    const half = buildTrainingPlan(
      baseValues({
        templateId: "half-iron",
        raceDate: raceDateForWeeks(18),
        daysPerWeek: "5",
        weeklyDistance: "100",
      }),
      { today: TODAY, units: "metric" },
    );
    expect(half.ok).toBe(true);
    if (half.ok) {
      const race = allSessions(half.plan.weeks).find(
        (session) => session.type === "race",
      );
      expect(race?.distanceMeters).toBe(113_000);
      expect(race?.description).toContain(
        "1.9 km swim, 90 km bike, 21.1 km run",
      );
    }
  });

  it("parses goal times for the new distances", () => {
    expect(parseTargetTimeInput("7:30", "mile")).toEqual({
      ok: true,
      seconds: 450,
    });
    expect(parseTargetTimeInput("1:15", "15k")).toEqual({
      ok: true,
      seconds: 4_500,
    });
    expect(parseTargetTimeInput("1:20", "10mile")).toEqual({
      ok: true,
      seconds: 4_800,
    });
    expect(parseTargetTimeInput("5:30", "50k")).toEqual({
      ok: true,
      seconds: 19_800,
    });
    expect(parseTargetTimeInput("6:00", "century")).toEqual({
      ok: true,
      seconds: 21_600,
    });
    expect(parseTargetTimeInput("1:30", "5k-swim")).toEqual({
      ok: true,
      seconds: 5_400,
    });
    expect(parseTargetTimeInput("2:45", "olympic")).toEqual({
      ok: true,
      seconds: 9_900,
    });
    expect(parseTargetTimeInput("6:00", "half-iron")).toEqual({
      ok: true,
      seconds: 21_600,
    });
  });

  it("builds a one-year plan that ends on a goal day", () => {
    const goalDate = raceDateForWeeks(52);
    const result = buildTrainingPlan(
      baseValues({
        templateId: "year",
        raceDate: goalDate,
        daysPerWeek: "4",
        weeklyDistance: "34",
        targetTime: "50:00",
      }),
      { today: TODAY, units: "metric" },
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const { plan } = result;
    expect(plan.weeks).toHaveLength(52);
    expect(plan.title).toBe("One-year plan · 52 weeks");
    const lastWeek = plan.weeks[plan.weeks.length - 1]!;
    expect(lastWeek.phase).toBe("race");
    const goalDay = lastWeek.sessions.find(
      (session) => session.type === "race",
    );
    expect(goalDay?.name).toBe("Goal day");
    expect(goalDay?.date).toBe(goalDate);
    expect(plan.weeks.filter((week) => week.phase === "taper")).toHaveLength(2);
    expect(plan.weeks.at(-2)?.phase).toBe("taper");
    expect(plan.weeks.at(-3)?.phase).toBe("taper");
    const tooSoon = buildTrainingPlan(
      baseValues({ templateId: "year", raceDate: raceDateForWeeks(20) }),
      { today: TODAY, units: "metric" },
    );
    expect(tooSoon.ok).toBe(false);
    if (!tooSoon.ok) {
      expect(tooSoon.errors.raceDate).toContain("at least 40 weeks");
      expect(tooSoon.errors.raceDate).toContain("goal date");
    }
  });

  it("changes the training emphasis for each goal", () => {
    const build = (goal: PlanFormValues["goal"]) =>
      buildTrainingPlan(baseValues({ goal, raceDate: raceDateForWeeks(12) }), {
        today: TODAY,
        units: "metric",
      });
    const race = build("race");
    const distance = build("distance");
    const speed = build("speed");
    const threshold = build("threshold");
    expect(race.ok && distance.ok && speed.ok && threshold.ok).toBe(true);
    if (!race.ok || !distance.ok || !speed.ok || !threshold.ok) return;

    expect(distance.plan.goal).toBe("distance");
    expect(speed.plan.goal).toBe("speed");
    expect(threshold.plan.goal).toBe("threshold");
    expect(distance.plan.summary.totalDistanceMeters).toBeGreaterThan(
      race.plan.summary.totalDistanceMeters,
    );
    expect(distance.plan.title).toBe(race.plan.title);
    expect(
      race.plan.notes.some((note) => note.startsWith("Goal:")),
    ).toBe(true);

    const firstSpeedQuality = allSessions(speed.plan.weeks).find(
      (session) => session.type === "intervals" || session.type === "tempo",
    );
    expect(firstSpeedQuality?.type).toBe("intervals");
    expect(
      allSessions(threshold.plan.weeks).some((session) =>
        session.name.startsWith("Threshold run"),
      ),
    ).toBe(true);
    expect(
      allSessions(race.plan.weeks).some((session) =>
        session.name.startsWith("Threshold run"),
      ),
    ).toBe(false);
  });

  it("uses an optional race name in the plan title", () => {
    const base = buildTrainingPlan(baseValues(), {
      today: TODAY,
      units: "metric",
    });
    expect(base.ok).toBe(true);
    const named = buildTrainingPlan(
      baseValues({ raceName: "  Spring 10K  " }),
      { today: TODAY, units: "metric" },
    );
    expect(named.ok).toBe(true);
    if (!named.ok || !base.ok) return;
    expect(named.plan.title).toBe("Spring 10K plan · 10 weeks");
    expect(named.plan.goalDistanceMeters).toBe(base.plan.goalDistanceMeters);

    const tooLong = buildTrainingPlan(
      baseValues({ raceName: "x".repeat(81) }),
      { today: TODAY, units: "metric" },
    );
    expect(tooLong.ok).toBe(false);
    if (!tooLong.ok) expect(tooLong.errors.raceName).toBeDefined();
  });

  it("adds one strength session each non-race week when selected", () => {
    const monday = "2026-12-14";
    const base = buildTrainingPlan(baseValues(), {
      today: monday,
      units: "metric",
    });
    const withStrength = buildTrainingPlan(
      baseValues({ includeStrength: true }),
      { today: monday, units: "metric" },
    );
    expect(base.ok).toBe(true);
    expect(withStrength.ok).toBe(true);
    if (!base.ok || !withStrength.ok) return;
    const strength = allSessions(withStrength.plan.weeks).filter(
      (session) => session.type === "strength",
    );
    const raceWeeks = withStrength.plan.weeks.filter(
      (week) => week.phase === "race",
    ).length;
    expect(strength).toHaveLength(withStrength.plan.weeks.length - raceWeeks);
    expect(
      strength.every(
        (session) =>
          session.sport === "WeightTraining" && session.distanceMeters === null,
      ),
    ).toBe(true);
    expect(withStrength.plan.summary.totalDistanceMeters).toBe(
      base.plan.summary.totalDistanceMeters,
    );
    expect(withStrength.plan.summary.sessionsPerWeek).toBeGreaterThan(
      base.plan.summary.sessionsPerWeek,
    );
    expect(
      withStrength.plan.notes.some((note) =>
        note.includes("strength and mobility"),
      ),
    ).toBe(true);
    expect(
      base.plan.notes.some((note) => note.includes("strength and mobility")),
    ).toBe(false);
  });
});
