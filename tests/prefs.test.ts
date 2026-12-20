import { describe, expect, it } from "vitest";
import {
  DEFAULT_PREFERENCES,
  PREFERENCES_STORAGE_KEY,
  getThemeInitScript,
  parsePreferences,
  resolveTheme,
} from "@/lib/prefs";

describe("preferences", () => {
  it("returns defaults when nothing is stored", () => {
    expect(parsePreferences(null)).toEqual(DEFAULT_PREFERENCES);
    expect(parsePreferences("")).toEqual(DEFAULT_PREFERENCES);
    expect(DEFAULT_PREFERENCES).toEqual({
      units: null,
      theme: "system",
      accent: "papaya",
      firstDayOfWeek: 1,
      defaultCalendarView: "month",
      sidebarCollapsed: false,
      calendarShowActivities: true,
      calendarShowPlanned: true,
      calendarShowNotes: true,
      calendarShowMetrics: true,
      calendarInverted: false,
      offlineSnapshot: false,
      progressEnabled: true,
      progressInlineBadges: false,
    });
  });

  it("parses valid stored preferences", () => {
    const stored = JSON.stringify({
      units: "imperial",
      theme: "dark",
      accent: "teal",
      firstDayOfWeek: 0,
      defaultCalendarView: "week",
      sidebarCollapsed: true,
      calendarShowActivities: false,
      calendarShowPlanned: true,
      calendarShowNotes: false,
      calendarShowMetrics: false,
      calendarInverted: true,
      offlineSnapshot: true,
      progressEnabled: false,
      progressInlineBadges: true,
    });
    expect(parsePreferences(stored)).toEqual({
      units: "imperial",
      theme: "dark",
      accent: "teal",
      firstDayOfWeek: 0,
      defaultCalendarView: "week",
      sidebarCollapsed: true,
      calendarShowActivities: false,
      calendarShowPlanned: true,
      calendarShowNotes: false,
      calendarShowMetrics: false,
      calendarInverted: true,
      offlineSnapshot: true,
      progressEnabled: false,
      progressInlineBadges: true,
    });
  });

  it("fills new fields for older stored preferences", () => {
    const stored = JSON.stringify({
      units: null,
      theme: "dark",
      firstDayOfWeek: 0,
    });
    expect(parsePreferences(stored)).toEqual({
      units: null,
      theme: "dark",
      accent: "papaya",
      firstDayOfWeek: 0,
      defaultCalendarView: "month",
      sidebarCollapsed: false,
      calendarShowActivities: true,
      calendarShowPlanned: true,
      calendarShowNotes: true,
      calendarShowMetrics: true,
      calendarInverted: false,
      offlineSnapshot: false,
      progressEnabled: true,
      progressInlineBadges: false,
    });
  });

  it("falls back to defaults for invalid JSON or invalid fields", () => {
    expect(parsePreferences("{not json")).toEqual(DEFAULT_PREFERENCES);
    expect(parsePreferences(JSON.stringify({ theme: "neon" }))).toEqual(
      DEFAULT_PREFERENCES,
    );
    expect(
      parsePreferences(
        JSON.stringify({
          units: "furlongs",
          theme: "dark",
          firstDayOfWeek: 3,
          defaultCalendarView: "year",
        }),
      ),
    ).toEqual(DEFAULT_PREFERENCES);
    expect(
      parsePreferences(JSON.stringify({ accent: "neon", theme: "dark" })),
    ).toEqual(DEFAULT_PREFERENCES);
  });

  it("returns a fresh object so callers cannot mutate the defaults", () => {
    const first = parsePreferences(null);
    first.theme = "dark";
    expect(parsePreferences(null).theme).toBe("system");
    expect(DEFAULT_PREFERENCES.theme).toBe("system");
  });

  it("resolves system, light, and dark themes", () => {
    expect(resolveTheme("system", true)).toBe("dark");
    expect(resolveTheme("system", false)).toBe("light");
    expect(resolveTheme("dark", false)).toBe("dark");
    expect(resolveTheme("light", true)).toBe("light");
  });

  it("theme script reads only the fixed preference key and has no user input", () => {
    const script = getThemeInitScript();
    expect(script).toContain(JSON.stringify(PREFERENCES_STORAGE_KEY));
    expect(script).toContain("prefers-color-scheme: dark");
    expect(script).toContain("data-accent");
    expect(script).toContain("papaya");
    expect(script).not.toContain("apiKey");
    expect(script).not.toContain("<");
    expect(script).not.toContain(">");
  });
});
