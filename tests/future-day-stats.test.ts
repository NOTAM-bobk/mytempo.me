import { describe, expect, it } from "vitest";
import {
  isFutureDateKey,
  withoutFutureDayMetrics,
} from "@/hooks/use-calendar-data";

const TODAY = "2026-12-22";

describe("future calendar day stats", () => {
  it("treats only dates after today as future, and unknown today as not future", () => {
    expect(isFutureDateKey("2026-12-21", TODAY)).toBe(false);
    expect(isFutureDateKey("2026-12-22", TODAY)).toBe(false);
    expect(isFutureDateKey("2026-12-23", TODAY)).toBe(true);
    expect(isFutureDateKey("2026-12-23", null)).toBe(false);
  });

  it("drops metrics for future dates and keeps past and today", () => {
    const metrics = new Map<string, { ctl: number }>([
      ["2026-12-21", { ctl: 41 }],
      ["2026-12-22", { ctl: 42 }],
      ["2026-12-23", { ctl: 43 }],
      ["2026-12-24", { ctl: 44 }],
    ]);

    const shown = withoutFutureDayMetrics(metrics, TODAY);

    expect([...shown.keys()]).toEqual(["2026-12-21", "2026-12-22"]);
    expect(shown.get("2026-12-22")).toEqual({ ctl: 42 });
  });

  it("keeps all metrics while today is still unknown", () => {
    const metrics = new Map<string, number>([
      ["2026-12-22", 1],
      ["2026-12-23", 2],
    ]);

    expect([...withoutFutureDayMetrics(metrics, null).keys()]).toEqual([
      "2026-12-22",
      "2026-12-23",
    ]);
  });
});
