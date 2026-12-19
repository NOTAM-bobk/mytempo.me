import { describe, expect, it } from "vitest";
import {
  HEATMAP_OLDER_STEP_DAYS,
  MAX_HEATMAP_ACTIVITIES,
  olderHeatmapStart,
  selectHeatmapActivities,
  selectHeatmapActivitiesWithOlder,
} from "@/lib/activity-heatmap";
import type { ActivitySummary } from "@/lib/intervals/types";

function activity(
  id: string,
  date: string,
  patch: Partial<ActivitySummary> = {},
): ActivitySummary {
  return {
    id,
    name: `Activity ${id}`,
    startDateLocal: `${date}T07:00:00`,
    startDate: `${date}T12:00:00Z`,
    type: "Run",
    distanceMeters: 10_000,
    movingTimeSeconds: 3_000,
    elevationGainMeters: null,
    averageSpeedMps: 3.2,
    averageHeartRate: 150,
    averageWatts: null,
    trainingLoad: 50,
    limited: false,
    ...patch,
  };
}

describe("selectHeatmapActivities", () => {
  it("keeps mapped sports inside the visible window and skips stubs and strength", () => {
    const activities = [
      activity("run", "2026-12-15"),
      activity("ride", "2026-12-10", { type: "Ride" }),
      activity("swim", "2026-12-12", { type: "Swim" }),
      activity("stub", "2026-12-14", { limited: true }),
      activity("lift", "2026-12-13", { type: "WeightTraining" }),
      activity("before", "2026-11-30"),
      activity("after", "2026-12-31"),
    ];
    const selected = selectHeatmapActivities(
      activities,
      "2026-12-01",
      "2026-12-20",
    );
    expect(selected.map((item) => item.id)).toEqual(["run", "swim", "ride"]);
    expect(selectHeatmapActivities(activities, "2026-12-15", "2026-12-15").map(
      (item) => item.id,
    )).toEqual(["run"]);
  });

  it("caps the list at the newest activities", () => {
    const activities = Array.from({ length: 45 }, (_, index) => {
      const day = String(2 + (index % 28)).padStart(2, "0");
      const month = index < 28 ? "11" : "12";
      return activity(`a${String(index).padStart(2, "0")}`, `2026-${month}-${day}`);
    });
    const selected = selectHeatmapActivities(
      activities,
      "2026-11-01",
      "2026-12-31",
    );
    expect(selected).toHaveLength(MAX_HEATMAP_ACTIVITIES);
    const starts = selected.map((item) => item.startDateLocal ?? "");
    const sorted = [...starts].sort().reverse();
    expect(starts).toEqual(sorted);
  });

  it("does not mutate the input array", () => {
    const activities = [
      activity("old", "2026-12-02"),
      activity("new", "2026-12-15"),
    ];
    const snapshot = activities.map((item) => item.id);
    selectHeatmapActivities(activities, "2026-12-01", "2026-12-20");
    expect(activities.map((item) => item.id)).toEqual(snapshot);
  });
});

describe("olderHeatmapStart", () => {
  it("steps back 30 days by default", () => {
    expect(HEATMAP_OLDER_STEP_DAYS).toBe(30);
    expect(olderHeatmapStart("2026-12-01")).toBe("2026-11-01");
    expect(olderHeatmapStart("2026-03-15")).toBe("2026-02-13");
  });

  it("clamps to the earliest allowed date", () => {
    expect(olderHeatmapStart("2000-01-15")).toBe("2000-01-01");
    expect(olderHeatmapStart("2026-12-01", 0)).toBe("2026-11-30");
  });
});

describe("selectHeatmapActivitiesWithOlder", () => {
  it("keeps older routes even when the visible period reaches the cap", () => {
    const current = Array.from({ length: 45 }, (_, index) =>
      activity(
        `c${String(index).padStart(2, "0")}`,
        `2026-12-${String(1 + (index % 20)).padStart(2, "0")}`,
      ),
    );
    const older = [
      activity("o1", "2026-11-20"),
      activity("o2", "2026-11-05"),
      activity("o3", "2026-10-20"),
    ];
    expect(
      selectHeatmapActivitiesWithOlder(
        current,
        "2026-12-01",
        "2026-12-20",
        null,
      ),
    ).toHaveLength(MAX_HEATMAP_ACTIVITIES);

    const withOlder = selectHeatmapActivitiesWithOlder(
      [...current, ...older],
      "2026-12-01",
      "2026-12-20",
      "2026-10-15",
    );
    expect(withOlder).toHaveLength(MAX_HEATMAP_ACTIVITIES + 3);
    expect(withOlder.map((item) => item.id)).toContain("o3");
    const stamps = withOlder.map((item) => item.startDateLocal ?? "");
    expect(stamps).toEqual([...stamps].sort().reverse());
  });

  it("caps each 30-day older window separately", () => {
    const november = Array.from({ length: 50 }, (_, index) =>
      activity(
        `n${String(index).padStart(2, "0")}`,
        `2026-11-${String(1 + (index % 30)).padStart(2, "0")}`,
      ),
    );
    const october = Array.from({ length: 5 }, (_, index) =>
      activity(`o${index}`, `2026-10-${String(20 + index)}`),
    );
    const withOlder = selectHeatmapActivitiesWithOlder(
      [...november, ...october],
      "2026-12-01",
      "2026-12-07",
      "2026-10-15",
    );
    expect(withOlder).toHaveLength(45);
    expect(withOlder.filter((item) => item.id.startsWith("n"))).toHaveLength(
      MAX_HEATMAP_ACTIVITIES,
    );
    expect(withOlder.filter((item) => item.id.startsWith("o"))).toHaveLength(5);
  });
});
