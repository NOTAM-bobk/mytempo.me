import { z } from "zod";
import {
  GOOGLE_CALENDAR_ID_PATTERN,
  MAX_GOOGLE_OVERLAY_CALENDARS,
} from "@/lib/google/shared";
import { hrZoneSettingsSchema, sportHrZonesSchema } from "@/lib/hr-zones";
import { DEFAULT_CHAT_MASCOT_POSE, MASCOT_POSES } from "@/lib/mascot";

export const UNIT_SYSTEMS = ["metric", "imperial"] as const;
export const THEMES = ["system", "light", "dark"] as const;
export const ACCENTS = ["neutral", "papaya", "teal", "blue", "violet", "rose"] as const;
export const BACKGROUNDS = [
  "default",
  "sand",
  "sage",
  "sky",
  "lavender",
  "rose",
  "midnight",
  "forest",
  "dusk",
  "ember",
  "ocean",
  "graphite",
] as const;
export const CALENDAR_VIEWS = ["week", "month", "agenda"] as const;
/** Athlete mode trains and plans. Coach mode manages athletes and workouts. */
export const ACCOUNT_MODES = ["athlete", "coach"] as const;
export const NAV_ITEM_IDS = [
  "calendar",
  "activities",
  "fitness",
  // Legacy id kept only so older saved preferences stay valid. Recovery now
  // lives on Fitness & wellness and has no sidebar item.
  "recovery",
  "tools",
  "progress",
  "messages",
  "ai",
  "brain",
  "automation",
  "planning",
] as const;

export const preferencesSchema = z.object({
  units: z.enum(UNIT_SYSTEMS).nullable(),
  theme: z.enum(THEMES),
  accent: z.enum(ACCENTS).default("neutral"),
  background: z.enum(BACKGROUNDS).default("default"),
  firstDayOfWeek: z.union([z.literal(0), z.literal(1)]),
  defaultCalendarView: z.enum(CALENDAR_VIEWS).default("month"),
  accountMode: z.enum(ACCOUNT_MODES).default("athlete"),
  sidebarCollapsed: z.boolean().default(false),
  calendarShowActivities: z.boolean().default(true),
  calendarShowPlanned: z.boolean().default(true),
  calendarShowNotes: z.boolean().default(true),
  calendarShowMetrics: z.boolean().default(true),
  calendarShowTodoist: z.boolean().default(true),
  calendarShowGoogleTasks: z.boolean().default(true),
  calendarShowGoogleCalendar: z.boolean().default(true),
  /** Google calendars to overlay. null shows the chosen Google calendar. */
  googleCalendarOverlayIds: z
    .array(z.string().regex(GOOGLE_CALENDAR_ID_PATTERN))
    .max(MAX_GOOGLE_OVERLAY_CALENDARS)
    .transform((ids) => [...new Set(ids)])
    .nullable()
    .default(null),
  calendarInverted: z.boolean().default(false),
  offlineSnapshot: z.boolean().default(false),
  progressEnabled: z.boolean().default(false),
  progressInlineBadges: z.boolean().default(false),
  streakEnabled: z.boolean().default(true),
  notificationsEnabled: z.boolean().default(false),
  notifyActivities: z.boolean().default(true),
  notifyPlanned: z.boolean().default(true),
  notifyReminders: z.boolean().default(true),
  notifyNotes: z.boolean().default(true),
  hrZones: hrZoneSettingsSchema.nullable().default(null),
  sportHrZones: sportHrZonesSchema.default({}),
  chatMascotPose: z.enum(MASCOT_POSES).default(DEFAULT_CHAT_MASCOT_POSE),
  hiddenNavItems: z
    .array(z.enum(NAV_ITEM_IDS))
    .max(NAV_ITEM_IDS.length)
    .default([])
    .transform((items) => [...new Set(items)]),
});

export type Preferences = z.infer<typeof preferencesSchema>;
export type ThemePreference = Preferences["theme"];
export type AccentPreference = Preferences["accent"];
export type BackgroundPreference = Preferences["background"];
export type CalendarView = Preferences["defaultCalendarView"];
export type AccountMode = Preferences["accountMode"];
export type NavItemId = (typeof NAV_ITEM_IDS)[number];

/**
 * Partial preference update for tools that change account settings. Fields
 * have no defaults here, so a patch only contains the keys the caller sent.
 */
export const preferencesPatchSchema = z
  .object({
    units: z.enum(UNIT_SYSTEMS).nullable().optional(),
    theme: z.enum(THEMES).optional(),
    accent: z.enum(ACCENTS).optional(),
    background: z.enum(BACKGROUNDS).optional(),
    firstDayOfWeek: z.union([z.literal(0), z.literal(1)]).optional(),
    defaultCalendarView: z.enum(CALENDAR_VIEWS).optional(),
    accountMode: z.enum(ACCOUNT_MODES).optional(),
    sidebarCollapsed: z.boolean().optional(),
    calendarShowActivities: z.boolean().optional(),
    calendarShowPlanned: z.boolean().optional(),
    calendarShowNotes: z.boolean().optional(),
    calendarShowMetrics: z.boolean().optional(),
    calendarShowTodoist: z.boolean().optional(),
    calendarShowGoogleTasks: z.boolean().optional(),
    calendarShowGoogleCalendar: z.boolean().optional(),
    googleCalendarOverlayIds: z
      .array(z.string().regex(GOOGLE_CALENDAR_ID_PATTERN))
      .max(MAX_GOOGLE_OVERLAY_CALENDARS)
      .transform((ids) => [...new Set(ids)])
      .nullable()
      .optional(),
    offlineSnapshot: z.boolean().optional(),
    progressEnabled: z.boolean().optional(),
    progressInlineBadges: z.boolean().optional(),
    streakEnabled: z.boolean().optional(),
    hrZones: hrZoneSettingsSchema.nullable().optional(),
    sportHrZones: sportHrZonesSchema.optional(),
    chatMascotPose: z.enum(MASCOT_POSES).optional(),
    hiddenNavItems: z
      .array(z.enum(NAV_ITEM_IDS))
      .max(NAV_ITEM_IDS.length)
      .transform((items) => [...new Set(items)])
      .optional(),
  })
  .strict();
export type PreferencesPatch = z.infer<typeof preferencesPatchSchema>;

export function isNavItemId(value: unknown): value is NavItemId {
  return (
    typeof value === "string" &&
    (NAV_ITEM_IDS as readonly string[]).includes(value)
  );
}

export const PREFERENCES_STORAGE_KEY = "splitline:preferences:v2";

/** `units: null` means "follow the athlete's intervals.icu profile". */
export const DEFAULT_PREFERENCES: Preferences = {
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
  chatMascotPose: DEFAULT_CHAT_MASCOT_POSE,
  hiddenNavItems: [],
};

/**
 * A fresh, independent copy of the default preferences. Used by "Reset all
 * settings" so later edits to the returned object never touch the defaults.
 */
export function createDefaultPreferences(): Preferences {
  return JSON.parse(JSON.stringify(DEFAULT_PREFERENCES)) as Preferences;
}

/** Swatch colours shown in the accent picker. */
export const ACCENT_OPTIONS: readonly {
  value: AccentPreference;
  label: string;
  swatch: string;
}[] = [
  { value: "neutral", label: "Neutral", swatch: "#171717" },
  { value: "papaya", label: "Papaya", swatch: "#c9491b" },
  { value: "teal", label: "Teal", swatch: "#0f8578" },
  { value: "blue", label: "Blue", swatch: "#2f6fde" },
  { value: "violet", label: "Violet", swatch: "#6f52c9" },
  { value: "rose", label: "Rose", swatch: "#c23a70" },
];

/** Swatch colours shown in the background picker (light and dark tints). */
export const BACKGROUND_OPTIONS: readonly {
  value: BackgroundPreference;
  label: string;
  swatch: string;
  darkSwatch: string;
}[] = [
  { value: "default", label: "Default", swatch: "#ffffff", darkSwatch: "#0a0a0a" },
  { value: "sand", label: "Sand", swatch: "#eee3cf", darkSwatch: "#14110b" },
  { value: "sage", label: "Sage", swatch: "#dfe9df", darkSwatch: "#0a1410" },
  { value: "sky", label: "Sky", swatch: "#dfe9f4", darkSwatch: "#08121a" },
  { value: "lavender", label: "Lavender", swatch: "#e7e2f2", darkSwatch: "#100d18" },
  { value: "rose", label: "Rose", swatch: "#f3e2e5", darkSwatch: "#160d10" },
  { value: "midnight", label: "Midnight", swatch: "#e3e7f4", darkSwatch: "#0a1230" },
  { value: "forest", label: "Forest", swatch: "#e2ebdf", darkSwatch: "#07190f" },
  { value: "dusk", label: "Dusk", swatch: "#ece2f3", darkSwatch: "#1a0e26" },
  { value: "ember", label: "Ember", swatch: "#f2e4d8", darkSwatch: "#24130b" },
  { value: "ocean", label: "Ocean", swatch: "#dcebf0", darkSwatch: "#06202b" },
  { value: "graphite", label: "Graphite", swatch: "#e6e7e4", darkSwatch: "#15181c" },
];

export function parsePreferences(raw: string | null): Preferences {
  if (!raw) return { ...DEFAULT_PREFERENCES };

  try {
    const parsed = preferencesSchema.safeParse(JSON.parse(raw) as unknown);
    return parsed.success ? parsed.data : { ...DEFAULT_PREFERENCES };
  } catch {
    return { ...DEFAULT_PREFERENCES };
  }
}

export function resolveTheme(
  theme: ThemePreference,
  prefersDark: boolean,
): "light" | "dark" {
  if (theme === "system") return prefersDark ? "dark" : "light";
  return theme;
}

/**
 * Runs before first paint to set the theme and accent without a flash. This
 * is a fixed script with no user input; the root layout attaches the CSP
 * nonce to it.
 */
export function getThemeInitScript(): string {
  const key = JSON.stringify(PREFERENCES_STORAGE_KEY);
  const accents = JSON.stringify(ACCENTS);
  const backgrounds = JSON.stringify(BACKGROUNDS);
  return (
    "(function(){try{" +
    `var raw=window.localStorage.getItem(${key});` +
    "var p=raw?JSON.parse(raw):null;var t=p&&p.theme;" +
    'var dark=t==="dark"||(t!=="light"&&window.matchMedia("(prefers-color-scheme: dark)").matches);' +
    'var root=document.documentElement;root.setAttribute("data-theme",dark?"dark":"light");' +
    `var accents=${accents};var a=p&&p.accent;` +
    'root.setAttribute("data-accent",accents.includes(a)?a:"neutral");' +
    `var backgrounds=${backgrounds};var b=p&&p.background;` +
    'root.setAttribute("data-background",backgrounds.includes(b)?b:"default");' +
    "}catch(e){" +
    'var prefersDark=window.matchMedia&&window.matchMedia("(prefers-color-scheme: dark)").matches;' +
    'var fallback=document.documentElement;' +
    'fallback.setAttribute("data-theme",prefersDark?"dark":"light");' +
    'fallback.setAttribute("data-accent","neutral");' +
    'fallback.setAttribute("data-background","default");' +
    "}})();"
  );
}
