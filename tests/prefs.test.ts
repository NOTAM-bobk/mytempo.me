import { describe, expect, it } from "vitest";
import { mergeSyncedSettings } from "@/lib/account/local";
import { getNavUnavailableReason, isNavItemHidden } from "@/lib/nav";
import {
  DEFAULT_PREFERENCES,
  NAV_ITEM_IDS,
  PREFERENCES_STORAGE_KEY,
  createDefaultPreferences,
  getThemeInitScript,
  parsePreferences,
  preferencesPatchSchema,
  resolveTheme,
} from "@/lib/prefs";

describe("preferences", () => {
  it("returns defaults when nothing is stored", () => {
    expect(parsePreferences(null)).toEqual(DEFAULT_PREFERENCES);
    expect(parsePreferences("")).toEqual(DEFAULT_PREFERENCES);
    expect(DEFAULT_PREFERENCES).toEqual({
      units: null,
      theme: "system",
      accent: "neutral",
      background: "default",
      firstDayOfWeek: 1,
      defaultCalendarView: "month",
      accountMode: "athlete",
      sidebarCollapsed: false,
      calendarShowActivities: true,
      calendarShowPlanned: true,
      calendarShowNotes: true,
      calendarShowMetrics: true,
      calendarShowTodoist: true,
      calendarShowGoogleTasks: true,
      calendarShowGoogleCalendar: true,
      googleCalendarOverlayIds: null,
      calendarInverted: false,
      offlineSnapshot: false,
      progressEnabled: false,
      progressInlineBadges: false,
      streakEnabled: true,
      notificationsEnabled: false,
      notifyActivities: true,
      notifyPlanned: true,
      notifyReminders: true,
      notifyNotes: true,
      hrZones: null,
      sportHrZones: {},
      chatMascotPose: "think",
      hiddenNavItems: [],
    });
  });

  it("parses valid stored preferences", () => {
    const stored = JSON.stringify({
      units: "imperial",
      theme: "dark",
      accent: "teal",
      background: "sage",
      firstDayOfWeek: 0,
      defaultCalendarView: "week",
      sidebarCollapsed: true,
      calendarShowActivities: false,
      calendarShowPlanned: true,
      calendarShowNotes: false,
      calendarShowMetrics: false,
      calendarShowTodoist: true,
      googleCalendarOverlayIds: ["team@example.com", "team@example.com"],
      calendarInverted: true,
      offlineSnapshot: true,
      progressEnabled: false,
      progressInlineBadges: true,
      streakEnabled: false,
      notificationsEnabled: true,
      notifyActivities: false,
      notifyPlanned: false,
      notifyReminders: true,
      notifyNotes: true,
      hrZones: { maxHr: 190, restingHr: 50, upper: [114, 133, 152, 171] },
      sportHrZones: {
        run: { maxHr: 192, restingHr: 48, upper: [116, 134, 154, 173] },
      },
      hiddenNavItems: ["tools", "ai", "tools"],
    });
    expect(parsePreferences(stored)).toEqual({
      units: "imperial",
      theme: "dark",
      accent: "teal",
      background: "sage",
      firstDayOfWeek: 0,
      defaultCalendarView: "week",
      accountMode: "athlete",
      sidebarCollapsed: true,
      calendarShowActivities: false,
      calendarShowPlanned: true,
      calendarShowNotes: false,
      calendarShowMetrics: false,
      calendarShowTodoist: true,
      calendarShowGoogleTasks: true,
      calendarShowGoogleCalendar: true,
      googleCalendarOverlayIds: ["team@example.com"],
      calendarInverted: true,
      offlineSnapshot: true,
      progressEnabled: false,
      progressInlineBadges: true,
      streakEnabled: false,
      notificationsEnabled: true,
      notifyActivities: false,
      notifyPlanned: false,
      notifyReminders: true,
      notifyNotes: true,
      hrZones: { maxHr: 190, restingHr: 50, upper: [114, 133, 152, 171] },
      sportHrZones: {
        run: { maxHr: 192, restingHr: 48, upper: [116, 134, 154, 173] },
      },
      chatMascotPose: "think",
      hiddenNavItems: ["tools", "ai"],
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
      accent: "neutral",
      background: "default",
      firstDayOfWeek: 0,
      defaultCalendarView: "month",
      accountMode: "athlete",
      sidebarCollapsed: false,
      calendarShowActivities: true,
      calendarShowPlanned: true,
      calendarShowNotes: true,
      calendarShowMetrics: true,
      calendarShowTodoist: true,
      calendarShowGoogleTasks: true,
      calendarShowGoogleCalendar: true,
      googleCalendarOverlayIds: null,
      calendarInverted: false,
      offlineSnapshot: false,
      progressEnabled: false,
      progressInlineBadges: false,
      streakEnabled: true,
      notificationsEnabled: false,
      notifyActivities: true,
      notifyPlanned: true,
      notifyReminders: true,
      notifyNotes: true,
      hrZones: null,
      sportHrZones: {},
      chatMascotPose: "think",
      hiddenNavItems: [],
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
    expect(
      parsePreferences(JSON.stringify({ hiddenNavItems: ["calendar", "bogus"] })),
    ).toEqual(DEFAULT_PREFERENCES);
  });

  it("keeps this device's account mode when server settings load", () => {
    const server = {
      ...DEFAULT_PREFERENCES,
      theme: "dark" as const,
      accountMode: "athlete" as const,
    };
    const local = JSON.stringify({
      ...DEFAULT_PREFERENCES,
      accountMode: "coach",
    });
    const merged = mergeSyncedSettings(server, local);
    expect(merged.theme).toBe("dark");
    expect(merged.accountMode).toBe("coach");
    expect(mergeSyncedSettings(server, null).accountMode).toBe("athlete");
  });

  it("validates partial preference patches for account tools", () => {
    expect(NAV_ITEM_IDS).toEqual([
      "calendar",
      "activities",
      "fitness",
      "recovery",
      "tools",
      "progress",
      "messages",
      "ai",
      "brain",
      "automation",
      "planning",
    ]);
    const parsed = preferencesPatchSchema.safeParse({
      theme: "dark",
      hiddenNavItems: ["tools", "planning", "tools"],
    });
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data).toEqual({
        theme: "dark",
        hiddenNavItems: ["tools", "planning"],
      });
    }
    expect(preferencesPatchSchema.safeParse({}).success).toBe(true);
    expect(
      preferencesPatchSchema.safeParse({ hiddenNavItems: ["bogus"] }).success,
    ).toBe(false);
    expect(
      preferencesPatchSchema.safeParse({ theme: "neon" }).success,
    ).toBe(false);
    expect(
      preferencesPatchSchema.safeParse({ background: "sage" }).success,
    ).toBe(true);
    expect(
      preferencesPatchSchema.safeParse({ background: "neon" }).success,
    ).toBe(false);
    expect(
      getNavUnavailableReason(
        "brain",
        {
          intervals: false,
          garmin: false,
          strava: false,
          garminMcp: false,

          todoist: false,
          googleTasks: false,
          googleCalendar: false,
          ai: false,
        },
        DEFAULT_PREFERENCES,
      ),
    ).toBeNull();
  });

  it("reports hidden and unavailable navigation items", () => {
    const preferences = {
      ...DEFAULT_PREFERENCES,
      hiddenNavItems: ["tools" as const],
    };
    expect(isNavItemHidden(preferences, "tools")).toBe(true);
    expect(isNavItemHidden(preferences, "calendar")).toBe(false);
    const providers = {
      intervals: false,
      garmin: false,
      strava: false,
      garminMcp: false,

      todoist: false,
      googleTasks: false,
      googleCalendar: false,
      ai: false,
    };
    expect(getNavUnavailableReason("calendar", providers, preferences)).toMatch(
      /intervals\.icu/,
    );
    expect(getNavUnavailableReason("fitness", providers, preferences)).toMatch(
      /Garmin/,
    );
    expect(
      getNavUnavailableReason(
        "fitness",
        { intervals: false, garmin: true, strava: false, garminMcp: false,
 todoist: false, googleTasks: false, googleCalendar: false, ai: false },
        preferences,
      ),
    ).toBeNull();
    expect(getNavUnavailableReason("ai", providers, preferences)).toBeNull();
    // Tools work without a connection (calculators and uploaded activity files).
    expect(getNavUnavailableReason("tools", providers, preferences)).toBeNull();
    expect(
      getNavUnavailableReason(
        "progress",
        { intervals: true, garmin: false, strava: false, garminMcp: false,
 todoist: false, googleTasks: false, googleCalendar: false, ai: false },
        { progressEnabled: false },
      ),
    ).toMatch(/Progress & Achievements/);
    expect(
      getNavUnavailableReason(
        "progress",
        { intervals: true, garmin: false, strava: false, garminMcp: false,
 todoist: false, googleTasks: false, googleCalendar: false, ai: false },
        { progressEnabled: true },
      ),
    ).toBeNull();
  });

  it("returns a fresh object so callers cannot mutate the defaults", () => {
    const first = parsePreferences(null);
    first.theme = "dark";
    expect(parsePreferences(null).theme).toBe("system");
    expect(DEFAULT_PREFERENCES.theme).toBe("system");
  });

  it("creates a fresh deep copy of the defaults for resetting settings", () => {
    const first = createDefaultPreferences();
    const second = createDefaultPreferences();
    expect(first).toEqual(DEFAULT_PREFERENCES);
    expect(first).not.toBe(DEFAULT_PREFERENCES);
    expect(first).not.toBe(second);

    // A saved sport zone set gives the copy nested objects to edit.
    const custom = parsePreferences(
      JSON.stringify({
        ...DEFAULT_PREFERENCES,
        sportHrZones: {
          run: { maxHr: 190, restingHr: 50, upper: [114, 133, 152, 171] },
        },
      }),
    );
    first.theme = "dark";
    first.hiddenNavItems.push("automation");
    first.sportHrZones = custom.sportHrZones;
    first.sportHrZones.run!.upper.push(200);

    expect(DEFAULT_PREFERENCES.theme).toBe("system");
    expect(DEFAULT_PREFERENCES.hiddenNavItems).toEqual([]);
    expect(DEFAULT_PREFERENCES.sportHrZones).toEqual({});
    expect(second.theme).toBe("system");
    expect(second.hiddenNavItems).toEqual([]);
    expect(second.sportHrZones).toEqual({});
    // A reset copy round-trips through the parser unchanged.
    expect(
      parsePreferences(JSON.stringify(createDefaultPreferences())),
    ).toEqual(DEFAULT_PREFERENCES);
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
    expect(script).toContain("data-background");
    expect(script).toContain("lavender");
    expect(script).toContain("papaya");
    expect(script).toContain("neutral");
    expect(script).not.toContain("apiKey");
    expect(script).not.toContain("<");
    expect(script).not.toContain(">");
  });
});
