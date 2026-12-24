import { format } from "date-fns";
import {
  addDays,
  isValidDateKey,
  startOfWeekKey,
  type DateKey,
} from "@/lib/date-keys";
import type { CalendarView } from "@/lib/prefs";

function localDate(key: DateKey): Date {
  const [year, month, day] = key.split("-").map(Number);
  return new Date(year!, month! - 1, day!);
}

/** Time of day from a local ISO-like string, without any timezone shift. */
export function getLocalTimeLabel(
  value: string | null | undefined,
): string | null {
  const match = /^\d{4}-\d{2}-\d{2}[T ](\d{2}):(\d{2})/.exec(
    value?.trim() ?? "",
  );
  if (!match) return null;
  const hours = Number(match[1]);
  if (!Number.isFinite(hours) || hours > 23) return null;
  const suffix = hours < 12 ? "AM" : "PM";
  const display = hours % 12 === 0 ? 12 : hours % 12;
  return `${display}:${match[2]} ${suffix}`;
}

/**
 * Time label for calendar events. intervals.icu writes midnight for all-day
 * entries, so date-only and T00:00 values return null and show as all day.
 */
export function getEventTimeLabel(
  value: string | null | undefined,
): string | null {
  const match = /^\d{4}-\d{2}-\d{2}[T ](\d{2}):(\d{2})/.exec(
    value?.trim() ?? "",
  );
  if (!match) return null;
  if (match[1] === "00" && match[2] === "00") return null;
  return getLocalTimeLabel(value);
}

export function formatDayLong(dayKey: DateKey): string {
  return format(localDate(dayKey), "EEEE, MMMM d, yyyy");
}

export function formatDayShort(
  dayKey: DateKey,
  includeYear = false,
): string {
  return format(localDate(dayKey), includeYear ? "EEE, MMM d, yyyy" : "EEE, MMM d");
}

/** Activity dates usually omit the year while it is the current year. */
export function formatActivityDate(
  dayKey: DateKey,
  todayKey: DateKey,
): string {
  return formatDayShort(dayKey, dayKey.slice(0, 4) !== todayKey.slice(0, 4));
}

export function formatMonthYear(dayKey: DateKey): string {
  return format(localDate(dayKey), "MMMM yyyy");
}

export function formatMonthShort(dayKey: DateKey): string {
  return format(localDate(dayKey), "MMM");
}

/** Compact day label for chart axes, e.g. "Dec 18". */
export function formatDayMonth(dayKey: DateKey): string {
  return format(localDate(dayKey), "MMM d");
}

/** Compact month and year for chart axes, e.g. "Dec '26". */
export function formatMonthShortYear(dayKey: DateKey): string {
  return format(localDate(dayKey), "MMM ''yy");
}

export function formatWeekdayShort(dayKey: DateKey): string {
  return format(localDate(dayKey), "EEE");
}

export function formatDayNumber(dayKey: DateKey): string {
  return dayKey.slice(8, 10).replace(/^0/, "");
}

/** Dec 14 – 20, 2026 — or with both years when the range crosses a year. */
export function formatDateRange(startKey: DateKey, endKey: DateKey): string {
  if (!isValidDateKey(startKey) || !isValidDateKey(endKey)) return "";
  const start = localDate(startKey);
  const end = localDate(endKey);
  const sameYear = startKey.slice(0, 4) === endKey.slice(0, 4);
  const sameMonth = startKey.slice(0, 7) === endKey.slice(0, 7);

  if (!sameYear) {
    return `${format(start, "MMM d, yyyy")} – ${format(end, "MMM d, yyyy")}`;
  }
  if (sameMonth) {
    return `${format(start, "MMM d")} – ${format(
      end,
      "d, yyyy",
    )}`;
  }
  return `${format(start, "MMM d")} – ${format(end, "MMM d, yyyy")}`;
}

export function formatWeekLabel(weekStart: DateKey): string {
  return `Week of ${formatDateRange(weekStart, addDays(weekStart, 6))}`;
}

export function formatCalendarTitle(
  view: CalendarView,
  anchorKey: DateKey,
  weekStartsOn: 0 | 1,
): string {
  if (view === "week") {
    const start = startOfWeekKey(anchorKey, weekStartsOn);
    return formatDateRange(start, addDays(start, 6));
  }
  return formatMonthYear(anchorKey);
}

export function formatEventCategory(category: string): string {
  if (category === "WORKOUT") return "Workout";
  if (category === "NOTE") return "Note";
  if (category.startsWith("RACE")) return "Race";
  if (category === "GOAL") return "Goal";
  if (category === "TODOIST") return "Todoist task";
  if (category === "GOOGLE_TASK") return "Google Task";
  if (category === "GOOGLE_CALENDAR") return "Google Calendar";
  if (!category || category === "OTHER") return "Event";
  return category
    .toLowerCase()
    .split("_")
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}
