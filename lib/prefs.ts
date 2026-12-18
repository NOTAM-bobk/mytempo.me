import { z } from "zod";

export const UNIT_SYSTEMS = ["metric", "imperial"] as const;
export const THEMES = ["system", "light", "dark"] as const;
export const CALENDAR_VIEWS = ["week", "month", "agenda"] as const;

export const preferencesSchema = z.object({
  units: z.enum(UNIT_SYSTEMS).nullable(),
  theme: z.enum(THEMES),
  firstDayOfWeek: z.union([z.literal(0), z.literal(1)]),
  defaultCalendarView: z.enum(CALENDAR_VIEWS),
});

export type Preferences = z.infer<typeof preferencesSchema>;
export type ThemePreference = Preferences["theme"];
export type CalendarView = Preferences["defaultCalendarView"];

export const PREFERENCES_STORAGE_KEY = "splitline:preferences:v1";

/** `units: null` means "follow the athlete's intervals.icu profile". */
export const DEFAULT_PREFERENCES: Preferences = {
  units: null,
  theme: "system",
  firstDayOfWeek: 1,
  defaultCalendarView: "week",
};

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
 * Runs before first paint to set the theme without a flash. This is a fixed
 * script with no user input; the root layout attaches the CSP nonce to it.
 */
export function getThemeInitScript(): string {
  const key = JSON.stringify(PREFERENCES_STORAGE_KEY);
  return (
    "(function(){try{" +
    `var raw=window.localStorage.getItem(${key});` +
    "var p=raw?JSON.parse(raw):null;var t=p&&p.theme;" +
    'var dark=t==="dark"||(t!=="light"&&window.matchMedia("(prefers-color-scheme: dark)").matches);' +
    'var root=document.documentElement;root.setAttribute("data-theme",dark?"dark":"light");' +
    "}catch(e){" +
    'var prefersDark=window.matchMedia&&window.matchMedia("(prefers-color-scheme: dark)").matches;' +
    'document.documentElement.setAttribute("data-theme",prefersDark?"dark":"light");' +
    "}})();"
  );
}
