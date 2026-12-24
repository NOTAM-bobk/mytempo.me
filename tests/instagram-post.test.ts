import { describe, expect, it } from "vitest";
import {
  applyDesign,
  buildInstagramPostData,
  DEFAULT_INSTA_OPTIONS,
  designFromOptions,
  getInstagramPostFilename,
  INSTA_BRANDING_OPTIONS,
  INSTA_CUSTOM_DEFAULTS,
  INSTA_FORMATS,
  INSTA_MOODS,
  INSTA_STYLES,
  INSTA_TEXT_TOGGLES,
  sanitizeOffsets,
  selectWeekActivities,
  snapOffset,
  type InstaBlockBox,
} from "@/lib/instagram-post";
import {
  addInstaPreset,
  createInstaPreset,
  parseInstaAutosave,
  parseInstaDesign,
  parseInstaPresets,
  serializeInstaAutosave,
  serializeInstaPresets,
  type InstaAutosaveState,
} from "@/lib/instagram-presets";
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

  it("selects one week of workouts oldest first", () => {
    const week = selectWeekActivities(
      [
        activity({
          id: "sun",
          startDateLocal: "2026-12-20T09:00:00",
          startDate: "2026-12-20T08:00:00Z",
        }),
        activity({
          id: "mon",
          startDateLocal: "2026-12-14T07:00:00",
          startDate: "2026-12-14T06:00:00Z",
        }),
        activity({
          id: "next",
          startDateLocal: "2026-12-21T06:00:00",
          startDate: "2026-12-21T05:00:00Z",
        }),
        activity({
          id: "prev",
          startDateLocal: "2026-12-13T06:00:00",
          startDate: "2026-12-13T05:00:00Z",
        }),
      ],
      "2026-12-14",
    );
    expect(week.map((item) => item.id)).toEqual(["mon", "sun"]);
  });

  it("snaps a dragged block to the canvas center and to other blocks", () => {
    const box: InstaBlockBox = {
      id: "title",
      x: 200,
      y: 400,
      width: 400,
      height: 100,
    };
    const centered = snapOffset({
      box,
      from: { x: 0, y: 0 },
      to: { x: 140 / 1080, y: 0 },
      canvasWidth: 1080,
      canvasHeight: 1080,
    });
    expect(centered.offset.x).toBeCloseTo(140 / 1080, 6);
    expect(centered.offset.y).toBe(0);
    expect(
      centered.guides.some(
        (guide) => guide.axis === "x" && Math.abs(guide.position - 0.5) < 1e-9,
      ),
    ).toBe(true);

    const otherBox: InstaBlockBox = {
      id: "stats",
      x: 600,
      y: 600,
      width: 200,
      height: 100,
    };
    const aligned = snapOffset({
      box: { id: "hero", x: 100, y: 100, width: 200, height: 100 },
      from: { x: 0, y: 0 },
      to: { x: 0.463, y: 0.463 },
      canvasWidth: 1080,
      canvasHeight: 1080,
      otherBoxes: [otherBox],
    });
    expect(aligned.offset.x).toBeCloseTo(500 / 1080, 4);
    expect(aligned.offset.y).toBeCloseTo(500 / 1080, 4);
    expect(aligned.guides.map((guide) => guide.axis).sort()).toEqual([
      "x",
      "y",
    ]);
  });
});

describe("Insta saved designs and autosave", () => {
  it("keeps the post text when applying a saved design", () => {
    const current = { ...DEFAULT_INSTA_OPTIONS, customText: "Keep me" };
    const applied = applyDesign(current, {
      ...designFromOptions(DEFAULT_INSTA_OPTIONS),
      style: "paper",
    });
    expect(applied.style).toBe("paper");
    expect(applied.customText).toBe("Keep me");
  });

  it("repairs saved design values and offsets", () => {
    const parsed = parseInstaDesign({
      style: "missing",
      format: "story",
      backgroundShade: 500,
      offsets: {
        title: { x: 2, y: Number.NaN },
        brand: { x: 0.2, y: -0.1 },
      },
      custom: { accent: "not-a-color", text: "#ABCDEF" },
    });
    expect(parsed?.style).toBe("scoreboard");
    expect(parsed?.format).toBe("story");
    expect(parsed?.backgroundShade).toBe(90);
    expect(parsed?.offsets).toEqual({ brand: { x: 0.2, y: -0.1 } });
    expect(parsed?.custom.accent).toBe(INSTA_CUSTOM_DEFAULTS.accent);
    expect(parsed?.custom.text).toBe("#abcdef");
    expect(parseInstaDesign("nope")).toBeNull();
  });

  it("round-trips the autosaved design and text", () => {
    const design = designFromOptions(DEFAULT_INSTA_OPTIONS);
    const state: InstaAutosaveState = {
      design: { ...design, style: "tide" },
      customTexts: { a1: "Race day", b2: "   " },
      selectedId: "a1",
      batchMode: true,
      weekStart: "2026-12-14",
      snapEnabled: false,
    };
    const parsed = parseInstaAutosave(serializeInstaAutosave(state));
    expect(parsed?.design.style).toBe("tide");
    expect(parsed?.customTexts).toEqual({ a1: "Race day" });
    expect(parsed?.selectedId).toBe("a1");
    expect(parsed?.batchMode).toBe(true);
    expect(parsed?.weekStart).toBe("2026-12-14");
    expect(parsed?.snapEnabled).toBe(false);
    expect(parseInstaAutosave("not json")).toBeNull();

    const bad = parseInstaAutosave(
      JSON.stringify({ design: {}, weekStart: "not-a-day", batchMode: "yes" }),
    );
    expect(bad?.weekStart).toBeNull();
    expect(bad?.batchMode).toBe(false);
    expect(bad?.snapEnabled).toBe(true);
  });

  it("reads named presets, drops bad entries, and keeps the newest first", () => {
    const design = {
      ...designFromOptions(DEFAULT_INSTA_OPTIONS),
      style: "custom" as const,
      custom: { ...INSTA_CUSTOM_DEFAULTS, accent: "#ABC123" },
    };
    const preset = createInstaPreset("  Long run   look  ", design, {
      id: "p1",
      now: new Date("2026-12-24T12:00:00Z"),
    });
    expect(preset.name).toBe("Long run look");
    expect(
      createInstaPreset("   ", design, { id: "p2" }).name,
    ).toBe("My design");

    const parsed = parseInstaPresets(
      serializeInstaPresets([
        preset,
        { id: "bad", name: "", createdAt: "", design },
        { id: "p1", name: "Duplicate", createdAt: "", design },
      ]),
    );
    expect(parsed).toHaveLength(1);
    expect(parsed[0]?.design.custom.accent).toBe("#abc123");

    const second = createInstaPreset("Second", design, { id: "p3" });
    expect(addInstaPreset([preset], second).map((item) => item.id)).toEqual([
      "p3",
      "p1",
    ]);
  });
});
