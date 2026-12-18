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
      firstDayOfWeek: 1,
      defaultCalendarView: "week",
    });
  });

  it("parses valid stored preferences", () => {
    const stored = JSON.stringify({
      units: "imperial",
      theme: "dark",
      firstDayOfWeek: 0,
      defaultCalendarView: "month",
    });
    expect(parsePreferences(stored)).toEqual({
      units: "imperial",
      theme: "dark",
      firstDayOfWeek: 0,
      defaultCalendarView: "month",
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
    expect(script).not.toContain("apiKey");
    expect(script).not.toContain("<");
    expect(script).not.toContain(">");
  });
});
