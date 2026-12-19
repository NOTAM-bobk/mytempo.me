import { describe, expect, it } from "vitest";
import {
  MAX_HEATMAP_ACTIVITIES,
  selectHeatmapActivities,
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
