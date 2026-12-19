import { describe, expect, it } from "vitest";
import {
  getScreenToolIds,
  hasVisibleTopBarTools,
  isIntervalsOnlyTool,
  TOP_BAR_TOOL_IDS,
} from "@/lib/top-bar-tools";

describe("getScreenToolIds", () => {
  it("returns the extra tools for each screen", () => {
    expect(getScreenToolIds("/activities")).toEqual([
      "splits",
      "convert",
      "predictor",
    ]);
    expect(getScreenToolIds("/fitness")).toEqual([
      "predictor",
      "splits",
      "convert",
      "form",
      "zones",
      "stamina",
      "age",
    ]);
    expect(getScreenToolIds("/insights")).toEqual(["form", "stamina", "age"]);
    expect(getScreenToolIds("/planning")).toEqual(["ai"]);
    expect(getScreenToolIds("/ai")).toEqual(["plan"]);
  });

  it("matches detail routes, trailing slashes, and ignores queries", () => {
    expect(getScreenToolIds("/activities/m2-long-ride")).toEqual([
      "splits",
      "convert",
      "predictor",
    ]);
    expect(getScreenToolIds("/calendar/")).toEqual([]);
    expect(getScreenToolIds("/fitness?range=3m")).toEqual(
      getScreenToolIds("/fitness"),
    );
  });

  it("returns no tools on screens without extra tools", () => {
    expect(getScreenToolIds("/calendar")).toEqual([]);
    expect(getScreenToolIds("/tools")).toEqual([]);
    expect(getScreenToolIds("/settings")).toEqual([]);
    expect(getScreenToolIds("/")).toEqual([]);
    expect(getScreenToolIds("/activity-archive")).toEqual([]);
  });

  it("uses known tool ids only", () => {
    const known = new Set<string>(TOP_BAR_TOOL_IDS);
    for (const path of ["/calendar", "/activities", "/fitness", "/insights"]) {
      for (const id of getScreenToolIds(path)) expect(known.has(id)).toBe(true);
    }
  });
});

describe("hasVisibleTopBarTools", () => {
  it("keeps plan and AI tools when intervals.icu is not connected", () => {
    expect(hasVisibleTopBarTools("/planning", false)).toBe(true);
    expect(hasVisibleTopBarTools("/ai", false)).toBe(true);
  });

  it("hides generic tools on the calendar, which fills the top bar with its own actions", () => {
    expect(hasVisibleTopBarTools("/calendar", false)).toBe(false);
    expect(hasVisibleTopBarTools("/calendar", true)).toBe(false);
  });

  it("hides tool groups that need intervals.icu when disconnected", () => {
    expect(hasVisibleTopBarTools("/activities", false)).toBe(false);
    expect(hasVisibleTopBarTools("/fitness", false)).toBe(false);
    expect(hasVisibleTopBarTools("/insights", false)).toBe(false);
  });

  it("shows tools on mapped screens when connected and hides them elsewhere", () => {
    expect(hasVisibleTopBarTools("/fitness", true)).toBe(true);
    expect(hasVisibleTopBarTools("/activities", true)).toBe(true);
    expect(hasVisibleTopBarTools("/settings", true)).toBe(false);
    expect(hasVisibleTopBarTools("/tools", true)).toBe(false);
  });
});

describe("isIntervalsOnlyTool", () => {
  it("marks calculators as intervals-only and plan/AI as always available", () => {
    expect(isIntervalsOnlyTool("plan")).toBe(false);
    expect(isIntervalsOnlyTool("ai")).toBe(false);
    expect(isIntervalsOnlyTool("predictor")).toBe(true);
    expect(isIntervalsOnlyTool("age")).toBe(true);
  });
});
