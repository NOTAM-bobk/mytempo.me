import { getActivityDateKey, getEventStartKey } from "@/lib/calendar";
import { formatDayShort, getEventTimeLabel } from "@/lib/calendar-format";
import { addDays, type DateKey } from "@/lib/date-keys";
import {
  formatOneDecimal,
  formatSigned,
  type PmcSummary,
} from "@/lib/fitness";
import type {
  ActivitySummary,
  CalendarEventSummary,
} from "@/lib/intervals/types";
import {
  formatDistance,
  formatDurationShort,
  type UnitSystem,
} from "@/lib/units";

/**
 * Opt-in, read-only snapshot of the latest calendar and fitness summary.
 *
 * It lives in its own Cache Storage bucket on this device, never in the
 * service worker shell cache. The service worker reads it only when a
 * navigation fails offline and renders plain HTML with no scripts.
 */
export const OFFLINE_SNAPSHOT_CACHE = "mytempo-offline-data-v1";
export const OFFLINE_SNAPSHOT_KEY = "/__mytempo/offline-snapshot.json";
export const OFFLINE_SNAPSHOT_VERSION = 1;

export const OFFLINE_SNAPSHOT_MAX_UPCOMING = 8;
export const OFFLINE_SNAPSHOT_MAX_RECENT = 5;
export const OFFLINE_SNAPSHOT_LOOKAHEAD_DAYS = 14;
export const OFFLINE_SNAPSHOT_LOOKBACK_DAYS = 14;

export type OfflineSnapshotRow = {
  date: string;
  title: string;
  meta: string;
};

export type OfflineSnapshotCalendar = {
  savedAt: string;
  upcoming: OfflineSnapshotRow[];
  recent: OfflineSnapshotRow[];
};

export type OfflineSnapshotFitness = {
  savedAt: string;
  date: string;
  fitness: string;
  fatigue: string;
  form: string;
  rampRate: string;
};

export type OfflineSnapshot = {
  version: typeof OFFLINE_SNAPSHOT_VERSION;
  savedAt: string;
  calendar?: OfflineSnapshotCalendar;
  fitness?: OfflineSnapshotFitness;
};

function cleanText(value: string, maxLength: number): string {
  return value.replace(/\s+/g, " ").trim().slice(0, maxLength);
}

function dateLabel(day: DateKey, today: DateKey): string {
  return cleanText(
    formatDayShort(day, day.slice(0, 4) !== today.slice(0, 4)),
    24,
  );
}

function activityMeta(
  activity: ActivitySummary,
  unitSystem: UnitSystem,
): string {
  const parts = [
    activity.type ? cleanText(activity.type, 24) : null,
    activity.movingTimeSeconds !== null
      ? formatDurationShort(activity.movingTimeSeconds)
      : null,
    activity.distanceMeters !== null
      ? formatDistance(activity.distanceMeters, unitSystem)
      : null,
    activity.trainingLoad !== null
      ? `load ${Math.round(activity.trainingLoad)}`
      : null,
  ].filter(Boolean);
  return parts.join(" · ");
}

function eventMeta(event: CalendarEventSummary, unitSystem: UnitSystem): string {
  const parts = [
    getEventTimeLabel(event.startDateLocal),
    event.type ? cleanText(event.type, 24) : event.category,
    event.plannedTimeSeconds !== null
      ? formatDurationShort(event.plannedTimeSeconds)
      : null,
    event.plannedDistanceMeters !== null
      ? formatDistance(event.plannedDistanceMeters, unitSystem)
      : null,
    event.plannedLoad !== null ? `load ${Math.round(event.plannedLoad)}` : null,
  ].filter(Boolean);
  return parts.join(" · ");
}

/** Build the calendar section from the data already loaded in the browser. */
export function buildOfflineCalendarSnapshot(args: {
  today: DateKey;
  activities: readonly ActivitySummary[];
  events: readonly CalendarEventSummary[];
  unitSystem: UnitSystem;
  savedAt?: string;
}): OfflineSnapshotCalendar {
  const { today, activities, events, unitSystem } = args;
  const savedAt = args.savedAt ?? new Date().toISOString();
  const lastUpcomingDay = addDays(today, OFFLINE_SNAPSHOT_LOOKAHEAD_DAYS);
  const firstRecentDay = addDays(today, -OFFLINE_SNAPSHOT_LOOKBACK_DAYS);

  const upcoming = events
    .map((event) => ({ event, day: getEventStartKey(event) }))
    .filter(
      (item): item is { event: CalendarEventSummary; day: DateKey } =>
        item.day !== null && item.day >= today && item.day <= lastUpcomingDay,
    )
    .sort((a, b) => {
      const byDay = a.day.localeCompare(b.day);
      if (byDay !== 0) return byDay;
      return a.event.name.localeCompare(b.event.name);
    })
    .slice(0, OFFLINE_SNAPSHOT_MAX_UPCOMING)
    .map(({ event, day }) => ({
      date: dateLabel(day, today),
      title: cleanText(event.name, 80),
      meta: eventMeta(event, unitSystem),
    }));

  const recent = activities
    .map((activity) => ({ activity, day: getActivityDateKey(activity) }))
    .filter(
      (item): item is { activity: ActivitySummary; day: DateKey } =>
        item.day !== null && item.day >= firstRecentDay && item.day <= today,
    )
    .sort((a, b) => {
      const byDay = b.day.localeCompare(a.day);
      if (byDay !== 0) return byDay;
      return a.activity.name.localeCompare(b.activity.name);
    })
    .slice(0, OFFLINE_SNAPSHOT_MAX_RECENT)
    .map(({ activity, day }) => ({
      date: dateLabel(day, today),
      title: cleanText(activity.name, 80),
      meta: activityMeta(activity, unitSystem),
    }));

  return { savedAt, upcoming, recent };
}

/** Build the fitness section from the latest performance-management values. */
export function buildOfflineFitnessSnapshot(
  pmc: PmcSummary | null,
  savedAt = new Date().toISOString(),
): OfflineSnapshotFitness | null {
  if (!pmc) return null;
  if (pmc.ctl === null && pmc.atl === null && pmc.rampRate === null) {
    return null;
  }
  return {
    savedAt,
    date: formatDayShort(pmc.date, true),
    fitness: formatOneDecimal(pmc.ctl),
    fatigue: formatOneDecimal(pmc.atl),
    form: pmc.form === null ? "—" : formatSigned(pmc.form),
    rampRate:
      pmc.rampRate === null ? "—" : `${formatSigned(pmc.rampRate)} / wk`,
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function isRow(value: unknown): value is OfflineSnapshotRow {
  return (
    isRecord(value) &&
    typeof value.date === "string" &&
    typeof value.title === "string" &&
    typeof value.meta === "string"
  );
}

function isCalendarSection(value: unknown): value is OfflineSnapshotCalendar {
  return (
    isRecord(value) &&
    typeof value.savedAt === "string" &&
    Array.isArray(value.upcoming) &&
    value.upcoming.every(isRow) &&
    Array.isArray(value.recent) &&
    value.recent.every(isRow)
  );
}

function isFitnessSection(value: unknown): value is OfflineSnapshotFitness {
  return (
    isRecord(value) &&
    typeof value.savedAt === "string" &&
    typeof value.date === "string" &&
    typeof value.fitness === "string" &&
    typeof value.fatigue === "string" &&
    typeof value.form === "string" &&
    typeof value.rampRate === "string"
  );
}

/** Validate stored snapshot JSON before use. */
export function parseOfflineSnapshot(raw: unknown): OfflineSnapshot | null {
  if (!isRecord(raw)) return null;
  if (raw.version !== OFFLINE_SNAPSHOT_VERSION) return null;
  if (typeof raw.savedAt !== "string") return null;
  const snapshot: OfflineSnapshot = {
    version: OFFLINE_SNAPSHOT_VERSION,
    savedAt: raw.savedAt,
  };
  if (raw.calendar !== undefined) {
    if (!isCalendarSection(raw.calendar)) return null;
    snapshot.calendar = raw.calendar;
  }
  if (raw.fitness !== undefined) {
    if (!isFitnessSection(raw.fitness)) return null;
    snapshot.fitness = raw.fitness;
  }
  return snapshot;
}

function cacheStorage(): CacheStorage | null {
  if (typeof caches === "undefined") return null;
  return caches;
}

export async function readOfflineSnapshot(): Promise<OfflineSnapshot | null> {
  const storage = cacheStorage();
  if (!storage) return null;
  try {
    const cache = await storage.open(OFFLINE_SNAPSHOT_CACHE);
    const response = await cache.match(OFFLINE_SNAPSHOT_KEY);
    if (!response) return null;
    return parseOfflineSnapshot((await response.json()) as unknown);
  } catch {
    return null;
  }
}

async function writeOfflineSnapshot(
  snapshot: OfflineSnapshot,
): Promise<boolean> {
  const storage = cacheStorage();
  if (!storage) return false;
  try {
    const cache = await storage.open(OFFLINE_SNAPSHOT_CACHE);
    await cache.put(
      OFFLINE_SNAPSHOT_KEY,
      new Response(JSON.stringify(snapshot), {
        headers: { "Content-Type": "application/json" },
      }),
    );
    return true;
  } catch {
    return false;
  }
}

/** Save or replace the calendar section and keep any existing fitness section. */
export async function saveCalendarOfflineSnapshot(args: {
  today: DateKey;
  activities: readonly ActivitySummary[];
  events: readonly CalendarEventSummary[];
  unitSystem: UnitSystem;
}): Promise<boolean> {
  const existing = await readOfflineSnapshot();
  const savedAt = new Date().toISOString();
  const calendar = buildOfflineCalendarSnapshot({ ...args, savedAt });
  return writeOfflineSnapshot({
    version: OFFLINE_SNAPSHOT_VERSION,
    savedAt,
    ...(existing?.fitness ? { fitness: existing.fitness } : {}),
    calendar,
  });
}

/** Save or replace the fitness section and keep any existing calendar section. */
export async function saveFitnessOfflineSnapshot(
  pmc: PmcSummary | null,
): Promise<boolean> {
  const savedAt = new Date().toISOString();
  const fitness = buildOfflineFitnessSnapshot(pmc, savedAt);
  if (!fitness) return false;
  const existing = await readOfflineSnapshot();
  return writeOfflineSnapshot({
    version: OFFLINE_SNAPSHOT_VERSION,
    savedAt,
    ...(existing?.calendar ? { calendar: existing.calendar } : {}),
    fitness,
  });
}

/** Remove the saved snapshot from this device. */
export async function clearOfflineSnapshot(): Promise<void> {
  const storage = cacheStorage();
  if (!storage) return;
  try {
    await storage.delete(OFFLINE_SNAPSHOT_CACHE);
  } catch {
    // Cache Storage can be unavailable in private mode; nothing to clear.
  }
}
