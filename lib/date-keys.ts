export type DateKey = string;

/** Earliest date accepted by proxy range requests and date pickers. */
export const MIN_DATE_KEY = "2000-01-01";
/** Latest date accepted by date pickers. */
export const MAX_DATE_KEY = "2100-12-31";

const DATE_KEY_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;
const DAY_MS = 86_400_000;

function pad2(value: number): string {
  return String(value).padStart(2, "0");
}

/** True for a real calendar day in YYYY-MM-DD form. */
export function isValidDateKey(value: string): value is DateKey {
  const match = DATE_KEY_PATTERN.exec(value);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (year < 1900 || year > 2999) return false;
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

/** Read the date part of an ISO-like local or UTC date-time string. */
export function dateKeyFromDateTime(
  value: string | null | undefined,
): DateKey | null {
  if (typeof value !== "string") return null;
  const match = /^(\d{4}-\d{2}-\d{2})(?:[T ]|$)/.exec(value.trim());
  if (!match) return null;
  const key = match[1]!;
  return isValidDateKey(key) ? key : null;
}

export function dateKeyToUtcMs(key: DateKey): number {
  const [year, month, day] = key.split("-").map(Number);
  return Date.UTC(year!, month! - 1, day!);
}

export function utcMsToDateKey(ms: number): DateKey {
  const date = new Date(ms);
  return `${String(date.getUTCFullYear()).padStart(4, "0")}-${pad2(
    date.getUTCMonth() + 1,
  )}-${pad2(date.getUTCDate())}`;
}

/** YYYY-MM-DD for a Date in the device's local timezone. */
export function dateKeyFromLocalDate(date: Date): DateKey {
  return `${String(date.getFullYear()).padStart(4, "0")}-${pad2(
    date.getMonth() + 1,
  )}-${pad2(date.getDate())}`;
}

export function addDays(key: DateKey, days: number): DateKey {
  return utcMsToDateKey(dateKeyToUtcMs(key) + days * DAY_MS);
}

export function diffDays(later: DateKey, earlier: DateKey): number {
  return Math.round((dateKeyToUtcMs(later) - dateKeyToUtcMs(earlier)) / DAY_MS);
}

/** 0 = Sunday, 1 = Monday, ... 6 = Saturday. */
export function weekdayOfKey(key: DateKey): number {
  return new Date(dateKeyToUtcMs(key)).getUTCDay();
}

export function startOfWeekKey(
  key: DateKey,
  weekStartsOn: 0 | 1,
): DateKey {
  const offset = (weekdayOfKey(key) - weekStartsOn + 7) % 7;
  return addDays(key, -offset);
}

export function endOfWeekKey(key: DateKey, weekStartsOn: 0 | 1): DateKey {
  return addDays(startOfWeekKey(key, weekStartsOn), 6);
}

export function startOfMonthKey(key: DateKey): DateKey {
  return `${key.slice(0, 7)}-01`;
}

export function daysInMonth(key: DateKey): number {
  const year = Number(key.slice(0, 4));
  const month = Number(key.slice(5, 7));
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

export function endOfMonthKey(key: DateKey): DateKey {
  return `${key.slice(0, 7)}-${pad2(daysInMonth(key))}`;
}

export function addMonthsToKey(key: DateKey, months: number): DateKey {
  const year = Number(key.slice(0, 4));
  const month = Number(key.slice(5, 7));
  const day = Number(key.slice(8, 10));
  const target = new Date(Date.UTC(year, month - 1 + months, 1));
  const targetYear = target.getUTCFullYear();
  const targetMonth = target.getUTCMonth() + 1;
  const lastDay = new Date(Date.UTC(targetYear, targetMonth, 0)).getUTCDate();
  return `${String(targetYear).padStart(4, "0")}-${pad2(targetMonth)}-${pad2(
    Math.min(day, lastDay),
  )}`;
}

/** Inclusive list of days. Returns [] for an invalid or reversed range. */
export function eachDayKey(start: DateKey, end: DateKey): DateKey[] {
  if (!isValidDateKey(start) || !isValidDateKey(end) || start > end) return [];
  const total = diffDays(end, start);
  const days: DateKey[] = [];
  for (let index = 0; index <= total; index += 1) {
    days.push(addDays(start, index));
  }
  return days;
}
