import { describe, expect, it } from "vitest";
import {
  applyCustomHrZones,
  applyCustomHrZonesToGroups,
  applySportHrZonesToGroups,
  formatHrZoneRange,
  getSportHrZoneSettings,
  getZoneSportGroup,
  hrZoneBounds,
  hrZoneSettingsSchema,
  standardHrZoneUpper,
  suggestHrZones,
  suggestHrZonesForSport,
} from "@/lib/hr-zones";
import type { SportZoneGroup } from "@/lib/intervals/types";

const settings = { maxHr: 190, restingHr: 50, upper: [114, 133, 152, 171] };

function group(overrides: Partial<SportZoneGroup> = {}): SportZoneGroup {
  return {
    id: "run",
    label: "Run",
    types: ["Run"],
    other: false,
    ftpWatts: null,
    indoorFtpWatts: null,
    lthr: 168,
    maxHeartRate: 190,
    thresholdPaceMps: null,
    heartRateZones: [1, 2, 3, 4, 5].map((zone) => ({
      zone,
      name: `Z${zone}`,
      lower: zone === 1 ? null : zone * 20,
      upper: zone === 5 ? null : zone * 20,
    })),
    powerZones: [],
    paceZones: [],
    ...overrides,
  };
}

describe("hr zones", () => {
  it("validates that upper limits go up and stay below max HR", () => {
    expect(hrZoneSettingsSchema.safeParse(settings).success).toBe(true);
    expect(
      hrZoneSettingsSchema.safeParse({ ...settings, upper: [114, 133, 133, 171] })
        .success,
    ).toBe(false);
    expect(
      hrZoneSettingsSchema.safeParse({ ...settings, upper: [114, 133, 152, 190] })
        .success,
    ).toBe(false);
    expect(
      hrZoneSettingsSchema.safeParse({ ...settings, restingHr: 120 }).success,
    ).toBe(false);
    expect(
      hrZoneSettingsSchema.safeParse({ ...settings, upper: [114, 133, 152] })
        .success,
    ).toBe(false);
  });

  it("computes inclusive bpm bounds and range labels", () => {
    expect(hrZoneBounds(1, settings.upper)).toEqual({ lower: null, upper: 114 });
    expect(hrZoneBounds(2, settings.upper)).toEqual({ lower: 115, upper: 133 });
    expect(hrZoneBounds(5, settings.upper)).toEqual({ lower: 172, upper: null });
    expect(formatHrZoneRange(1, settings.upper)).toBe("≤ 114 bpm");
    expect(formatHrZoneRange(3, settings.upper)).toBe("134–152 bpm");
    expect(formatHrZoneRange(5, settings.upper)).toBe("≥ 172 bpm");
  });

  it("builds standard zones from max HR", () => {
    expect(standardHrZoneUpper(190)).toEqual([114, 133, 152, 171]);
    expect(standardHrZoneUpper(100)).toEqual([60, 70, 80, 90]);
  });

  it("replaces heart-rate zones and keeps other zones", () => {
    const base = group({
      powerZones: [{ zone: 1, name: null, lower: null, upper: 55 }],
    });
    const applied = applyCustomHrZones(base, settings);
    expect(applied.maxHeartRate).toBe(190);
    expect(applied.heartRateZones).toHaveLength(5);
    expect(applied.heartRateZones[1]).toEqual({
      zone: 2,
      name: "Z2",
      lower: 115,
      upper: 133,
    });
    expect(applied.heartRateZones[4]).toEqual({
      zone: 5,
      name: "Z5",
      lower: 172,
      upper: null,
    });
    expect(applied.powerZones).toEqual(base.powerZones);
  });

  it("applies custom zones only to groups that show heart rate", () => {
    const run = group();
    const strength = group({
      id: "strength",
      label: "Strength",
      other: true,
      heartRateZones: [],
    });
    const applied = applyCustomHrZonesToGroups([run, strength], settings);
    expect(applied[0]!.heartRateZones[0]!.upper).toBe(114);
    expect(applied[1]!.heartRateZones).toEqual([]);
    expect(applyCustomHrZonesToGroups([run], null)[0]!.heartRateZones[0]!.upper).toBe(
      20,
    );
  });

  it("suggests zones from intervals.icu sport settings", () => {
    const suggestion = suggestHrZones([
      group({
        heartRateZones: [
          { zone: 1, name: null, lower: null, upper: 120 },
          { zone: 2, name: null, lower: 121, upper: 140 },
          { zone: 3, name: null, lower: 141, upper: 155 },
          { zone: 4, name: null, lower: 156, upper: 170 },
          { zone: 5, name: null, lower: 171, upper: null },
        ],
        maxHeartRate: 190,
      }),
    ]);
    expect(suggestion).toEqual({
      maxHr: 190,
      restingHr: null,
      upper: [120, 140, 155, 170],
    });
    expect(suggestHrZones([])).toBeNull();
  });

  it("maps intervals.icu sport groups to sport selectors", () => {
    expect(getZoneSportGroup(group())).toBe("run");
    expect(getZoneSportGroup(group({ types: ["Ride", "VirtualRide"], label: "Ride" }))).toBe(
      "ride",
    );
    expect(getZoneSportGroup(group({ types: ["Swim"], label: "Swim" }))).toBe(
      "swim",
    );
    expect(
      getZoneSportGroup(group({ types: [], other: true, label: "Other" })),
    ).toBe("other");
  });

  it("applies sport-specific zones before the all-sports fallback", () => {
    const rideZones = { maxHr: 188, restingHr: 52, upper: [108, 126, 144, 162] };
    const ride = group({ id: "ride", label: "Ride", types: ["Ride"] });
    const applied = applySportHrZonesToGroups([group(), ride], {
      hrZones: settings,
      sportHrZones: { ride: rideZones },
    });
    expect(applied[0]!.heartRateZones[0]!.upper).toBe(114);
    expect(applied[1]!.heartRateZones[0]!.upper).toBe(108);
    expect(applied[1]!.maxHeartRate).toBe(188);

    const onlySport = applySportHrZonesToGroups([group(), ride], {
      hrZones: null,
      sportHrZones: { ride: rideZones },
    });
    expect(onlySport[0]!.heartRateZones[0]!.upper).toBe(20);
    expect(onlySport[1]!.heartRateZones[0]!.upper).toBe(108);
  });

  it("reads sport zones with the all-sports fallback", () => {
    const rideZones = { maxHr: 188, restingHr: null, upper: [108, 126, 144, 162] };
    const preferences = {
      hrZones: settings,
      sportHrZones: { ride: rideZones },
    };
    expect(getSportHrZoneSettings(preferences, "ride")).toEqual(rideZones);
    expect(getSportHrZoneSettings(preferences, "run")).toEqual(settings);
    expect(getSportHrZoneSettings({ hrZones: null }, "run")).toBeNull();
  });

  it("suggests zones from the matching sport group only", () => {
    const run = group();
    const ride = group({
      id: "ride",
      label: "Ride",
      types: ["Ride"],
      heartRateZones: [1, 2, 3, 4, 5].map((zone) => ({
        zone,
        name: null,
        lower: zone === 1 ? null : 100 + zone * 15,
        upper: zone === 5 ? null : 100 + zone * 15,
      })),
      maxHeartRate: 180,
    });
    expect(suggestHrZonesForSport([run, ride], "ride")).toEqual({
      maxHr: 180,
      restingHr: null,
      upper: [115, 130, 145, 160],
    });
    expect(suggestHrZonesForSport([run, ride], "swim")).toBeNull();
  });

  it("falls back to the all-sports group when a sport has no zones", () => {
    const allSports = group({
      id: "garmin-all",
      label: "All sports",
      types: [],
      other: true,
      maxHeartRate: 186,
      heartRateZones: [1, 2, 3, 4, 5].map((zone) => ({
        zone,
        name: null,
        lower: zone === 1 ? null : 110 + (zone - 1) * 18,
        upper: zone === 5 ? null : 110 + zone * 18,
      })),
    });
    expect(suggestHrZonesForSport([allSports], "run")).toEqual({
      maxHr: 186,
      restingHr: null,
      upper: [128, 146, 164, 182],
    });
    expect(suggestHrZonesForSport([allSports], "other")).toEqual({
      maxHr: 186,
      restingHr: null,
      upper: [128, 146, 164, 182],
    });
  });
});
