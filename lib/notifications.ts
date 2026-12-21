import { getEventCoveredDays } from "@/lib/calendar";
import { getEventTimeLabel } from "@/lib/calendar-format";
import { addDays, dateKeyFromDateTime, type DateKey } from "@/lib/date-keys";
import type {
  ActivitySummary,
  CalendarEventSummary,
} from "@/lib/intervals/types";
import { getSportLabel } from "@/lib/sports";
import {
  formatDistanceShort,
  formatDurationShort,
  type UnitSystem,
} from "@/lib/units";

export const NOTIFIED_STORAGE_KEY = "splitline:notified:v1";
/** Seen markers older than this are dropped from storage. */
export const NOTIFICATION_SEEN_TTL_MS = 14 * 24 * 60 * 60 * 1_000;
/** A timed event notifies this many minutes before it starts. */
export const REMINDER_WINDOW_MINUTES = 60;

export type NotificationKind = "activity" | "planned" | "reminder" | "note";

export type PendingNotification = {
  key: string;
  kind: NotificationKind;
  title: string;
  body: string;
  url: string;
};

export type NotificationPreferenceFlags = {
  notifyActivities: boolean;
  notifyPlanned: boolean;
  notifyReminders: boolean;
  notifyNotes: boolean;
};

/** Notification keys already sent, mapped to the time they were sent. */
export type NotifiedMap = Record<string, number>;

function clip(value: string, max: number): string {
  const trimmed = value.trim();
  if (trimmed.length <= max) return trimmed;
  return `${trimmed.slice(0, max - 1).trimEnd()}…`;
}

/** Read saved notification markers and drop bad or expired entries. */
export function parseNotifiedMap(
  raw: string | null,
  nowMs: number = Date.now(),
): NotifiedMap {
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return {};
    }
    const result: NotifiedMap = {};
    for (const [key, value] of Object.entries(
      parsed as Record<string, unknown>,
    )) {
      if (key.length === 0 || key.length > 200) continue;
      if (typeof value !== "number" || !Number.isFinite(value)) continue;
      if (nowMs - value > NOTIFICATION_SEEN_TTL_MS) continue;
      if (value > nowMs + 24 * 60 * 60 * 1_000) continue;
      result[key] = value;
    }
    return result;
  } catch {
    return {};
  }
}

export function serializeNotifiedMap(map: NotifiedMap): string {
  return JSON.stringify(map);
}

function activityNotification(
  activity: ActivitySummary,
  unitSystem: UnitSystem,
  nowMs: number,
): PendingNotification {
  const parts: string[] = [];
  if (activity.type) parts.push(getSportLabel(activity.type));
  if (activity.distanceMeters !== null) {
    parts.push(formatDistanceShort(activity.distanceMeters, unitSystem));
  }
  if (activity.movingTimeSeconds !== null) {
    parts.push(formatDurationShort(activity.movingTimeSeconds));
  }
  if (parts.length === 0) parts.push("Ready to view");
  return {
    key: `activity:${activity.id}:${nowMs}`,
    kind: "activity",
    title: `New activity: ${clip(activity.name, 80)}`,
    body: parts.join(" · "),
    url: `/activities/${encodeURIComponent(activity.id)}`,
  };
}

export type CollectNotificationsInput = {
  todayKey: DateKey;
  now: Date;
  activities: readonly ActivitySummary[];
  events: readonly CalendarEventSummary[];
  unitSystem: UnitSystem;
  preferences: NotificationPreferenceFlags;
  seen: NotifiedMap;
  /**
   * First run after notifications turn on: remember what is already there so
   * old items do not all notify at once.
   */
  baseline: boolean;
};

export type CollectNotificationsResult = {
  notifications: PendingNotification[];
  seen: NotifiedMap;
  changed: boolean;
};

/**
 * Find browser notifications to send for the current day. New activities
 * notify once. Planned sessions and notes notify once per event and day.
 * Timed events notify when they start within the next hour. Every item is
 * keyed in `seen` so a notification is never sent twice.
 */
export function collectNotifications(
  input: CollectNotificationsInput,
): CollectNotificationsResult {
  const {
    todayKey,
    now,
    activities,
    events,
    unitSystem,
    preferences,
    seen,
    baseline,
  } = input;
  const nowMs = now.getTime();
  const next: NotifiedMap = { ...seen };
  const notifications: PendingNotification[] = [];
  const yesterday = addDays(todayKey, -1);
  let changed = false;

  function mark(key: string): void {
    if (next[key] === undefined) {
      next[key] = nowMs;
      changed = true;
    }
  }

  for (const activity of activities) {
    const dateKey = dateKeyFromDateTime(
      activity.startDateLocal ?? activity.startDate,
    );
    if (!dateKey) continue;
    const key = `activity:${activity.id}`;
    if (next[key] !== undefined) continue;
    if (baseline || dateKey < yesterday || dateKey > todayKey) {
      mark(key);
      continue;
    }
    if (!preferences.notifyActivities) continue;
    mark(key);
    const notification = activityNotification(activity, unitSystem, nowMs);
    notifications.push({ ...notification, key });
  }

  for (const event of events) {
    const startDate = dateKeyFromDateTime(event.startDateLocal);
    if (!startDate) continue;
    const isNote = event.category === "NOTE";
    const isPlanned =
      event.category === "WORKOUT" ||
      event.category.startsWith("RACE") ||
      event.category === "IMPORTED";
    const time = getEventTimeLabel(event.startDateLocal);
    const noteKey = `note:${event.id}:${todayKey}`;
    const plannedKey = `planned:${event.id}:${todayKey}`;
    const reminderKey = `reminder:${event.id}:${event.startDateLocal ?? ""}`;

    if (baseline) {
      if (
        isNote &&
        preferences.notifyNotes &&
        getEventCoveredDays(event).includes(todayKey)
      ) {
        mark(noteKey);
      }
      if (isPlanned && startDate === todayKey && preferences.notifyPlanned) {
        mark(plannedKey);
      }
      if (
        time &&
        startDate === todayKey &&
        preferences.notifyReminders
      ) {
        mark(reminderKey);
      }
      continue;
    }

    if (
      isNote &&
      preferences.notifyNotes &&
      getEventCoveredDays(event).includes(todayKey) &&
      next[noteKey] === undefined
    ) {
      mark(noteKey);
      notifications.push({
        key: noteKey,
        kind: "note",
        title: `Note: ${clip(event.name, 80)}`,
        body: clip(
          event.description?.trim() || "A note on your calendar for today.",
          160,
        ),
        url: "/calendar",
      });
    }

    if (
      isPlanned &&
      startDate === todayKey &&
      preferences.notifyPlanned &&
      next[plannedKey] === undefined
    ) {
      mark(plannedKey);
      const meta =
        event.type !== null
          ? `${time ?? "All day"} · ${getSportLabel(event.type)}`
          : (time ?? "All day");
      notifications.push({
        key: plannedKey,
        kind: "planned",
        title: `Planned today: ${clip(event.name, 80)}`,
        body: `${meta}.`,
        url: "/calendar",
      });
    }

    if (
      time &&
      startDate === todayKey &&
      preferences.notifyReminders &&
      next[reminderKey] === undefined
    ) {
      const startsAt = Date.parse(event.startDateLocal ?? "");
      if (Number.isFinite(startsAt)) {
        const minutesUntil = (startsAt - nowMs) / 60_000;
        if (minutesUntil > 0 && minutesUntil <= REMINDER_WINDOW_MINUTES) {
          mark(reminderKey);
          notifications.push({
            key: reminderKey,
            kind: "reminder",
            title: `Starting soon: ${clip(event.name, 80)}`,
            body: `Starts at ${time}.`,
            url: "/calendar",
          });
        }
      }
    }
  }

  return { notifications, seen: next, changed };
}
