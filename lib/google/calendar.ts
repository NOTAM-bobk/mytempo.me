import { z } from "zod";
import { addDays, isValidDateKey, type DateKey } from "@/lib/date-keys";
import { GOOGLE_CALENDAR_EVENT_CATEGORY } from "@/lib/external-calendar";
import type { CalendarEventSummary } from "@/lib/intervals/types";
import { normalizeGoogleTimeZone } from "./shared";

export { GOOGLE_CALENDAR_EVENT_CATEGORY };

/** Private extended property that marks events copied from zone2.fyi plans. */
export const GOOGLE_TRAINING_SOURCE = "training";
export const MAX_GOOGLE_SYNC_EVENTS = 120;

const googleEventDateTimeSchema = z.object({
  date: z.string().max(40).optional().nullable(),
  dateTime: z.string().max(80).optional().nullable(),
  timeZone: z.string().max(80).optional().nullable(),
});

const googleCalendarItemSchema = z.object({
  id: z.string().min(1).max(1_024),
  status: z.string().max(40).optional().nullable(),
  summary: z.string().max(4_000).optional().nullable(),
  description: z.string().max(20_000).optional().nullable(),
  start: googleEventDateTimeSchema.optional().nullable(),
  end: googleEventDateTimeSchema.optional().nullable(),
  extendedProperties: z
    .object({
      private: z.record(z.string(), z.string()).optional().nullable(),
    })
    .optional()
    .nullable(),
});

function clip(value: string | null | undefined, max: number): string | null {
  if (!value) return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  return trimmed.length > max ? trimmed.slice(0, max) : trimmed;
}

/**
 * Wall-clock form (YYYY-MM-DDTHH:MM:00) of a Google dateTime value. Google
 * returns either an offset or Z; the wall-clock part is how the calendar
 * owner sees the event.
 */
function wallDateTime(value: string): string | null {
  const match = /^(\d{4}-\d{2}-\d{2})[T ](\d{2}):(\d{2})/.exec(value.trim());
  if (!match) return null;
  const day = match[1]!;
  const hours = Number(match[2]);
  const minutes = Number(match[3]);
  if (!isValidDateKey(day) || hours > 23 || minutes > 59) return null;
  return `${day}T${match[2]}:${match[3]}:00`;
}

function hasExplicitOffset(value: string): boolean {
  return /(?:[zZ]|[+-]\d{2}:?\d{2})$/.test(value);
}

/**
 * Format a Google dateTime for display. Timed values with an offset (or Z)
 * are converted to the viewer's time zone when one is known. Values without
 * an offset keep their wall-clock time.
 */
function displayDateTime(
  value: string,
  timeZone: string | null | undefined,
): string | null {
  const trimmed = value.trim();
  const wall = wallDateTime(trimmed);
  if (!wall) return null;
  const zone = normalizeGoogleTimeZone(timeZone);
  if (!zone || !hasExplicitOffset(trimmed)) return wall;
  const parsedMs = Date.parse(trimmed.replace(" ", "T"));
  if (!Number.isFinite(parsedMs)) return wall;
  try {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone: zone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hourCycle: "h23",
    }).formatToParts(new Date(parsedMs));
    const part = (type: Intl.DateTimeFormatPartTypes) =>
      parts.find((item) => item.type === type)?.value ?? "";
    const day = `${part("year")}-${part("month")}-${part("day")}`;
    const hour = part("hour").padStart(2, "0");
    const minute = part("minute").padStart(2, "0");
    const second = part("second").padStart(2, "0");
    if (!isValidDateKey(day) || !/^\d{2}$/.test(hour) || hour === "24") {
      return wall;
    }
    return `${day}T${hour}:${minute}:${second}`;
  } catch {
    return wall;
  }
}

/** Today's date key (YYYY-MM-DD) in a time zone, defaulting to UTC. */
export function dateKeyInTimeZone(
  nowMs: number,
  timeZone: string | null | undefined,
): DateKey {
  const zone = normalizeGoogleTimeZone(timeZone) ?? "UTC";
  try {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone: zone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(new Date(nowMs));
    const part = (type: Intl.DateTimeFormatPartTypes) =>
      parts.find((item) => item.type === type)?.value ?? "";
    const key = `${part("year")}-${part("month")}-${part("day")}`;
    if (isValidDateKey(key)) return key;
  } catch {
    // Fall through to UTC.
  }
  const date = new Date(nowMs);
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(
    date.getUTCDate(),
  )}`;
}

/**
 * Map one Google Calendar event to a read-only calendar entry. Events that
 * zone2.fyi copied there from planned training are skipped so they do not
 * show twice. Timed events are shown in `options.timeZone` when provided.
 */
export function parseGoogleCalendarEvent(
  raw: unknown,
  options: { timeZone?: string | null } = {},
): CalendarEventSummary | null {
  const parsed = googleCalendarItemSchema.safeParse(raw);
  if (!parsed.success) return null;
  const item = parsed.data;
  if (item.status === "cancelled") return null;
  const priv = item.extendedProperties?.private ?? {};
  if (priv.zone2Source === GOOGLE_TRAINING_SOURCE || priv.zone2EventId) {
    return null;
  }

  let startDateLocal: string | null = null;
  let endDateLocal: string | null = null;
  const start = item.start ?? {};
  const end = item.end ?? {};
  if (start.date && isValidDateKey(start.date)) {
    startDateLocal = start.date;
    if (end.date && isValidDateKey(end.date) && end.date > start.date) {
      endDateLocal = end.date;
    }
  } else if (start.dateTime) {
    const startWall = displayDateTime(start.dateTime, options.timeZone);
    if (!startWall) return null;
    startDateLocal = startWall;
    endDateLocal = end.dateTime
      ? displayDateTime(end.dateTime, options.timeZone)
      : null;
    if (endDateLocal && endDateLocal <= startWall) endDateLocal = null;
  }
  if (!startDateLocal) return null;

  return {
    id: `google-calendar:${item.id}`,
    startDateLocal,
    endDateLocal,
    category: GOOGLE_CALENDAR_EVENT_CATEGORY,
    type: null,
    name: clip(item.summary, 160) ?? "Google Calendar event",
    description: clip(item.description, 1_000),
    plannedTimeSeconds: null,
    plannedDistanceMeters: null,
    plannedLoad: null,
    canEdit: false,
  };
}

export type GoogleTrainingEvent = {
  id: string;
  zone2EventId: string;
  /** Hashed zone2 account that created this copy, when present. */
  owner: string | null;
  summary: string;
  description: string;
  startKey: string;
  endKey: string;
  /** Fingerprint of the copy when zone2.fyi last wrote it, when present. */
  digest: string | null;
};

function eventPointKey(
  point: { date?: string | null; dateTime?: string | null } | null | undefined,
): string | null {
  if (!point) return null;
  if (point.date && isValidDateKey(point.date)) return `D:${point.date}`;
  if (point.dateTime) {
    const wall = wallDateTime(point.dateTime);
    if (wall) return `T:${wall.slice(0, 16)}`;
  }
  return null;
}

/** Parse one Google event that was copied from planned training. */
export function parseGoogleTrainingEvent(
  raw: unknown,
): GoogleTrainingEvent | null {
  const parsed = googleCalendarItemSchema.safeParse(raw);
  if (!parsed.success) return null;
  const item = parsed.data;
  if (item.status === "cancelled") return null;
  const priv = item.extendedProperties?.private ?? {};
  const zone2EventId = priv.zone2EventId?.trim();
  if (!zone2EventId) return null;
  const startKey = eventPointKey(item.start);
  const endKey = eventPointKey(item.end);
  if (!startKey || !endKey) return null;
  return {
    id: item.id,
    zone2EventId: zone2EventId.slice(0, 80),
    owner: priv.zone2Owner?.trim().slice(0, 64) || null,
    summary: item.summary ?? "",
    description: item.description ?? "",
    startKey,
    endKey,
    digest: priv.zone2Digest?.trim().slice(0, 80) || null,
  };
}

/** Local date (YYYY-MM-DD) on which a Google training copy starts. */
export function googleTrainingCopyStartDay(
  copy: Pick<GoogleTrainingEvent, "startKey">,
): string {
  return copy.startKey.slice(2, 12);
}

async function sha256Tag(input: string, byteLength: number): Promise<string> {
  const bytes = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(input),
  );
  return Array.from(new Uint8Array(bytes).slice(0, byteLength), (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");
}

/** Stable, non-reversible owner tag so two zone2 accounts can share a Google
 * Calendar without deleting each other's synced training copies. */
export async function googleOwnerKey(accountId: string): Promise<string> {
  return sha256Tag(`zone2.google.owner.v1:${accountId}`, 12);
}

/** Stable, non-reversible plan key used in sync history (no plan text). */
export async function googlePlanKey(planId: string): Promise<string> {
  return sha256Tag(`zone2.google.plan.v1:${planId}`, 12);
}

export type GoogleEventDateTime =
  | { date: string }
  | { dateTime: string; timeZone?: string };

export type GoogleEventBody = {
  summary: string;
  description?: string;
  start: GoogleEventDateTime;
  end: GoogleEventDateTime;
  extendedProperties: {
    private: {
      zone2Source: typeof GOOGLE_TRAINING_SOURCE;
      zone2EventId: string;
      zone2Owner?: string;
      zone2Digest?: string;
    };
  };
};

function addMinutesToLocal(local: string, minutes: number): string {
  const match =
    /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})$/.exec(local);
  if (!match) return local;
  const base = Date.UTC(
    Number(match[1]),
    Number(match[2]) - 1,
    Number(match[3]),
    Number(match[4]),
    Number(match[5]),
    Number(match[6]),
  );
  const next = new Date(base + minutes * 60_000);
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${next.getUTCFullYear()}-${pad(next.getUTCMonth() + 1)}-${pad(
    next.getUTCDate(),
  )}T${pad(next.getUTCHours())}:${pad(next.getUTCMinutes())}:${pad(
    next.getUTCSeconds(),
  )}`;
}

/** True for planned training sessions and races that sync to Google. */
export function selectPlannedTrainingEvents(
  events: readonly CalendarEventSummary[],
): CalendarEventSummary[] {
  return events.filter(
    (event) =>
      event.category === "WORKOUT" || event.category.startsWith("RACE_"),
  );
}

/**
 * Build the Google Calendar event for one planned training entry. All-day
 * entries become all-day Google events; timed entries keep their wall-clock
 * start and use the planned duration (or one hour) as the length.
 */
export function siteEventToGoogleBody(
  event: CalendarEventSummary,
  timeZone?: string,
  owner?: string,
): GoogleEventBody | null {
  const startRaw = event.startDateLocal?.trim() ?? "";
  const startMatch = /^(\d{4}-\d{2}-\d{2})(?:[T ](\d{2}):(\d{2}))?/.exec(
    startRaw,
  );
  if (!startMatch) return null;
  const startDay = startMatch[1]!;
  if (!isValidDateKey(startDay)) return null;
  const hours = startMatch[2];
  const minutes = startMatch[3];
  const timed =
    hours !== undefined &&
    minutes !== undefined &&
    !(hours === "00" && minutes === "00") &&
    Number(hours) <= 23 &&
    Number(minutes) <= 59;

  // The app stores endDateLocal as an exclusive end (a race ending Dec 20
  // has endDateLocal 2026-12-21T00:00:00), capped at 31 days like the
  // calendar views. Google all-day end dates are exclusive too.
  const maxExclusiveEnd = addDays(startDay, 31);
  let exclusiveEndDay = addDays(startDay, 1);
  const endMatch = /^(\d{4}-\d{2}-\d{2})/.exec(
    event.endDateLocal?.trim() ?? "",
  );
  const endCandidate = endMatch?.[1];
  const hasExclusiveEnd = Boolean(
    endCandidate &&
      isValidDateKey(endCandidate) &&
      endCandidate > startDay,
  );
  if (hasExclusiveEnd && endCandidate) {
    exclusiveEndDay =
      endCandidate > maxExclusiveEnd ? maxExclusiveEnd : endCandidate;
  }

  const summary = clip(event.name, 160) ?? "Planned training";
  const detailLines: string[] = [];
  if (event.type) detailLines.push(`Sport: ${event.type}`);
  if (event.plannedTimeSeconds && event.plannedTimeSeconds > 0) {
    detailLines.push(
      `Duration: ${Math.round(event.plannedTimeSeconds / 60)} min`,
    );
  }
  if (event.plannedDistanceMeters && event.plannedDistanceMeters > 0) {
    const km = event.plannedDistanceMeters / 1_000;
    detailLines.push(`Distance: ${km >= 10 ? km.toFixed(0) : km.toFixed(1)} km`);
  }
  if (event.plannedLoad && event.plannedLoad > 0) {
    detailLines.push(`Planned load: ${Math.round(event.plannedLoad)}`);
  }
  const details = detailLines.length
    ? `Planned with zone2.fyi\n${detailLines.join("\n")}`
    : "Planned with zone2.fyi";
  const note = event.description?.trim();
  const description =
    clip(note ? `${note}\n\n${details}` : details, 5_000) ?? details;

  const ownerTag = owner?.trim().slice(0, 64);
  const extendedProperties = {
    private: {
      zone2Source: GOOGLE_TRAINING_SOURCE,
      zone2EventId: event.id.slice(0, 80),
      ...(ownerTag ? { zone2Owner: ownerTag } : {}),
    },
  } as const;

  if (timed) {
    const startLocal = `${startDay}T${hours}:${minutes}:00`;
    const hasDuration = Boolean(
      event.plannedTimeSeconds &&
        event.plannedTimeSeconds >= 60 &&
        event.plannedTimeSeconds <= 12 * 3_600,
    );
    let endLocal: string;
    if (hasDuration && event.plannedTimeSeconds) {
      endLocal = addMinutesToLocal(
        startLocal,
        Math.max(15, Math.round(event.plannedTimeSeconds / 60)),
      );
    } else if (hasExclusiveEnd) {
      // Timed entry without a set duration: keep its exclusive end date.
      endLocal = `${exclusiveEndDay}T00:00:00`;
    } else {
      endLocal = addMinutesToLocal(startLocal, 60);
    }
    if (endLocal <= startLocal) {
      endLocal = addMinutesToLocal(startLocal, 60);
    }
    return {
      summary,
      description,
      start: timeZone
        ? { dateTime: startLocal, timeZone }
        : { dateTime: `${startLocal}Z` },
      end: timeZone
        ? { dateTime: endLocal, timeZone }
        : { dateTime: `${endLocal}Z` },
      extendedProperties: { private: { ...extendedProperties.private } },
    };
  }

  return {
    summary,
    description,
    start: { date: startDay },
    end: { date: exclusiveEndDay },
    extendedProperties: { private: { ...extendedProperties.private } },
  };
}

function eventBodyKeys(body: GoogleEventBody): {
  startKey: string;
  endKey: string;
} {
  const key = (point: GoogleEventDateTime): string =>
    "date" in point
      ? `D:${point.date}`
      : `T:${point.dateTime.slice(0, 16)}`;
  return { startKey: key(body.start), endKey: key(body.end) };
}

function summaryDigestParts(parts: {
  summary: string;
  description: string | undefined;
  startKey: string;
  endKey: string;
}): string {
  return JSON.stringify([
    parts.summary.trim(),
    (parts.description ?? "").trim(),
    parts.startKey,
    parts.endKey,
  ]);
}

/** Fingerprint of what zone2.fyi wants a Google copy to contain. */
export async function googleDesiredDigest(
  body: GoogleEventBody,
): Promise<string> {
  const keys = eventBodyKeys(body);
  return sha256Tag(
    summaryDigestParts({
      summary: body.summary,
      description: body.description,
      ...keys,
    }),
    12,
  );
}

/** Fingerprint of a Google copy's current content (ignores metadata). */
export async function googleCopyDigest(
  copy: Pick<GoogleTrainingEvent, "summary" | "description" | "startKey" | "endKey">,
): Promise<string> {
  return sha256Tag(
    summaryDigestParts({
      summary: copy.summary,
      description: copy.description,
      startKey: copy.startKey,
      endKey: copy.endKey,
    }),
    12,
  );
}

/** Return a copy of the event body with its content fingerprint attached. */
export function withGoogleEventDigest(
  body: GoogleEventBody,
  digest: string,
): GoogleEventBody {
  return {
    ...body,
    extendedProperties: {
      private: { ...body.extendedProperties.private, zone2Digest: digest },
    },
  };
}

/** True when a Google copy already matches the planned event we want there. */
export function googleEventMatches(
  existing: GoogleTrainingEvent,
  desired: GoogleEventBody,
): boolean {
  const keys = eventBodyKeys(desired);
  return (
    existing.summary.trim() === desired.summary.trim() &&
    existing.description.trim() === (desired.description ?? "").trim() &&
    existing.startKey === keys.startKey &&
    existing.endKey === keys.endKey
  );
}
