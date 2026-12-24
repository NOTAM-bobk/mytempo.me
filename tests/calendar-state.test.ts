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

  it("keeps the saved month and view", () => {
    expect(
      parseCalendarState(
        JSON.stringify({
          anchor: "2027-03-14",
          view: "agenda",
        }),
      ),
    ).toEqual({ anchor: "2027-03-14", view: "agenda" });
  });

  it("drops the old map screen mode and keeps good fields", () => {
    expect(
      parseCalendarState(
        JSON.stringify({
          anchor: "2027-03-14",
          view: "agenda",
          screenMode: "map",
        }),
      ),
    ).toEqual({ anchor: "2027-03-14", view: "agenda" });
  });

  it("falls back for bad fields without losing good ones", () => {
    expect(
      parseCalendarState(
        JSON.stringify({
          anchor: "2027-02-31",
          view: "agenda",
        }),
      ),
    ).toEqual({ anchor: null, view: "agenda" });
    expect(
      parseCalendarState(
        JSON.stringify({
          anchor: "2027-03-14",
          view: "year",
        }),
      ),
    ).toEqual({ anchor: "2027-03-14", view: null });
  });

  it("returns a fresh object so callers cannot change the defaults", () => {
    const first = parseCalendarState(null);
    first.anchor = "2027-03-14";
    expect(DEFAULT_CALENDAR_STATE.anchor).toBeNull();
  });
});
