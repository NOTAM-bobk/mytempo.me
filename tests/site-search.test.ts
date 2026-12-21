import { describe, expect, it } from "vitest";
import { SITE_PAGES, searchSite } from "@/lib/site-search";
import type {
  ActivitySummary,
  CalendarEventSummary,
} from "@/lib/intervals/types";

function activity(id: string, name: string, date: string, type = "Run"): ActivitySummary {
  return {
    id,
    name,
    startDateLocal: `${date}T07:00:00`,
    startDate: `${date}T12:00:00Z`,
    type,
    distanceMeters: 10_000,
    movingTimeSeconds: 3_000,
    elevationGainMeters: null,
    averageSpeedMps: 3.2,
    averageHeartRate: 150,
    averageWatts: null,
    trainingLoad: 50,
    limited: false,
  };
}

function event(
  id: string,
  name: string,
  date: string,
  patch: Partial<CalendarEventSummary> = {},
): CalendarEventSummary {
  return {
    id,
    name,
    startDateLocal: `${date}T07:30:00`,
    endDateLocal: null,
    category: "WORKOUT",
    type: "Ride",
    description: null,
    plannedTimeSeconds: 3600,
    plannedDistanceMeters: null,
    plannedLoad: 60,
    canEdit: true,
    ...patch,
  };
}

describe("searchSite", () => {
  const activities = [activity("a1", "Tempo Run", "2026-12-15")];
  const events = [event("e1", "Sweet Spot Intervals", "2026-12-17")];

  it("returns nothing for an empty query", () => {
    expect(searchSite(activities, events, "   ")).toEqual([]);
  });

  it("finds pages and tools across the site", () => {
    const settings = searchSite(activities, events, "settings");
    expect(settings[0]).toMatchObject({
      kind: "page",
      title: "Settings",
      href: "/settings",
    });

    const zones = searchSite(activities, events, "zones");
    expect(zones.map((result) => result.id)).toContain("settings-hr-zones");
    expect(zones.map((result) => result.id)).toContain("tool-zones");

    const insta = searchSite(activities, events, "instagram");
    expect(insta[0]).toMatchObject({
      kind: "page",
      title: "Insta post",
      href: "/tools?tool=insta",
      category: "Tool",
    });

    const groups = searchSite(activities, events, "mytempo group");
    expect(groups[0]).toMatchObject({
      kind: "page",
      href: "/messages?source=mytempo",
    });
  });

  it("still finds activities and events", () => {
    const tempo = searchSite(activities, events, "tempo");
    expect(tempo[0]).toMatchObject({ kind: "activity", id: "a1" });

    const sweet = searchSite(activities, events, "sweet spot");
    expect(sweet[0]).toMatchObject({ kind: "event", id: "e1" });

    const notes = searchSite(
      activities,
      [event("e2", "Trainer ride", "2026-12-18", { description: "Tempo blocks" })],
      "tempo blocks",
    );
    expect(notes[0]).toMatchObject({ kind: "event", id: "e2" });
  });

  it("ranks title matches before keyword matches", () => {
    const results = searchSite(activities, events, "heart");
    expect(results[0]).toMatchObject({
      kind: "page",
      title: "Heart rate zones",
    });
  });

  it("has unique page and tool ids", () => {
    const ids = SITE_PAGES.map((entry) => entry.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});
