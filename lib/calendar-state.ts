import { z } from "zod";
import { isValidDateKey, type DateKey } from "@/lib/date-keys";
import { CALENDAR_VIEWS, type CalendarView } from "@/lib/prefs";

export type CalendarStateScope = "athlete" | "coach";

export const CALENDAR_STATE_STORAGE_KEY = "splitline:calendar-state:v1";
/** The coach calendar keeps its own month and view. */
export const COACH_CALENDAR_STATE_STORAGE_KEY =
  "splitline:coach-calendar-state:v1";

export function calendarStateStorageKey(scope: CalendarStateScope): string {
  return scope === "coach"
    ? COACH_CALENDAR_STATE_STORAGE_KEY
    : CALENDAR_STATE_STORAGE_KEY;
}

export type CalendarState = {
  /** Saved anchor day. Null falls back to today. */
  anchor: DateKey | null;
  /** Saved view. Null falls back to the default calendar view setting. */
  view: CalendarView | null;
};

export const DEFAULT_CALENDAR_STATE: CalendarState = {
  anchor: null,
  view: null,
};

// Older saved state also held a screen mode for the calendar map. Unknown
// fields are dropped here, so those saved values still load.
const storedSchema = z.object({
  anchor: z.string().nullable().catch(null).default(null),
  view: z.enum(CALENDAR_VIEWS).nullable().catch(null).default(null),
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
    };
  } catch {
    return { ...DEFAULT_CALENDAR_STATE };
  }
}
