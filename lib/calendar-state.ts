import { z } from "zod";
import { isValidDateKey, type DateKey } from "@/lib/date-keys";
import { CALENDAR_VIEWS, type CalendarView } from "@/lib/prefs";

export const CALENDAR_SCREEN_MODES = ["calendar", "map"] as const;
export type CalendarScreenMode = (typeof CALENDAR_SCREEN_MODES)[number];

export const CALENDAR_STATE_STORAGE_KEY = "splitline:calendar-state:v1";

export type CalendarState = {
  /** Saved anchor day. Null falls back to today. */
  anchor: DateKey | null;
  /** Saved view. Null falls back to the default calendar view setting. */
  view: CalendarView | null;
  screenMode: CalendarScreenMode;
};

export const DEFAULT_CALENDAR_STATE: CalendarState = {
  anchor: null,
  view: null,
  screenMode: "calendar",
};

const storedSchema = z.object({
  anchor: z.string().nullable().catch(null).default(null),
  view: z.enum(CALENDAR_VIEWS).nullable().catch(null).default(null),
  screenMode: z.enum(CALENDAR_SCREEN_MODES).catch("calendar").default("calendar"),
});

/**
 * Parse saved calendar navigation state. Bad or outdated fields fall back to
 * the defaults so the calendar always opens.
 */
export function parseCalendarState(raw: string | null): CalendarState {
  if (!raw) return { ...DEFAULT_CALENDAR_STATE };
  try {
    const parsed = storedSchema.safeParse(JSON.parse(raw) as unknown);
    if (!parsed.success) return { ...DEFAULT_CALENDAR_STATE };
    const anchor =
      parsed.data.anchor !== null && isValidDateKey(parsed.data.anchor)
        ? parsed.data.anchor
        : null;
    return {
      anchor,
      view: parsed.data.view,
      screenMode: parsed.data.screenMode,
    };
  } catch {
    return { ...DEFAULT_CALENDAR_STATE };
  }
}
