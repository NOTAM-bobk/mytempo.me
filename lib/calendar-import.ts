import { z } from "zod";
import {
  dateKeyFromDateTime,
  isValidDateKey,
  MAX_DATE_KEY,
  MIN_DATE_KEY,
  type DateKey,
} from "@/lib/date-keys";
import type { CalendarEventSummary } from "@/lib/intervals/types";

export const IMPORTED_CALENDAR_STORAGE_KEY = "splitline:imported-calendar:v1";
export const MAX_IMPORT_BYTES = 1_000_000;
export const MAX_IMPORTED_EVENTS = 2_000;
export const MAX_RECURRENCES = 500;
/** Imported entries use a read-only category so they never edit intervals.icu. */
export const IMPORTED_EVENT_CATEGORY = "IMPORTED";

export class CalendarImportError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "CalendarImportError";
  }
}

export type ImportedCalendarEvent = {
  id: string;
  name: string;
  description: string | null;
  /** Local date (YYYY-MM-DD) or local date-time (YYYY-MM-DDTHH:MM:SS). */
  startDateLocal: string;
  /** Exclusive end date-time, or null for a single-day event. */
  endDateLocal: string | null;
};

export type ImportedCalendar = {
  fileName: string;
  importedAt: string;
  events: ImportedCalendarEvent[];
};

const importedEventSchema = z.object({
  id: z.string().min(1).max(200),
  name: z.string().min(1).max(160),
  description: z.string().max(1000).nullable(),
  startDateLocal: z
    .string()
    .max(30)
    .refine((value) => dateKeyFromDateTime(value) !== null),
  endDateLocal: z
    .string()
    .max(30)
    .refine((value) => dateKeyFromDateTime(value) !== null)
    .nullable(),
});

const importedCalendarSchema = z.object({
  fileName: z.string().min(1).max(200),
  importedAt: z.string().max(40),
  events: z.array(importedEventSchema).min(1).max(MAX_IMPORTED_EVENTS),
});

/** Parse a saved imported calendar. Bad or empty data returns null. */
export function parseStoredImportedCalendar(
  raw: string | null,
): ImportedCalendar | null {
  if (!raw) return null;
  try {
    const parsed = importedCalendarSchema.safeParse(JSON.parse(raw) as unknown);
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

/** Show an imported entry as a read-only calendar event. */
export function toImportedCalendarEvent(
  event: ImportedCalendarEvent,
): CalendarEventSummary {
  return {
    id: `imported:${event.id}`,
    startDateLocal: event.startDateLocal,
    endDateLocal: event.endDateLocal,
    category: IMPORTED_EVENT_CATEGORY,
    type: null,
    name: event.name,
    description: event.description,
    plannedTimeSeconds: null,
    plannedDistanceMeters: null,
    plannedLoad: null,
  };
}

/* -------------------------------------------------------------------------- */
/* ICS parsing                                                                */
/* -------------------------------------------------------------------------- */

type WallTime = {
  y: number;
  m: number;
  d: number;
  hh: number;
  mm: number;
  ss: number;
  allDay: boolean;
};

type ParsedIcsDateTime = {
  wall: WallTime;
  date: DateKey;
  /** Seconds on the wall clock, used to compare DTSTART and UNTIL. */
  timestamp: number;
};

type IcsProperty = {
  name: string;
  params: Record<string, string>;
  value: string;
};

type IcsRecurrence = {
  freq: "DAILY" | "WEEKLY" | "MONTHLY" | "YEARLY";
  interval: number;
  count: number | null;
  until: number | null;
  byDay: Set<number> | null;
};

const ICS_DATE_RE = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})?)?(Z)?$/;
const WEEKDAY_CODES: Record<string, number> = {
  SU: 0,
  MO: 1,
  TU: 2,
  WE: 3,
  TH: 4,
  FR: 5,
  SA: 6,
};

function pad2(value: number): string {
  return String(value).padStart(2, "0");
}

function daysInMonthFor(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

function formatWallDate(wall: WallTime): DateKey {
  return `${String(wall.y).padStart(4, "0")}-${pad2(wall.m)}-${pad2(wall.d)}`;
}

function formatWallDateTime(wall: WallTime): string {
  const date = formatWallDate(wall);
  if (wall.allDay) return date;
  return `${date}T${pad2(wall.hh)}:${pad2(wall.mm)}:${pad2(wall.ss)}`;
}

function wallUtcMs(wall: WallTime): number {
  return Date.UTC(wall.y, wall.m - 1, wall.d, wall.hh, wall.mm, wall.ss);
}

function wallFromUtcMs(ms: number, allDay: boolean): WallTime {
  const date = new Date(ms);
  return {
    y: date.getUTCFullYear(),
    m: date.getUTCMonth() + 1,
    d: date.getUTCDate(),
    hh: date.getUTCHours(),
    mm: date.getUTCMinutes(),
    ss: date.getUTCSeconds(),
    allDay,
  };
}

function addWallDays(wall: WallTime, days: number): WallTime {
  return wallFromUtcMs(wallUtcMs(wall) + days * 86_400_000, wall.allDay);
}

function addWallSeconds(wall: WallTime, seconds: number): WallTime {
  return wallFromUtcMs(wallUtcMs(wall) + seconds * 1_000, wall.allDay);
}

function weekdayOfWall(wall: WallTime): number {
  return new Date(Date.UTC(wall.y, wall.m - 1, wall.d)).getUTCDay();
}

function parseIcsDateTime(value: string): ParsedIcsDateTime | null {
  const match = ICS_DATE_RE.exec(value.trim());
  if (!match) return null;
  const [, yearText, monthText, dayText, hourText, minuteText, secondText, z] =
    match;
  const dateOnly = hourText === undefined;
  let y = Number(yearText);
  let m = Number(monthText);
  let d = Number(dayText);
  let hh = dateOnly ? 0 : Number(hourText);
  let mm = dateOnly ? 0 : Number(minuteText);
  let ss = secondText ? Number(secondText) : 0;
  if (m < 1 || m > 12 || d < 1 || d > daysInMonthFor(y, m)) return null;
  if (hh > 23 || mm > 59 || ss > 60) return null;
  if (ss === 60) ss = 59;
  if (z && !dateOnly) {
    // UTC values become device-local wall time, like other calendar entries.
    const local = new Date(Date.UTC(y, m - 1, d, hh, mm, ss));
    y = local.getFullYear();
    m = local.getMonth() + 1;
    d = local.getDate();
    hh = local.getHours();
    mm = local.getMinutes();
    ss = local.getSeconds();
  }
  const date = `${String(y).padStart(4, "0")}-${pad2(m)}-${pad2(d)}`;
  if (!isValidDateKey(date) || date < MIN_DATE_KEY || date > MAX_DATE_KEY) {
    return null;
  }
  const wall: WallTime = { y, m, d, hh, mm, ss, allDay: dateOnly };
  return { wall, date, timestamp: Math.floor(wallUtcMs(wall) / 1_000) };
}

function unfoldIcsLines(text: string): string[] {
  const normalized = text
    .replace(/^\uFEFF/, "")
    .replace(/\r\n?/g, "\n");
  const unfolded: string[] = [];
  for (const line of normalized.split("\n")) {
    if (/^[ \t]/.test(line) && unfolded.length > 0) {
      unfolded[unfolded.length - 1] += line.slice(1);
    } else {
      unfolded.push(line);
    }
  }
  return unfolded;
}

function splitProperty(line: string): { left: string; value: string } | null {
  let inQuotes = false;
  for (let index = 0; index < line.length; index += 1) {
    const character = line[index];
    if (character === '"') inQuotes = !inQuotes;
    else if (character === ":" && !inQuotes) {
      return { left: line.slice(0, index), value: line.slice(index + 1) };
    }
  }
  return null;
}

function parseIcsProperty(line: string): IcsProperty | null {
  const split = splitProperty(line);
  if (!split) return null;
  const [rawName, ...rawParams] = split.left.split(";");
  const name = rawName?.trim().toUpperCase();
  if (!name) return null;
  const params: Record<string, string> = {};
  for (const part of rawParams) {
    const equals = part.indexOf("=");
    if (equals <= 0) continue;
    const key = part.slice(0, equals).trim().toUpperCase();
    const rawValue = part.slice(equals + 1).trim();
    params[key] = rawValue.replace(/^"|"$/g, "");
  }
  return { name, params, value: split.value };
}

function unescapeIcsText(value: string): string {
  return value.replace(/\\([\\;,nN])/g, (_match, character: string) =>
    character === "n" || character === "N" ? "\n" : character,
  );
}

function parseRecurrence(value: string): IcsRecurrence | null {
  const parts: Record<string, string> = {};
  for (const piece of value.split(";")) {
    const equals = piece.indexOf("=");
    if (equals <= 0) continue;
    parts[piece.slice(0, equals).trim().toUpperCase()] = piece
      .slice(equals + 1)
      .trim()
      .toUpperCase();
  }
  const freq = parts.FREQ;
  if (
    freq !== "DAILY" &&
    freq !== "WEEKLY" &&
    freq !== "MONTHLY" &&
    freq !== "YEARLY"
  ) {
    return null;
  }
  const intervalRaw = Number.parseInt(parts.INTERVAL ?? "1", 10);
  const interval =
    Number.isFinite(intervalRaw) && intervalRaw > 0
      ? Math.min(100, intervalRaw)
      : 1;
  const countRaw = Number.parseInt(parts.COUNT ?? "", 10);
  const count =
    Number.isFinite(countRaw) && countRaw > 0
      ? Math.min(countRaw, MAX_RECURRENCES)
      : null;
  let until: number | null = null;
  if (parts.UNTIL) {
    const parsed = parseIcsDateTime(parts.UNTIL);
    if (parsed) {
      until = parsed.timestamp + (parsed.wall.allDay ? 86_399 : 0);
    }
  }
  let byDay: Set<number> | null = null;
  if (freq === "WEEKLY" && parts.BYDAY) {
    const tokens = parts.BYDAY.split(",").map((token) => token.trim());
    if (tokens.length > 0 && tokens.every((token) => token in WEEKDAY_CODES)) {
      byDay = new Set(tokens.map((token) => WEEKDAY_CODES[token]!));
    }
  }
  return { freq, interval, count, until, byDay };
}

function nthOccurrence(
  base: WallTime,
  recurrence: IcsRecurrence,
  index: number,
): WallTime | null {
  if (index === 0) return base;
  switch (recurrence.freq) {
    case "DAILY":
      return addWallDays(base, index * recurrence.interval);
    case "WEEKLY":
      return addWallDays(base, index * 7 * recurrence.interval);
    case "MONTHLY": {
      const totalMonths =
        base.y * 12 + (base.m - 1) + index * recurrence.interval;
      const year = Math.floor(totalMonths / 12);
      const month = (totalMonths % 12) + 1;
      if (year > 2999) return null;
      return {
        ...base,
        y: year,
        m: month,
        d: Math.min(base.d, daysInMonthFor(year, month)),
      };
    }
    case "YEARLY": {
      const year = base.y + index * recurrence.interval;
      if (year > 2999) return null;
      return {
        ...base,
        y: year,
        d: Math.min(base.d, daysInMonthFor(year, base.m)),
      };
    }
  }
}

function expandStarts(
  start: ParsedIcsDateTime,
  recurrence: IcsRecurrence | null,
): WallTime[] {
  const base = start.wall;
  if (!recurrence) return [base];
  const limit = recurrence.count ?? MAX_RECURRENCES;
  const results: WallTime[] = [];

  function accept(wall: WallTime): "added" | "stop" {
    if (results.length >= limit) return "stop";
    const timestamp = Math.floor(wallUtcMs(wall) / 1_000);
    if (recurrence!.until !== null && timestamp > recurrence!.until) {
      return "stop";
    }
    const date = formatWallDate(wall);
    if (!isValidDateKey(date) || date > MAX_DATE_KEY) return "stop";
    if (date < MIN_DATE_KEY) return "added";
    results.push(wall);
    return results.length >= limit ? "stop" : "added";
  }

  if (recurrence.freq === "WEEKLY" && recurrence.byDay) {
    let day: WallTime = { ...base, hh: base.hh, mm: base.mm, ss: base.ss };
    const baseMidnightMs = Date.UTC(base.y, base.m - 1, base.d);
    let guard = 0;
    while (results.length < limit && guard < 36_000) {
      guard += 1;
      const dayMidnightMs = Date.UTC(day.y, day.m - 1, day.d);
      const diff = Math.round((dayMidnightMs - baseMidnightMs) / 86_400_000);
      const weekIndex = Math.floor(diff / 7);
      if (
        diff >= 0 &&
        recurrence.byDay.has(weekdayOfWall(day)) &&
        weekIndex % recurrence.interval === 0
      ) {
        if (accept(day) === "stop") break;
      }
      day = addWallDays(day, 1);
      if (formatWallDate(day) > MAX_DATE_KEY) break;
    }
    return results.length > 0 ? results : [base];
  }

  for (let index = 0; index <= MAX_RECURRENCES; index += 1) {
    const occurrence = nthOccurrence(base, recurrence, index);
    if (!occurrence) break;
    if (accept(occurrence) === "stop") break;
  }
  return results.length > 0 ? results : [base];
}

function clipText(value: string, max: number): string | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  return trimmed.length > max ? trimmed.slice(0, max) : trimmed;
}

function hashString(value: string): string {
  let hash = 5381;
  for (let index = 0; index < value.length; index += 1) {
    hash = ((hash << 5) + hash + value.charCodeAt(index)) >>> 0;
  }
  return hash.toString(36);
}

function expandRawEvent(raw: Map<string, IcsProperty>): ImportedCalendarEvent[] {
  const status = raw.get("STATUS")?.value.trim().toUpperCase();
  if (status === "CANCELLED") return [];
  const startProp = raw.get("DTSTART");
  const start = startProp ? parseIcsDateTime(startProp.value) : null;
  if (!start) return [];

  const endProp = raw.get("DTEND");
  const end = endProp ? parseIcsDateTime(endProp.value) : null;
  const summary =
    clipText(unescapeIcsText(raw.get("SUMMARY")?.value ?? ""), 160) ??
    "Untitled event";
  const location = clipText(
    unescapeIcsText(raw.get("LOCATION")?.value ?? ""),
    200,
  );
  const notes = clipText(
    unescapeIcsText(raw.get("DESCRIPTION")?.value ?? ""),
    800,
  );
  const description = clipText(
    [location, notes].filter(Boolean).join("\n"),
    900,
  );
  const uid = raw.get("UID")?.value.trim() ?? "";
  const recurrence = raw.get("RRULE")
    ? parseRecurrence(raw.get("RRULE")!.value)
    : null;
  const starts = expandStarts(start, recurrence);
  const durationSeconds = end
    ? Math.max(0, end.timestamp - start.timestamp)
    : 0;
  const idSeed = uid
    ? (clipText(uid.replace(/[^A-Za-z0-9_.-]/g, "_"), 80) ??
      hashString(`${summary}|${start.date}`))
    : hashString(
        `${summary}|${start.date}|${start.wall.hh}:${start.wall.mm}:${start.wall.ss}`,
      );

  return starts.map((occurrence, index) => {
    const occurrenceDate = formatWallDate(occurrence);
    let endDateLocal: string | null = null;
    if (start.wall.allDay) {
      const dayCount = Math.round(durationSeconds / 86_400);
      if (dayCount > 0) {
        endDateLocal = formatWallDate(addWallDays(occurrence, dayCount));
      }
    } else if (durationSeconds > 0) {
      const endDate = formatWallDate(addWallSeconds(occurrence, durationSeconds));
      if (endDate > occurrenceDate) endDateLocal = endDate;
    }
    return {
      id: `${idSeed}-${index}`,
      name: summary,
      description,
      startDateLocal: formatWallDateTime(occurrence),
      endDateLocal,
    };
  });
}

/**
 * Parse an iCalendar (.ics) file into read-only calendar entries. Supports
 * all-day and timed events, UTC times, folded lines, and simple repeating
 * events (daily, weekly, monthly, yearly with COUNT or UNTIL).
 */
export function parseIcsCalendar(text: string): ImportedCalendarEvent[] {
  if (text.length > MAX_IMPORT_BYTES) {
    throw new CalendarImportError("This calendar file is larger than 1 MB.");
  }
  if (!/BEGIN:VEVENT/i.test(text)) {
    throw new CalendarImportError(
      "This file does not contain any calendar events. Choose an .ics calendar file.",
    );
  }

  const rawEvents: Map<string, IcsProperty>[] = [];
  let current: Map<string, IcsProperty> | null = null;
  let inEvent = false;
  let inAlarm = false;

  for (const line of unfoldIcsLines(text)) {
    const trimmed = line.trim();
    const upper = trimmed.toUpperCase();
    if (upper === "BEGIN:VEVENT") {
      inEvent = true;
      inAlarm = false;
      current = new Map();
      continue;
    }
    if (upper === "END:VEVENT") {
      if (inEvent && current) rawEvents.push(current);
      inEvent = false;
      inAlarm = false;
      current = null;
      continue;
    }
    if (!inEvent || !current) continue;
    if (upper === "BEGIN:VALARM") {
      inAlarm = true;
      continue;
    }
    if (upper === "END:VALARM") {
      inAlarm = false;
      continue;
    }
    if (inAlarm) continue;
    const property = parseIcsProperty(line);
    if (!property) continue;
    if (!current.has(property.name)) current.set(property.name, property);
  }

  const events: ImportedCalendarEvent[] = [];
  const seenIds = new Set<string>();
  for (const raw of rawEvents) {
    for (const event of expandRawEvent(raw)) {
      if (events.length >= MAX_IMPORTED_EVENTS) break;
      let id = event.id;
      let suffix = 1;
      while (seenIds.has(id)) {
        suffix += 1;
        id = `${event.id}-${suffix}`;
      }
      seenIds.add(id);
      events.push({ ...event, id: id.slice(0, 200) });
    }
    if (events.length >= MAX_IMPORTED_EVENTS) break;
  }

  events.sort(
    (a, b) =>
      a.startDateLocal.localeCompare(b.startDateLocal) ||
      a.name.localeCompare(b.name),
  );
  return events;
}

/** Parse an uploaded .ics file into the saved imported-calendar shape. */
export function buildImportedCalendar(
  fileName: string,
  text: string,
  now: Date = new Date(),
): ImportedCalendar {
  const events = parseIcsCalendar(text);
  if (events.length === 0) {
    throw new CalendarImportError(
      "This file does not contain any calendar events. Choose an .ics calendar file.",
    );
  }
  return {
    fileName: clipText(fileName, 200) ?? "calendar.ics",
    importedAt: now.toISOString(),
    events,
  };
}
