import { describe, expect, it } from "vitest";
import {
  DEFAULT_CALENDAR_STATE,
  parseCalendarState,
} from "@/lib/calendar-state";

describe("calendar state", () => {
  it("returns defaults when nothing is saved", () => {
    expect(parseCalendarState(null)).toEqual(DEFAULT_CALENDAR_STATE);
    expect(parseCalendarState("{not json")).toEqual(DEFAULT_CALENDAR_STATE);
  });

  it("keeps the saved month, view, and screen mode", () => {
    expect(
      parseCalendarState(
        JSON.stringify({
          anchor: "2027-03-14",
          view: "agenda",
          screenMode: "map",
        }),
      ),
    ).toEqual({ anchor: "2027-03-14", view: "agenda", screenMode: "map" });
  });

  it("falls back for bad fields without losing good ones", () => {
    expect(
      parseCalendarState(
        JSON.stringify({
          anchor: "2027-02-31",
          view: "agenda",
          screenMode: "map",
        }),
      ),
    ).toEqual({ anchor: null, view: "agenda", screenMode: "map" });
    expect(
      parseCalendarState(
        JSON.stringify({
          anchor: "2027-03-14",
          view: "year",
          screenMode: "grid",
        }),
      ),
    ).toEqual({ anchor: "2027-03-14", view: null, screenMode: "calendar" });
  });

  it("returns a fresh object so callers cannot change the defaults", () => {
    const first = parseCalendarState(null);
    first.anchor = "2027-03-14";
    expect(DEFAULT_CALENDAR_STATE.anchor).toBeNull();
  });
});
