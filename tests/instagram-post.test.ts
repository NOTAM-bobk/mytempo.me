import { describe, expect, it } from "vitest";
import {
  buildInstagramPostData,
  DEFAULT_INSTA_OPTIONS,
  getInstagramPostFilename,
  INSTA_BRANDING_OPTIONS,
  INSTA_CUSTOM_DEFAULTS,
  INSTA_FORMATS,
  INSTA_MOODS,
  INSTA_STYLES,
  INSTA_TEXT_TOGGLES,
  sanitizeOffsets,
} from "@/lib/instagram-post";
import type { ActivitySummary } from "@/lib/intervals/types";

function activity(overrides: Partial<ActivitySummary> = {}): ActivitySummary {
  return {
    id: "a1",
    name: "Morning Run",
    startDateLocal: "2026-12-14T07:15:00",
    startDate: "2026-12-14T06:15:00Z",
    type: "Run",
    distanceMeters: 10400,
    movingTimeSeconds: 3042,
    elevationGainMeters: 86,
    averageSpeedMps: 3.42,
    averageHeartRate: 152,
    averageWatts: null,
    trainingLoad: 74,
    limited: false,
    ...overrides,
  };
}

describe("buildInstagramPostData", () => {
  it("uses distance as the hero number and fills stats", () => {
    const data = buildInstagramPostData(activity(), "metric");
    expect(data.title).toBe("Morning Run");
    expect(data.sport).toBe("Run");
    expect(data.dateKey).toBe("2026-12-14");
    expect(data.heroValue).toBe("10.4");
    expect(data.heroUnit).toBe("km");
    expect(data.dateShort).toBe("14 DEC");
    expect(data.year).toBe("2026");
    const labels = data.stats.map((stat) => stat.label);
    expect(labels).toEqual(["Time", "Pace", "Avg HR", "Elevation"]);
    expect(data.stats[0]?.value).toBe("50m");
    expect(data.stats[2]?.value).toBe("152 bpm");
  });

  it("falls back to duration when there is no distance", () => {
    const data = buildInstagramPostData(
      activity({
        name: "Core and stretching",
        type: "Strength",
        distanceMeters: null,
        movingTimeSeconds: 2700,
        averageSpeedMps: null,
        averageHeartRate: 112,
        elevationGainMeters: null,
        trainingLoad: 20,
      }),
      "metric",
    );
    expect(data.heroValue).toBe("45m");
    expect(data.heroUnit).toBe("");
    expect(data.stats.map((stat) => stat.label)).toEqual([
      "Avg HR",
      "Load",
    ]);
  });

  it("handles a limited stub without metrics", () => {
    const data = buildInstagramPostData(
      activity({
        name: "",
        type: "Ride",
        distanceMeters: null,
        movingTimeSeconds: null,
        averageSpeedMps: null,
        averageHeartRate: null,
        elevationGainMeters: null,
        trainingLoad: null,
        limited: true,
      }),
      "imperial",
    );
    expect(data.title).toBe("Ride session");
    expect(data.heroValue).toBe("Ride");
    expect(data.stats).toEqual([]);
  });

  it("limits stats to four and adds power for rides", () => {
    const data = buildInstagramPostData(
      activity({
        type: "Ride",
        distanceMeters: 40260,
        movingTimeSeconds: 5400,
        averageSpeedMps: 7.45,
        averageWatts: 210,
        elevationGainMeters: 420,
      }),
      "metric",
    );
    expect(data.heroValue).toBe("40.3");
    expect(data.stats).toHaveLength(4);
    expect(data.stats.map((stat) => stat.label)).toEqual([
      "Time",
      "Speed",
      "Power",
      "Avg HR",
    ]);
  });

  it("keeps options and a safe filename", () => {
    const data = buildInstagramPostData(activity(), "metric");
    expect(
      getInstagramPostFilename(data, {
        format: DEFAULT_INSTA_OPTIONS.format,
        style: DEFAULT_INSTA_OPTIONS.style,
      }),
    ).toBe("zone2-scoreboard-square-2026-12-14.png");
    expect(INSTA_FORMATS.map((format) => format.id)).toEqual([
      "square",
      "portrait",
      "story",
    ]);
    expect(INSTA_STYLES.length).toBeGreaterThanOrEqual(10);
    expect(INSTA_STYLES.some((style) => style.id === "custom")).toBe(true);
    expect(INSTA_MOODS.length).toBeGreaterThanOrEqual(4);
    for (const format of INSTA_FORMATS) expect(format.width).toBe(1080);
  });

  it("starts with every text block on, zone2 branding, and no custom text", () => {
    expect(INSTA_TEXT_TOGGLES.map((toggle) => toggle.key)).toEqual([
      "showEyebrow",
      "showTitle",
      "showHero",
      "showStats",
    ]);
    for (const toggle of INSTA_TEXT_TOGGLES) {
      expect(DEFAULT_INSTA_OPTIONS[toggle.key]).toBe(true);
    }
    expect(DEFAULT_INSTA_OPTIONS.branding).toBe("zone2");
    expect(INSTA_BRANDING_OPTIONS.map((option) => option.value)).toEqual([
      "zone2",
      "strava",
      "both",
      "none",
    ]);
    expect(DEFAULT_INSTA_OPTIONS.custom).toEqual(INSTA_CUSTOM_DEFAULTS);
    expect(DEFAULT_INSTA_OPTIONS.offsets).toEqual({});
    expect(DEFAULT_INSTA_OPTIONS.customText).toBe("");
    expect(DEFAULT_INSTA_OPTIONS.backgroundShade).toBe(35);
  });

  it("keeps only valid block offsets and clamps them", () => {
    expect(
      sanitizeOffsets({
        title: { x: 0.1, y: -0.2 },
        stats: { x: 4, y: -4 },
        brand: { x: Number.NaN, y: 0 },
      }),
    ).toEqual({
      title: { x: 0.1, y: -0.2 },
      stats: { x: 0.9, y: -0.9 },
    });
  });
});
