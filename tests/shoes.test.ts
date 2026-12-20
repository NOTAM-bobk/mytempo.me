import { describe, expect, it } from "vitest";
import {
  autoAssignShoe,
  buildQuickShoeInput,
  buildShoeInput,
  computeShoeStats,
  defaultQuickShoeDraft,
  describeShoeAuto,
  displayPaceToPerKm,
  formatShoeDistance,
  parsePaceInput,
  parseShoesState,
  paceSecondsToInput,
  perKmPaceToDisplay,
  resolveShoeForActivity,
  shoeMatchesActivity,
  type Shoe,
  type ShoeActivity,
} from "@/lib/shoes";

function shoe(overrides: Partial<Shoe> = {}): Shoe {
  return {
    id: "shoe-1",
    name: "Daily trainer",
    startingMeters: 0,
    alertMeters: 500_000,
    autoAssign: true,
    paceRule: "any",
    paceSecondsPerKm: null,
    createdAt: "2026-01-01T00:00:00.000Z",
    ...overrides,
  };
}

function run(overrides: Partial<ShoeActivity> = {}): ShoeActivity {
  return {
    id: "run-1",
    type: "Run",
    distanceMeters: 10_000,
    averageSpeedMps: 3.33,
    startDateLocal: "2026-12-17T07:00:00",
    ...overrides,
  };
}

describe("shoe form input", () => {
  it("converts metric values and pace thresholds", () => {
    const result = buildShoeInput(
      {
        name: "Pegasus 41",
        starting: "120",
        alert: "650",
        autoAssign: true,
        paceRule: "faster",
        pace: "5:00",
      },
      "metric",
    );
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.input).toEqual({
        name: "Pegasus 41",
        startingMeters: 120_000,
        alertMeters: 650_000,
        autoAssign: true,
        paceRule: "faster",
        paceSecondsPerKm: 300,
      });
    }
  });

  it("converts imperial values and pace thresholds", () => {
    const result = buildShoeInput(
      {
        name: "Ghost 16",
        starting: "10",
        alert: "400",
        autoAssign: false,
        paceRule: "slower",
        pace: "8:00",
      },
      "imperial",
    );
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.input.startingMeters).toBe(16_093);
      expect(result.input.alertMeters).toBe(643_738);
      expect(result.input.paceSecondsPerKm).toBeCloseTo(298.26, 1);
      expect(result.input.autoAssign).toBe(false);
    }
  });

  it("rejects bad values with a field name", () => {
    const base = {
      name: "Shoe",
      starting: "0",
      alert: "650",
      autoAssign: true,
      paceRule: "any" as const,
      pace: "",
    };
    expect(buildShoeInput({ ...base, name: "  " }, "metric")).toMatchObject({
      ok: false,
      field: "name",
    });
    expect(
      buildShoeInput({ ...base, starting: "-5" }, "metric"),
    ).toMatchObject({ ok: false, field: "starting" });
    expect(buildShoeInput({ ...base, alert: "0" }, "metric")).toMatchObject({
      ok: false,
      field: "alert",
    });
    expect(
      buildShoeInput({ ...base, paceRule: "faster", pace: "fast" }, "metric"),
    ).toMatchObject({ ok: false, field: "pace" });
  });

  it("builds a quick add-shoe form with unit defaults", () => {
    expect(defaultQuickShoeDraft("metric")).toEqual({
      name: "",
      starting: "0",
      alert: "650",
    });
    expect(defaultQuickShoeDraft("imperial")).toEqual({
      name: "",
      starting: "0",
      alert: "400",
    });

    const metric = buildQuickShoeInput(
      { name: "  Pegasus 41 ", starting: "", alert: "650" },
      "metric",
    );
    expect(metric.ok).toBe(true);
    if (metric.ok) {
      expect(metric.input).toEqual({
        name: "Pegasus 41",
        startingMeters: 0,
        alertMeters: 650_000,
        autoAssign: true,
        paceRule: "any",
        paceSecondsPerKm: null,
      });
    }

    const imperial = buildQuickShoeInput(
      { name: "Ghost 16", starting: "25", alert: "400" },
      "imperial",
    );
    expect(imperial.ok).toBe(true);
    if (imperial.ok) {
      expect(imperial.input.startingMeters).toBe(40_234);
      expect(imperial.input.alertMeters).toBe(643_738);
    }

    expect(
      buildQuickShoeInput({ name: " ", starting: "0", alert: "650" }, "metric"),
    ).toMatchObject({ ok: false, field: "name" });
    expect(
      buildQuickShoeInput(
        { name: "Shoe", starting: "fast", alert: "650" },
        "metric",
      ),
    ).toMatchObject({ ok: false, field: "starting" });
    expect(
      buildQuickShoeInput({ name: "Shoe", starting: "0", alert: "0" }, "metric"),
    ).toMatchObject({ ok: false, field: "alert" });
  });

  it("parses and formats pace values", () => {
    expect(parsePaceInput("5:30")).toBe(330);
    expect(parsePaceInput("5")).toBe(300);
    expect(parsePaceInput("0:00")).toBeNull();
    expect(parsePaceInput("5:60")).toBeNull();
    expect(parsePaceInput("abc")).toBeNull();
    expect(paceSecondsToInput(330)).toBe("5:30");
    expect(paceSecondsToInput(null)).toBe("");

    const perKm = displayPaceToPerKm(480, "imperial");
    expect(perKm).toBeCloseTo(298.26, 1);
    expect(perKmPaceToDisplay(perKm, "imperial")).toBeCloseTo(480, 5);
    expect(displayPaceToPerKm(300, "metric")).toBe(300);
  });

  it("filters pace rules to runs", () => {
    const fast = shoe({ paceRule: "faster", paceSecondsPerKm: 300 });
    const slow = shoe({ id: "shoe-2", paceRule: "slower", paceSecondsPerKm: 300 });
    expect(shoeMatchesActivity(fast, run({ averageSpeedMps: 4.0 }))).toBe(true);
    expect(shoeMatchesActivity(fast, run({ averageSpeedMps: 3.0 }))).toBe(false);
    expect(shoeMatchesActivity(slow, run({ averageSpeedMps: 3.0 }))).toBe(true);
    expect(shoeMatchesActivity(slow, run({ averageSpeedMps: 4.0 }))).toBe(false);
    expect(shoeMatchesActivity(fast, run({ averageSpeedMps: null }))).toBe(false);
    expect(shoeMatchesActivity(shoe(), run({ averageSpeedMps: null }))).toBe(
      true,
    );
  });
});

describe("shoe assignment", () => {
  const catchAll = shoe({
    id: "catch-all",
    name: "Easy shoe",
    createdAt: "2026-01-01T00:00:00.000Z",
  });
  const speedShoe = shoe({
    id: "speed",
    name: "Speed shoe",
    paceRule: "faster",
    paceSecondsPerKm: 300,
    createdAt: "2026-06-01T00:00:00.000Z",
  });
  const manualOnly = shoe({
    id: "manual",
    name: "Race shoe",
    autoAssign: false,
    paceRule: "faster",
    paceSecondsPerKm: 280,
  });

  it("prefers a specific pace rule over the catch-all shoe", () => {
    const fastRun = run({ id: "fast", averageSpeedMps: 4.0 });
    expect(autoAssignShoe([catchAll, speedShoe, manualOnly], fastRun)?.id).toBe(
      "speed",
    );
    const easyRun = run({ id: "easy", averageSpeedMps: 3.0 });
    expect(autoAssignShoe([catchAll, speedShoe, manualOnly], easyRun)?.id).toBe(
      "catch-all",
    );
    expect(autoAssignShoe([manualOnly], fastRun)).toBeNull();
    expect(
      autoAssignShoe([catchAll], run({ type: "Ride", id: "ride" })),
    ).toBeNull();
  });

  it("lets manual overrides win and allows no shoe", () => {
    const fastRun = run({ id: "fast", averageSpeedMps: 4.0 });
    const shoes = [catchAll, speedShoe];
    expect(
      resolveShoeForActivity(shoes, { fast: "catch-all" }, fastRun)?.id,
    ).toBe("catch-all");
    expect(resolveShoeForActivity(shoes, { fast: "" }, fastRun)).toBeNull();
    expect(resolveShoeForActivity(shoes, {}, fastRun)?.id).toBe("speed");
  });
});

describe("shoe mileage and alerts", () => {
  const TODAY = "2026-12-19";
  const easyShoe = shoe({
    id: "easy",
    name: "Easy shoe",
    startingMeters: 100_000,
    alertMeters: 200_000,
    createdAt: "2026-01-01T00:00:00.000Z",
  });
  const speedShoe = shoe({
    id: "speed",
    name: "Speed shoe",
    startingMeters: 0,
    alertMeters: 100_000,
    paceRule: "faster",
    paceSecondsPerKm: 300,
    createdAt: "2026-06-01T00:00:00.000Z",
  });

  it("adds run distance to the resolved shoe and ignores other sports", () => {
    const activities: ShoeActivity[] = [
      run({ id: "fast", distanceMeters: 10_000, averageSpeedMps: 4.0, startDateLocal: "2026-12-17T07:00:00" }),
      run({ id: "easy", distanceMeters: 5_000, averageSpeedMps: 3.0, startDateLocal: "2026-12-16T07:00:00" }),
      run({ id: "ride", type: "Ride", distanceMeters: 40_000, averageSpeedMps: 8.0, startDateLocal: "2026-12-15T07:00:00" }),
      run({ id: "old", distanceMeters: 30_000, averageSpeedMps: 3.0, startDateLocal: "2025-06-01T07:00:00" }),
    ];
    const stats = computeShoeStats([easyShoe, speedShoe], {}, activities, {
      today: TODAY,
    });
    expect(stats.speed).toMatchObject({
      addedMeters: 10_000,
      activityCount: 1,
      totalMeters: 10_000,
      status: "ok",
    });
    expect(stats.easy).toMatchObject({
      addedMeters: 5_000,
      activityCount: 1,
      totalMeters: 105_000,
      status: "ok",
    });
    expect(stats.easy?.progress).toBeCloseTo(0.525, 5);
    expect(stats.easy?.remainingMeters).toBe(95_000);
  });

  it("marks near and alert statuses and honours manual changes", () => {
    const activities: ShoeActivity[] = [
      run({ id: "big", distanceMeters: 95_000, averageSpeedMps: 4.0, startDateLocal: "2026-12-17T07:00:00" }),
    ];
    const near = computeShoeStats([speedShoe], {}, activities, { today: TODAY });
    expect(near.speed?.status).toBe("near");
    expect(near.speed?.remainingMeters).toBe(5_000);

    const manual = computeShoeStats(
      [speedShoe, easyShoe],
      { big: "easy" },
      activities,
      { today: TODAY },
    );
    expect(manual.speed?.activityCount).toBe(0);
    expect(manual.easy?.totalMeters).toBe(195_000);
    expect(manual.easy?.status).toBe("near");

    const forcedNone = computeShoeStats(
      [speedShoe],
      { big: "" },
      activities,
      { today: TODAY },
    );
    expect(forcedNone.speed?.totalMeters).toBe(0);

    const over = computeShoeStats(
      [speedShoe],
      {},
      [
        run({ id: "big", distanceMeters: 120_000, averageSpeedMps: 4.0, startDateLocal: "2026-12-17T07:00:00" }),
      ],
      { today: TODAY },
    );
    expect(over.speed?.status).toBe("alert");
    expect(over.speed?.remainingMeters).toBe(-20_000);
  });

  it("formats distances and automatic rule labels", () => {
    expect(formatShoeDistance(123_456, "metric")).toBe("123.5 km");
    expect(formatShoeDistance(160_934, "imperial")).toBe("100.0 mi");
    expect(describeShoeAuto(easyShoe, "metric")).toBe(
      "Auto: every running activity",
    );
    expect(describeShoeAuto(speedShoe, "metric")).toBe(
      "Auto: runs faster than 5:00 /km",
    );
    expect(
      describeShoeAuto(shoe({ autoAssign: false }), "metric"),
    ).toBe("Manual assignment only");
  });
});

describe("shoe storage parsing", () => {
  it("drops invalid shoes and stale assignments", () => {
    const good = shoe();
    expect(parseShoesState(null)).toEqual({ shoes: [], assignments: {} });
    expect(parseShoesState("nope")).toEqual({ shoes: [], assignments: {} });

    const raw = JSON.stringify({
      shoes: [
        good,
        { ...good, id: "bad", alertMeters: -1 },
        { ...good, id: "bad-pace", paceRule: "sideways" },
      ],
      assignments: {
        "activity-1": "shoe-1",
        "activity-2": "",
        "activity-3": "missing-shoe",
        "activity-4": 42,
      },
    });
    const parsed = parseShoesState(raw);
    expect(parsed.shoes).toHaveLength(1);
    expect(parsed.shoes[0]?.id).toBe("shoe-1");
    expect(parsed.assignments).toEqual({
      "activity-1": "shoe-1",
      "activity-2": "",
    });
  });
});
