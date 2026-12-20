import { z } from "zod";
import { hrZoneSettingsSchema } from "@/lib/hr-zones";

export const UNIT_SYSTEMS = ["metric", "imperial"] as const;
export const THEMES = ["system", "light", "dark"] as const;
export const ACCENTS = ["papaya", "teal", "blue", "violet", "rose"] as const;
export const CALENDAR_VIEWS = ["week", "month", "agenda"] as const;

export const preferencesSchema = z.object({
  units: z.enum(UNIT_SYSTEMS).nullable(),
  theme: z.enum(THEMES),
  accent: z.enum(ACCENTS).default("papaya"),
  firstDayOfWeek: z.union([z.literal(0), z.literal(1)]),
  defaultCalendarView: z.enum(CALENDAR_VIEWS).default("month"),
  sidebarCollapsed: z.boolean().default(false),
  calendarShowActivities: z.boolean().default(true),
  calendarShowPlanned: z.boolean().default(true),
  calendarShowNotes: z.boolean().default(true),
  calendarShowMetrics: z.boolean().default(true),
  offlineSnapshot: z.boolean().default(false),
  progressEnabled: z.boolean().default(true),
  progressInlineBadges: z.boolean().default(false),
  notificationsEnabled: z.boolean().default(false),
  notifyActivities: z.boolean().default(true),
  notifyPlanned: z.boolean().default(true),
  notifyReminders: z.boolean().default(true),
  notifyNotes: z.boolean().default(true),
  hrZones: hrZoneSettingsSchema.nullable().default(null),
});

export type Preferences = z.infer<typeof preferencesSchema>;
export type ThemePreference = Preferences["theme"];
export type AccentPreference = Preferences["accent"];
export type CalendarView = Preferences["defaultCalendarView"];

export const PREFERENCES_STORAGE_KEY = "splitline:preferences:v2";

/** `units: null` means "follow the athlete's intervals.icu profile". */
export const DEFAULT_PREFERENCES: Preferences = {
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
  offlineSnapshot: false,
  progressEnabled: true,
  progressInlineBadges: false,
  notificationsEnabled: false,
  notifyActivities: true,
  notifyPlanned: true,
  notifyReminders: true,
  notifyNotes: true,
  hrZones: null,
};

/** Swatch colours shown in the accent picker. */
export const ACCENT_OPTIONS: readonly {
  value: AccentPreference;
  label: string;
  swatch: string;
}[] = [
  { value: "papaya", label: "Papaya", swatch: "#c9491b" },
  { value: "teal", label: "Teal", swatch: "#0f8578" },
  { value: "blue", label: "Blue", swatch: "#2f6fde" },
  { value: "violet", label: "Violet", swatch: "#6f52c9" },
  { value: "rose", label: "Rose", swatch: "#c23a70" },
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
  return (
    "(function(){try{" +
    `var raw=window.localStorage.getItem(${key});` +
    "var p=raw?JSON.parse(raw):null;var t=p&&p.theme;" +
    'var dark=t==="dark"||(t!=="light"&&window.matchMedia("(prefers-color-scheme: dark)").matches);' +
    'var root=document.documentElement;root.setAttribute("data-theme",dark?"dark":"light");' +
    `var accents=${accents};var a=p&&p.accent;` +
    'root.setAttribute("data-accent",accents.includes(a)?a:"papaya");' +
    "}catch(e){" +
    'var prefersDark=window.matchMedia&&window.matchMedia("(prefers-color-scheme: dark)").matches;' +
    'var fallback=document.documentElement;' +
    'fallback.setAttribute("data-theme",prefersDark?"dark":"light");' +
    'fallback.setAttribute("data-accent","papaya");' +
    "}})();"
  );
}
