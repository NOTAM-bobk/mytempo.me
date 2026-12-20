import { describe, expect, it } from "vitest";
import {
  GEAR_STORAGE_KEY,
  LEGACY_SHOES_STORAGE_KEY,
  addGearToState,
  assignGearInState,
  autoAssignGear,
  buildGearInput,
  buildQuickGearInput,
  computeGearStats,
  countGearActivities,
  createGear,
  createGearId,
  defaultAlertDistance,
  defaultGearDraft,
  defaultKindForActivity,
  defaultQuickGearDraft,
  describeGearAuto,
  gearMatchesActivity,
  gearToDraft,
  isIntervalRun,
  isManualAssignment,
  isRideActivity,
  isRunActivity,
  migrateLegacyShoesState,
  parseGearState,
  removeGearFromState,
  resolveGearForActivity,
  updateGearInState,
  type Gear,
  type GearActivity,
  type GearDraftValues,
  type GearInput,
  type GearState,
} from "@/lib/gear";

const CREATED = "2026-01-01T00:00:00.000Z";

function gear(overrides: Partial<Gear> = {}): Gear {
  return {
    id: "gear-1",
    name: "Daily trainer",
    kind: "shoes",
    startingMeters: 0,
    alertMeters: 650_000,
    autoAssign: true,
    paceRule: "any",
    paceSecondsPerKm: null,
    createdAt: CREATED,
    ...overrides,
  };
}

type TestActivity = GearActivity & { id: string };

function run(overrides: Partial<TestActivity> = {}): TestActivity {
  return {
    id: "run-1",
    name: "Morning Run",
    type: "Run",
    distanceMeters: 10_000,
    averageSpeedMps: 3,
    startDateLocal: "2026-01-05T07:00:00",
    ...overrides,
  };
}

function ride(overrides: Partial<TestActivity> = {}): TestActivity {
  return {
    id: "ride-1",
    name: "Lunch Ride",
    type: "Ride",
    distanceMeters: 30_000,
    averageSpeedMps: 7.5,
    startDateLocal: "2026-01-06T12:00:00",
    ...overrides,
  };
}

function swim(overrides: Partial<TestActivity> = {}): TestActivity {
  return {
    id: "swim-1",
    name: "Pool Swim",
    type: "Swim",
    distanceMeters: 2_000,
    averageSpeedMps: 1.2,
    startDateLocal: "2026-01-07T06:00:00",
    ...overrides,
  };
}

function draft(overrides: Partial<GearDraftValues> = {}): GearDraftValues {
  return {
    name: "Pegasus 41",
    kind: "shoes",
    starting: "100",
    alert: "650",
    autoAssign: true,
    paceRule: "any",
    pace: "",
    ...overrides,
  };
}

describe("gear storage keys", () => {
  it("uses a new key and keeps the old shoe key for migration", () => {
    expect(GEAR_STORAGE_KEY).toBe("mytempo:gear:v2");
    expect(LEGACY_SHOES_STORAGE_KEY).toBe("mytempo:shoes:v1");
  });

  it("creates prefixed ids", () => {
    const first = createGearId();
    const second = createGearId();
    expect(first.startsWith("gear-")).toBe(true);
    expect(first).not.toBe(second);
  });
});

describe("gear form validation", () => {
  it("requires a name, a valid starting mileage, and an alert above zero", () => {
    const blank = buildGearInput(draft({ name: "   " }), "metric");
    expect(blank.ok).toBe(false);
    if (!blank.ok) expect(blank.field).toBe("name");

    const longName = buildGearInput(draft({ name: "x".repeat(81) }), "metric");
    expect(longName.ok).toBe(false);
    if (!longName.ok) expect(longName.field).toBe("name");

    const badStarting = buildGearInput(draft({ starting: "-5" }), "metric");
    expect(badStarting.ok).toBe(false);
    if (!badStarting.ok) expect(badStarting.field).toBe("starting");

    const zeroAlert = buildGearInput(draft({ alert: "0" }), "metric");
    expect(zeroAlert.ok).toBe(false);
    if (!zeroAlert.ok) expect(zeroAlert.field).toBe("alert");
  });

  it("converts shoes in kilometres and accepts a blank starting mileage as zero", () => {
    const result = buildGearInput(
      draft({ starting: "", alert: "650", name: "  Pegasus 41  " }),
      "metric",
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.input).toEqual({
      name: "Pegasus 41",
      kind: "shoes",
      startingMeters: 0,
      alertMeters: 650_000,
      autoAssign: true,
      paceRule: "any",
      paceSecondsPerKm: null,
    });
  });

  it("converts miles and a comma decimal for starting mileage", () => {
    const result = buildGearInput(
      draft({ kind: "bike", starting: "12,5", alert: "3000", autoAssign: true }),
      "imperial",
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.input.kind).toBe("bike");
    expect(result.input.startingMeters).toBe(Math.round(12.5 * 1609.344));
    expect(result.input.alertMeters).toBe(Math.round(3000 * 1609.344));
    expect(result.input.autoAssign).toBe(true);
    expect(result.input.paceRule).toBe("any");
    expect(result.input.paceSecondsPerKm).toBeNull();
  });

  it("always adds other gear by hand and drops shoe-only rules", () => {
    const result = buildGearInput(
      draft({
        kind: "other",
        autoAssign: true,
        paceRule: "faster",
        pace: "not a pace",
      }),
      "metric",
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.input.kind).toBe("other");
    expect(result.input.autoAssign).toBe(false);
    expect(result.input.paceRule).toBe("any");
    expect(result.input.paceSecondsPerKm).toBeNull();
  });

  it("drops pace rules for bikes but keeps the manual-only choice", () => {
    const auto = buildGearInput(
      draft({ kind: "bike", paceRule: "faster", pace: "5:00", autoAssign: true }),
      "metric",
    );
    expect(auto.ok).toBe(true);
    if (auto.ok) {
      expect(auto.input.autoAssign).toBe(true);
      expect(auto.input.paceRule).toBe("any");
      expect(auto.input.paceSecondsPerKm).toBeNull();
    }

    const manual = buildGearInput(
      draft({ kind: "bike", autoAssign: false }),
      "metric",
    );
    expect(manual.ok).toBe(true);
    if (manual.ok) expect(manual.input.autoAssign).toBe(false);
  });

  it("parses interval-session and pace rules for shoes", () => {
    const intervals = buildGearInput(
      draft({ paceRule: "intervals" }),
      "metric",
    );
    expect(intervals.ok).toBe(true);
    if (intervals.ok) {
      expect(intervals.input.autoAssign).toBe(true);
      expect(intervals.input.paceRule).toBe("intervals");
      expect(intervals.input.paceSecondsPerKm).toBeNull();
    }

    const faster = buildGearInput(
      draft({ paceRule: "faster", pace: "5:00" }),
      "metric",
    );
    expect(faster.ok).toBe(true);
    if (faster.ok) {
      expect(faster.input.paceRule).toBe("faster");
      expect(faster.input.paceSecondsPerKm).toBe(300);
    }

    const minutesOnly = buildGearInput(
      draft({ paceRule: "slower", pace: "6" }),
      "metric",
    );
    expect(minutesOnly.ok).toBe(true);
    if (minutesOnly.ok) expect(minutesOnly.input.paceSecondsPerKm).toBe(360);
  });

  it("converts imperial pace thresholds to seconds per kilometre", () => {
    const result = buildGearInput(
      draft({ paceRule: "faster", pace: "8:00" }),
      "imperial",
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.input.paceSecondsPerKm).toBeCloseTo(298.26, 2);
  });

  it("requires a valid pace for faster and slower shoe rules", () => {
    const empty = buildGearInput(draft({ paceRule: "faster", pace: "" }), "metric");
    expect(empty.ok).toBe(false);
    if (!empty.ok) expect(empty.field).toBe("pace");

    const bad = buildGearInput(
      draft({ paceRule: "slower", pace: "0:00" }),
      "metric",
    );
    expect(bad.ok).toBe(false);
    if (!bad.ok) expect(bad.field).toBe("pace");

    const manual = buildGearInput(
      draft({ autoAssign: false, paceRule: "faster", pace: "" }),
      "metric",
    );
    expect(manual.ok).toBe(true);
    if (manual.ok) {
      expect(manual.input.paceRule).toBe("any");
      expect(manual.input.paceSecondsPerKm).toBeNull();
    }
  });
});

describe("gear defaults and quick form", () => {
  it("suggests alert distances and defaults per kind", () => {
    expect(defaultAlertDistance("shoes", "metric")).toBe("650");
    expect(defaultAlertDistance("shoes", "imperial")).toBe("400");
    expect(defaultAlertDistance("bike", "metric")).toBe("5000");
    expect(defaultAlertDistance("bike", "imperial")).toBe("3000");
    expect(defaultAlertDistance("other", "metric")).toBe("300");
    expect(defaultAlertDistance("other", "imperial")).toBe("200");

    expect(defaultGearDraft("shoes", "metric").autoAssign).toBe(true);
    expect(defaultGearDraft("bike", "metric").autoAssign).toBe(true);
    const other = defaultGearDraft("other", "metric");
    expect(other.autoAssign).toBe(false);
    expect(other.alert).toBe("300");
  });

  it("picks a default kind for an activity sport", () => {
    expect(defaultKindForActivity({ type: "Run" })).toBe("shoes");
    expect(defaultKindForActivity({ type: "TrailRun" })).toBe("shoes");
    expect(defaultKindForActivity({ type: "Ride" })).toBe("bike");
    expect(defaultKindForActivity({ type: "VirtualRide" })).toBe("bike");
    expect(defaultKindForActivity({ type: "Swim" })).toBe("other");
    expect(defaultKindForActivity({ type: null })).toBe("other");
  });

  it("builds quick activity-form gear with automatic rules for shoes and bikes", () => {
    const shoe = buildQuickGearInput(
      { ...defaultQuickGearDraft("shoes", "metric"), name: "Pegasus 41" },
      "metric",
    );
    expect(shoe.ok).toBe(true);
    if (shoe.ok) {
      expect(shoe.input.kind).toBe("shoes");
      expect(shoe.input.startingMeters).toBe(0);
      expect(shoe.input.alertMeters).toBe(650_000);
      expect(shoe.input.autoAssign).toBe(true);
      expect(shoe.input.paceRule).toBe("any");
    }

    const bike = buildQuickGearInput(
      { kind: "bike", name: "Gravel bike", starting: "200", alert: "5000" },
      "metric",
    );
    expect(bike.ok).toBe(true);
    if (bike.ok) {
      expect(bike.input.autoAssign).toBe(true);
      expect(bike.input.startingMeters).toBe(200_000);
    }

    const other = buildQuickGearInput(
      { kind: "other", name: "Wetsuit", starting: "0", alert: "300" },
      "metric",
    );
    expect(other.ok).toBe(true);
    if (other.ok) expect(other.input.autoAssign).toBe(false);

    const unnamed = buildQuickGearInput(
      { kind: "shoes", name: "", starting: "0", alert: "650" },
      "metric",
    );
    expect(unnamed.ok).toBe(false);
  });
});

describe("interval session detection", () => {
  it("finds interval sessions by run name", () => {
    expect(isIntervalRun({ type: "Run", name: "Intervals" })).toBe(true);
    expect(isIntervalRun({ type: "Run", name: "Track 400s" })).toBe(true);
    expect(isIntervalRun({ type: "Run", name: "Hill repeats" })).toBe(true);
    expect(isIntervalRun({ type: "Run", name: "Fartlek Friday" })).toBe(true);
    expect(isIntervalRun({ type: "Run", name: "Strides" })).toBe(true);
    expect(isIntervalRun({ type: "Run", name: "400s" })).toBe(true);
    expect(isIntervalRun({ type: "Run", name: "8x400" })).toBe(true);
    expect(isIntervalRun({ type: "Run", name: "4x1000" })).toBe(true);
    expect(isIntervalRun({ type: "Run", name: "Mile repeats" })).toBe(true);
    expect(isIntervalRun({ type: "Run", name: "1000s" })).toBe(true);
    expect(isIntervalRun({ type: "Run", name: "Run 500" })).toBe(false);
    expect(isIntervalRun({ type: "Run", name: "Run 1400" })).toBe(false);
    expect(isIntervalRun({ type: "Run", name: "Sunday Long Run" })).toBe(false);
    expect(isIntervalRun({ type: "Run", name: "Morning Run" })).toBe(false);
    expect(isIntervalRun({ type: "Run", name: null })).toBe(false);
    expect(isIntervalRun({ type: "Ride", name: "Intervals" })).toBe(false);
    expect(isRunActivity({ type: "Run" })).toBe(true);
    expect(isRunActivity({ type: "Ride" })).toBe(false);
    expect(isRideActivity({ type: "Ride" })).toBe(true);
    expect(isRideActivity({ type: "Run" })).toBe(false);
  });
});

describe("gear matching", () => {
  const threshold = 300; // 5:00 per km, or 3.333 m/s

  it("matches every run for the any rule, including interval sessions", () => {
    const every = gear();
    expect(gearMatchesActivity(every, run())).toBe(true);
    expect(
      gearMatchesActivity(every, run({ name: "Intervals", averageSpeedMps: null })),
    ).toBe(true);
  });

  it("matches only interval sessions for the intervals rule", () => {
    const intervals = gear({ paceRule: "intervals" });
    expect(
      gearMatchesActivity(intervals, run({ name: "Tuesday Intervals" })),
    ).toBe(true);
    expect(gearMatchesActivity(intervals, run({ name: "Morning Run" }))).toBe(
      false,
    );
    expect(
      gearMatchesActivity(intervals, ride({ name: "Intervals" })),
    ).toBe(false);
  });

  it("matches faster and slower runs by average speed", () => {
    const fast = gear({ paceRule: "faster", paceSecondsPerKm: threshold });
    const slow = gear({ paceRule: "slower", paceSecondsPerKm: threshold });
    expect(gearMatchesActivity(fast, run({ averageSpeedMps: 4.0 }))).toBe(true);
    expect(gearMatchesActivity(fast, run({ averageSpeedMps: 3.0 }))).toBe(false);
    expect(gearMatchesActivity(slow, run({ averageSpeedMps: 3.0 }))).toBe(true);
    expect(gearMatchesActivity(slow, run({ averageSpeedMps: 4.0 }))).toBe(false);
    expect(gearMatchesActivity(fast, run({ averageSpeedMps: null }))).toBe(
      false,
    );
    expect(
      gearMatchesActivity(
        gear({ paceRule: "faster", paceSecondsPerKm: null }),
        run({ averageSpeedMps: 5 }),
      ),
    ).toBe(false);
  });
});

describe("automatic gear assignment", () => {
  const catchAll = gear({
    id: "catch-all",
    name: "Easy shoe",
    createdAt: "2026-01-01T00:00:00.000Z",
  });
  const intervalsShoe = gear({
    id: "intervals",
    name: "Interval shoe",
    paceRule: "intervals",
    createdAt: "2026-01-02T00:00:00.000Z",
  });
  const speedShoe = gear({
    id: "speed",
    name: "Speed shoe",
    paceRule: "faster",
    paceSecondsPerKm: 300,
    createdAt: "2026-01-03T00:00:00.000Z",
  });
  const manualOnly = gear({
    id: "manual",
    name: "Race shoe",
    autoAssign: false,
    createdAt: "2026-01-04T00:00:00.000Z",
  });
  const bike = gear({
    id: "bike",
    name: "Road bike",
    kind: "bike",
    alertMeters: 5_000_000,
    createdAt: "2026-01-05T00:00:00.000Z",
  });
  const manualBike = gear({
    id: "bike-manual",
    name: "Loaner bike",
    kind: "bike",
    autoAssign: false,
    alertMeters: 5_000_000,
    createdAt: "2026-01-06T00:00:00.000Z",
  });
  const other = gear({
    id: "other",
    name: "Wetsuit",
    kind: "other",
    autoAssign: true,
    createdAt: "2026-01-07T00:00:00.000Z",
  });

  const fastRun = run({ id: "fast", averageSpeedMps: 4.0 });
  const easyRun = run({ id: "easy", averageSpeedMps: 3.0 });
  const intervalRun = run({
    id: "intervals-run",
    name: "Intervals",
    averageSpeedMps: 3.2,
  });

  it("prefers a specific rule over the catch-all shoe", () => {
    expect(
      autoAssignGear([catchAll, intervalsShoe, speedShoe, manualOnly], fastRun)?.id,
    ).toBe("speed");
    expect(
      autoAssignGear([catchAll, intervalsShoe, speedShoe, manualOnly], easyRun)?.id,
    ).toBe("catch-all");
    expect(
      autoAssignGear([catchAll, intervalsShoe, speedShoe, manualOnly], intervalRun)
        ?.id,
    ).toBe("intervals");
    expect(autoAssignGear([manualOnly], fastRun)).toBeNull();
  });

  it("counts interval sessions like every other run for shoes with the any rule", () => {
    expect(autoAssignGear([catchAll], intervalRun)?.id).toBe("catch-all");
  });

  it("picks the oldest gear when rules tie", () => {
    const newer = gear({
      id: "newer",
      createdAt: "2026-02-01T00:00:00.000Z",
    });
    expect(autoAssignGear([newer, catchAll], easyRun)?.id).toBe("catch-all");
  });

  it("gives runs to shoes only and rides to bikes only", () => {
    expect(autoAssignGear([catchAll, other], ride())).toBeNull();
    expect(autoAssignGear([bike, manualBike, other], run())).toBeNull();
    expect(
      autoAssignGear([catchAll, bike, manualBike, other], ride())?.id,
    ).toBe("bike");
    expect(autoAssignGear([manualBike, other], ride())).toBeNull();
    expect(autoAssignGear([catchAll, bike, other], ride({ type: "Run" }))?.id).toBe(
      "catch-all",
    );
    expect(autoAssignGear([catchAll, bike, other], swim())).toBeNull();
  });
});

describe("manual gear choices", () => {
  const daily = gear({ id: "daily", name: "Daily trainer" });
  const trail = gear({ id: "trail", name: "Trail shoe" });
  const bike = gear({
    id: "bike",
    name: "Road bike",
    kind: "bike",
    alertMeters: 5_000_000,
    createdAt: "2026-01-02T00:00:00.000Z",
  });
  const all = [daily, trail, bike];
  const morning = run({ id: "morning" });

  it("lets manual choices override automatic rules", () => {
    expect(isManualAssignment({}, "morning")).toBe(false);
    expect(isManualAssignment({ morning: [] }, "morning")).toBe(true);
    expect(
      resolveGearForActivity(all, { morning: ["trail"] }, morning).map((g) => g.id),
    ).toEqual(["trail"]);
    expect(resolveGearForActivity(all, {}, morning).map((g) => g.id)).toEqual([
      "daily",
    ]);
  });

  it("supports more than one item on the same activity", () => {
    const resolved = resolveGearForActivity(
      all,
      { morning: ["trail", "bike", "trail", "missing"] },
      morning,
    );
    expect(resolved.map((g) => g.id)).toEqual(["trail", "bike"]);
  });

  it("allows an activity with no gear", () => {
    const resolved = resolveGearForActivity(all, { morning: [] }, morning);
    expect(resolved).toEqual([]);
  });

  it("resolves by id when the activity carries no id", () => {
    const { id: _id, ...anonymous } = morning;
    void _id;
    expect(resolveGearForActivity(all, {}, anonymous).map((g) => g.id)).toEqual([
      "daily",
    ]);
  });
});

describe("gear mileage and alerts", () => {
  const today = "2026-06-01";
  const daily = gear({
    id: "daily",
    startingMeters: 100_000,
    alertMeters: 650_000,
  });
  const trail = gear({
    id: "trail",
    name: "Trail shoe",
    alertMeters: 500_000,
    createdAt: "2026-01-02T00:00:00.000Z",
  });
  const bike = gear({
    id: "bike",
    name: "Road bike",
    kind: "bike",
    alertMeters: 5_000_000,
    createdAt: "2026-01-03T00:00:00.000Z",
  });
  const other = gear({
    id: "other",
    name: "Wetsuit",
    kind: "other",
    autoAssign: false,
    alertMeters: 300_000,
    createdAt: "2026-01-04T00:00:00.000Z",
  });
  const all = [daily, trail, bike, other];

  it("includes starting mileage and tracks status thresholds", () => {
    const stats = computeGearStats(all, {}, [run({ distanceMeters: 10_000 })], {
      today,
    });
    expect(stats.daily?.totalMeters).toBe(110_000);
    expect(stats.daily?.addedMeters).toBe(10_000);
    expect(stats.daily?.remainingMeters).toBe(540_000);
    expect(stats.daily?.activityCount).toBe(1);
    expect(stats.daily?.status).toBe("ok");
    expect(stats.daily?.progress).toBeCloseTo(110_000 / 650_000, 5);
  });

  it("flags near and reached alerts", () => {
    const near = computeGearStats(
      [daily],
      {},
      [run({ distanceMeters: 485_000 })],
      { today },
    );
    expect(near.daily?.status).toBe("near");

    const reached = computeGearStats(
      [daily],
      {},
      [run({ distanceMeters: 550_000 })],
      { today },
    );
    expect(reached.daily?.status).toBe("alert");
    expect(reached.daily?.remainingMeters).toBeLessThanOrEqual(0);
  });

  it("splits distance evenly across multiple gear on one activity", () => {
    const morning = run({ id: "morning", distanceMeters: 10_000 });
    const stats = computeGearStats(
      all,
      { morning: ["daily", "trail"] },
      [morning],
      { today },
    );
    expect(stats.daily?.addedMeters).toBe(5_000);
    expect(stats.daily?.activityCount).toBe(1);
    expect(stats.trail?.addedMeters).toBe(5_000);
    expect(stats.trail?.activityCount).toBe(1);
    // Auto-matched gear that the manual choice replaced gets nothing.
    expect(stats.bike?.addedMeters).toBe(0);
  });

  it("counts rides for bikes, runs for shoes, and manual gear for anything", () => {
    const rideActivity = ride({ id: "ride", distanceMeters: 30_000 });
    const swimActivity = swim({ id: "swim", distanceMeters: 2_000 });
    const stats = computeGearStats(
      all,
      { swim: ["other"], "ride-2": ["trail", "bike"] },
      [run({ id: "run", distanceMeters: 8_000 }), rideActivity, swimActivity],
      { today },
    );
    expect(stats.bike?.addedMeters).toBe(30_000);
    expect(stats.bike?.activityCount).toBe(1);
    expect(stats.other?.addedMeters).toBe(2_000);
    expect(stats.other?.activityCount).toBe(1);
    expect(stats.daily?.addedMeters).toBe(8_000);
    expect(stats.trail?.addedMeters).toBe(0);
  });

  it("ignores activities with no gear, no distance, or outside the history window", () => {
    const old = run({
      id: "old",
      distanceMeters: 20_000,
      startDateLocal: "2024-01-01T07:00:00",
    });
    const noDistance = run({ id: "none", distanceMeters: null });
    const clear = run({ id: "clear", distanceMeters: 9_000 });
    const stats = computeGearStats(
      [daily, trail],
      { clear: [] },
      [old, noDistance, clear, run({ id: "current", distanceMeters: 6_000 })],
      { today },
    );
    expect(stats.daily?.addedMeters).toBe(6_000);
    expect(stats.daily?.activityCount).toBe(1);
    expect(stats.trail?.addedMeters).toBe(0);
  });

  it("counts each activity once even with several gear", () => {
    const activities = [
      run({ id: "a", name: "Intervals", distanceMeters: 10_000 }),
      run({ id: "b", distanceMeters: 8_000 }),
      run({ id: "c", distanceMeters: 8_000 }),
      ride({ id: "d", distanceMeters: 30_000 }),
      swim({ id: "e", distanceMeters: 2_000 }),
      swim({ id: "f", distanceMeters: 2_000 }),
    ];
    const assignments = { a: ["daily", "trail"], c: [], f: ["other"] };
    expect(countGearActivities(all, assignments, activities, { today })).toBe(4);

    const intervalOnly = gear({
      id: "interval-shoe",
      name: "Interval shoe",
      paceRule: "intervals",
      createdAt: "2026-01-05T00:00:00.000Z",
    });
    // Interval sessions count like every other run when a shoe accepts every run.
    expect(
      countGearActivities([...all, intervalOnly], assignments, activities, {
        today,
      }),
    ).toBe(4);
    // With no catch-all shoe, the interval shoe still counts the interval run.
    expect(
      countGearActivities([bike, other, intervalOnly], {}, activities, {
        today,
      }),
    ).toBe(2);
  });
});

describe("saved gear parsing", () => {
  it("returns empty state for missing or bad data", () => {
    expect(parseGearState(null)).toEqual({ gear: [], assignments: {} });
    expect(parseGearState("")).toEqual({ gear: [], assignments: {} });
    expect(parseGearState("{nope")).toEqual({ gear: [], assignments: {} });
    expect(parseGearState("[]")).toEqual({ gear: [], assignments: {} });
    expect(migrateLegacyShoesState("not json")).toEqual({
      gear: [],
      assignments: {},
    });
  });

  it("keeps valid gear, normalizes kinds, and cleans assignments", () => {
    const raw = JSON.stringify({
      gear: [
        gear({ id: "a", name: "Daily" }),
        gear({
          id: "b",
          name: "Road bike",
          kind: "bike",
          paceRule: "faster",
          paceSecondsPerKm: 300,
          autoAssign: false,
        }),
        gear({
          id: "c",
          name: "Wetsuit",
          kind: "other",
          autoAssign: true,
          paceRule: "slower",
          paceSecondsPerKm: 320,
        }),
        { id: "bad", name: "", kind: "shoes" },
      ],
      assignments: {
        one: ["a", "b", "a", "missing"],
        two: [],
        three: "c",
        four: "missing",
        five: 42,
        "": ["a"],
      },
    });
    const state = parseGearState(raw);
    expect(state.gear.map((item) => item.id)).toEqual(["a", "b", "c"]);
    expect(state.gear[1]).toMatchObject({
      autoAssign: false,
      paceRule: "any",
      paceSecondsPerKm: null,
    });
    expect(state.gear[2]).toMatchObject({
      autoAssign: false,
      paceRule: "any",
      paceSecondsPerKm: null,
    });
    expect(state.assignments).toEqual({
      one: ["a", "b"],
      two: [],
      three: ["c"],
    });
  });

  it("migrates the old shoe store into gear", () => {
    const legacy = JSON.stringify({
      shoes: [
        {
          id: "shoe-1",
          name: "Pegasus 41",
          startingMeters: 50_000,
          alertMeters: 650_000,
          autoAssign: true,
          paceRule: "any",
          paceSecondsPerKm: null,
          createdAt: CREATED,
        },
        {
          id: "shoe-2",
          name: "Vaporfly",
          startingMeters: 0,
          alertMeters: 400_000,
          autoAssign: false,
          paceRule: "faster",
          paceSecondsPerKm: 300,
          createdAt: CREATED,
        },
      ],
      assignments: {
        fast: "shoe-2",
        easy: "shoe-1",
        none: "",
        gone: "shoe-missing",
      },
    });
    const state = migrateLegacyShoesState(legacy);
    expect(state.gear).toHaveLength(2);
    expect(state.gear.map((item) => item.name)).toEqual([
      "Pegasus 41",
      "Vaporfly",
    ]);
    expect(state.gear.every((item) => item.kind === "shoes")).toBe(true);
    // Old items without automatic counting drop their unused pace rule.
    expect(state.gear[1]).toMatchObject({
      autoAssign: false,
      paceRule: "any",
      paceSecondsPerKm: null,
    });
    expect(state.assignments).toEqual({
      fast: ["shoe-2"],
      easy: ["shoe-1"],
      none: [],
    });
  });
});

describe("gear rule descriptions", () => {
  it("describes automatic and manual rules in plain words", () => {
    expect(describeGearAuto(gear(), "metric")).toBe("Auto: every run");
    expect(describeGearAuto(gear({ paceRule: "intervals" }), "metric")).toBe(
      "Auto: interval sessions only",
    );
    expect(
      describeGearAuto(
        gear({ paceRule: "faster", paceSecondsPerKm: 300 }),
        "metric",
      ),
    ).toContain("faster than");
    expect(
      describeGearAuto(
        gear({ paceRule: "slower", paceSecondsPerKm: 330 }),
        "imperial",
      ),
    ).toContain("slower than");
    expect(describeGearAuto(gear({ kind: "bike" }), "metric")).toBe(
      "Auto: every ride",
    );
    expect(
      describeGearAuto(gear({ kind: "bike", autoAssign: false }), "metric"),
    ).toBe("Manual assignment only");
    expect(describeGearAuto(gear({ autoAssign: false }), "metric")).toBe(
      "Manual assignment only",
    );
    expect(describeGearAuto(gear({ kind: "other" }), "metric")).toBe(
      "Added to activities by hand",
    );
  });
});

describe("gear state updates", () => {
  const daily = gear({ id: "daily" });
  const trail = gear({ id: "trail", name: "Trail shoe" });
  const race = gear({ id: "race", name: "Race shoe", autoAssign: false });
  const base: GearState = { gear: [daily, trail, race], assignments: {} };
  const input: GearInput = {
    name: "Race shoe",
    kind: "shoes",
    startingMeters: 0,
    alertMeters: 400_000,
    autoAssign: false,
    paceRule: "any",
    paceSecondsPerKm: null,
  };

  it("creates and adds gear without duplicates", () => {
    const item = createGear(input, CREATED, "new-shoe");
    expect(item).toEqual({ ...input, id: "new-shoe", createdAt: CREATED });
    const added = addGearToState(base, item);
    expect(added.gear.map((entry) => entry.id)).toEqual([
      "daily",
      "trail",
      "race",
      "new-shoe",
    ]);
    expect(addGearToState(added, item)).toBe(added);
  });

  it("updates gear in place and leaves other items alone", () => {
    const updated = updateGearInState(base, "trail", {
      ...input,
      name: "Trail 2",
      autoAssign: true,
    });
    expect(updated.gear.map((entry) => entry.name)).toEqual([
      "Daily trainer",
      "Trail 2",
      "Race shoe",
    ]);
    expect(updated.gear[0]).toBe(daily);
    expect(updated.gear[2]).toBe(race);
  });

  it("removing gear trims manual lists but keeps explicit no-gear choices", () => {
    const state: GearState = {
      gear: [daily, trail, race],
      assignments: {
        onlyDeleted: ["race"],
        mixed: ["race", "daily"],
        repeated: ["trail", "race", "trail"],
        none: [],
      },
    };
    const next = removeGearFromState(state, "race");
    expect(next.gear.map((entry) => entry.id)).toEqual(["daily", "trail"]);
    expect(next.assignments).toEqual({
      mixed: ["daily"],
      repeated: ["trail", "trail"],
      none: [],
    });
    expect("onlyDeleted" in next.assignments).toBe(false);
  });

  it("deleting unrelated gear never changes or drops manual choices", () => {
    const state: GearState = {
      gear: [daily, trail, race],
      assignments: { none: [], onlyDaily: ["daily"] },
    };
    expect(removeGearFromState(state, "race").assignments).toEqual({
      none: [],
      onlyDaily: ["daily"],
    });
    expect(removeGearFromState(state, "daily").assignments).toEqual({
      none: [],
    });
  });

  it("assigns manual gear, returning to auto with undefined and no gear with an empty list", () => {
    const assigned = assignGearInState(base, "a1", [
      "trail",
      "trail",
      "missing",
      "daily",
    ]);
    expect(assigned.assignments).toEqual({ a1: ["trail", "daily"] });
    expect(assigned.gear).toBe(base.gear);

    const none = assignGearInState(assigned, "a1", []);
    expect(none.assignments).toEqual({ a1: [] });

    const auto = assignGearInState(none, "a1", undefined);
    expect(auto.assignments).toEqual({});

    expect(assignGearInState(auto, "a1", ["unknown"]).assignments).toEqual({
      a1: [],
    });
  });

  it("builds an edit draft from saved gear in display units", () => {
    const fast = gear({
      id: "fast",
      startingMeters: 160_934.4,
      alertMeters: 643_737.6,
      paceRule: "faster",
      paceSecondsPerKm: 300,
    });
    expect(gearToDraft(fast, "imperial")).toEqual({
      id: "fast",
      name: "Daily trainer",
      kind: "shoes",
      starting: "100",
      alert: "400",
      autoAssign: true,
      paceRule: "faster",
      pace: "8:03",
    });
    expect(gearToDraft(fast, "metric")).toMatchObject({
      starting: "160.9",
      alert: "643.7",
      pace: "5:00",
    });
    expect(
      gearToDraft(gear({ paceRule: "intervals" }), "metric"),
    ).toMatchObject({ paceRule: "intervals", pace: "" });
    expect(gearToDraft(gear(), "metric").pace).toBe("");
  });
});

describe("saved gear normalization and sport matching", () => {
  it("treats a pace rule without a threshold as every run and keeps valid rules", () => {
    const raw = JSON.stringify({
      gear: [
        gear({ id: "broken", paceRule: "faster", paceSecondsPerKm: null }),
        gear({ id: "fast", paceRule: "faster", paceSecondsPerKm: 300 }),
        gear({ id: "slow", paceRule: "slower", paceSecondsPerKm: 360 }),
      ],
      assignments: {},
    });
    const state = parseGearState(raw);
    expect(state.gear[0]).toMatchObject({
      paceRule: "any",
      paceSecondsPerKm: null,
      autoAssign: true,
    });
    expect(state.gear[1]).toMatchObject({
      paceRule: "faster",
      paceSecondsPerKm: 300,
    });
    expect(state.gear[2]).toMatchObject({
      paceRule: "slower",
      paceSecondsPerKm: 360,
    });
  });

  it("matches gear only to the sport it belongs to", () => {
    const shoe = gear();
    const bike = gear({ id: "bike", kind: "bike", alertMeters: 5_000_000 });
    const other = gear({ id: "other", kind: "other", autoAssign: true });
    expect(gearMatchesActivity(shoe, run())).toBe(true);
    expect(gearMatchesActivity(shoe, ride())).toBe(false);
    expect(gearMatchesActivity(shoe, swim())).toBe(false);
    expect(gearMatchesActivity(bike, ride())).toBe(true);
    expect(gearMatchesActivity(bike, run())).toBe(false);
    expect(gearMatchesActivity(other, run())).toBe(false);
    expect(gearMatchesActivity(other, ride())).toBe(false);
  });
});
