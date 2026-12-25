"use client";

import {
  keepPreviousData,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { useCallback, useEffect, useRef, useState } from "react";
import { apiJson, ApiClientError } from "@/lib/api-client";
import type { DateRange } from "@/lib/calendar";
import {
  browserTimeZone,
  type GoogleCalendarOption,
} from "@/lib/google/shared";
import type { GoogleSyncCounts } from "@/lib/google/sync-state";
import {
  toGoogleTaskCalendarEvent,
  type GoogleTask,
} from "@/lib/google/tasks";
import type { CalendarEventSummary } from "@/lib/intervals/types";
import { apiRetryDelay, shouldRetryApiQuery } from "@/lib/query-retry";

export function googleTasksQueryKey(range: DateRange) {
  return ["google-tasks", range.from, range.to] as const;
}

/**
 * Google Tasks with a due date inside the calendar window, mapped to
 * calendar events. The error state lets the calendar show a short notice
 * while other entries keep working.
 */
export function useGoogleTasks(range: DateRange | null, enabled: boolean) {
  return useQuery<CalendarEventSummary[], Error>({
    queryKey: range
      ? googleTasksQueryKey(range)
      : (["google-tasks", "idle"] as const),
    queryFn: async () => {
      if (!range) return [];
      const data = await apiJson<{ tasks: GoogleTask[] }>(
        `/api/google/tasks?oldest=${encodeURIComponent(
          range.from,
        )}&newest=${encodeURIComponent(range.to)}`,
      );
      return data.tasks
        .map(toGoogleTaskCalendarEvent)
        .filter((event): event is CalendarEventSummary => event !== null);
    },
    enabled: enabled && range !== null,
    staleTime: 5 * 60 * 1_000,
    placeholderData: keepPreviousData,
    retry: shouldRetryApiQuery,
    retryDelay: apiRetryDelay,
  });
}

export type GoogleCalendarListData = {
  calendars: GoogleCalendarOption[];
  selectedId: string;
  needsReconnect: boolean;
};

/** Google calendars the athlete can overlay, for the calendar settings menu. */
export function useGoogleCalendarList(enabled: boolean) {
  return useQuery<GoogleCalendarListData, Error>({
    queryKey: ["google-calendar", "calendars"] as const,
    queryFn: async () => {
      const data = await apiJson<{
        ok: true;
        calendars: GoogleCalendarOption[];
        selectedId: string;
        needsReconnect?: boolean;
      }>("/api/google/calendar/calendars");
      return {
        calendars: data.calendars,
        selectedId: data.selectedId,
        needsReconnect: data.needsReconnect === true,
      };
    },
    enabled,
    staleTime: 5 * 60 * 1_000,
    retry: shouldRetryApiQuery,
    retryDelay: apiRetryDelay,
  });
}

export function googleCalendarEventsQueryKey(
  range: DateRange,
  timeZone: string | null = null,
  calendarIds: readonly string[] | null = null,
) {
  return [
    "google-calendar",
    "events",
    range.from,
    range.to,
    timeZone ?? "",
    calendarIds === null ? "default" : calendarIds.join(","),
  ] as const;
}

/**
 * Events from the chosen Google Calendar, or from the chosen overlay
 * calendars when `calendarIds` is set, in the calendar window mapped to
 * read-only entries. Timed events use the viewer's time zone. An empty
 * `calendarIds` list shows no Google Calendar events.
 */
export function useGoogleCalendarEvents(
  range: DateRange | null,
  enabled: boolean,
  calendarIds: readonly string[] | null = null,
) {
  const timeZone = browserTimeZone();
  const hasCalendars = calendarIds === null || calendarIds.length > 0;
  return useQuery<CalendarEventSummary[], Error>({
    queryKey: range
      ? googleCalendarEventsQueryKey(range, timeZone, calendarIds)
      : (["google-calendar", "events", "idle"] as const),
    queryFn: async () => {
      if (!range) return [];
      const tz = timeZone ? `&tz=${encodeURIComponent(timeZone)}` : "";
      const calendars =
        calendarIds === null
          ? ""
          : calendarIds
              .map((id) => `&calendar=${encodeURIComponent(id)}`)
              .join("");
      const data = await apiJson<{ events: CalendarEventSummary[] }>(
        `/api/google/calendar/events?oldest=${encodeURIComponent(
          range.from,
        )}&newest=${encodeURIComponent(range.to)}${tz}${calendars}`,
      );
      return data.events;
    },
    enabled: enabled && range !== null && hasCalendars,
    staleTime: 5 * 60 * 1_000,
    placeholderData: keepPreviousData,
    retry: shouldRetryApiQuery,
    retryDelay: apiRetryDelay,
  });
}

const AUTO_SYNC_DEBOUNCE_MS = 900;
const AUTO_SYNC_MIN_INTERVAL_MS = 60_000;

function rangeKeyOf(range: DateRange): string {
  return `${range.from}:${range.to}`;
}

function syncErrorMessage(error: unknown): string {
  if (error instanceof ApiClientError) return error.message;
  return "Could not sync planned training to Google Calendar. Try again.";
}

/**
 * Push planned training for the visible range to Google Calendar. Runs once
 * per range when the calendar opens, and on demand after calendar edits. A
 * queued request always syncs the latest visible range, and failures surface
 * as an error string while the rest of the calendar keeps working.
 */
export function useGoogleCalendarSync(
  range: DateRange | null,
  enabled: boolean,
) {
  const queryClient = useQueryClient();
  const chainRef = useRef<Promise<GoogleSyncCounts | null> | null>(null);
  const pendingRef = useRef(false);
  const rangeRef = useRef<DateRange | null>(range);
  const enabledRef = useRef(enabled);
  const lastAutoRef = useRef<{ key: string; at: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const rangeKey = range ? rangeKeyOf(range) : "";

  useEffect(() => {
    rangeRef.current = range;
    enabledRef.current = enabled;
  }, [range, enabled]);

  const syncRange = useCallback(
    async (target: DateRange): Promise<GoogleSyncCounts | null> => {
      const timeZone = browserTimeZone();
      const data = await apiJson<{ ok: true; result: GoogleSyncCounts }>(
        "/api/google/calendar/sync",
        {
          method: "POST",
          body: JSON.stringify({
            from: target.from,
            to: target.to,
            ...(timeZone ? { timeZone } : {}),
          }),
        },
      );
      await queryClient.invalidateQueries({
        queryKey: ["google-calendar", "events"],
      });
      return data.result;
    },
    [queryClient],
  );

  const syncNow = useCallback((): Promise<GoogleSyncCounts | null> => {
    if (!enabledRef.current || !rangeRef.current) return Promise.resolve(null);
    if (chainRef.current) {
      pendingRef.current = true;
      return chainRef.current;
    }
    const run = (async (): Promise<GoogleSyncCounts | null> => {
      let lastResult: GoogleSyncCounts | null = null;
      try {
        for (;;) {
          const target = rangeRef.current;
          if (!target || !enabledRef.current) break;
          try {
            lastResult = await syncRange(target);
          } catch (err) {
            setError(syncErrorMessage(err));
            break;
          }
          setError(null);
          lastAutoRef.current = { key: rangeKeyOf(target), at: Date.now() };
          if (!pendingRef.current) break;
          pendingRef.current = false;
        }
      } finally {
        pendingRef.current = false;
        chainRef.current = null;
      }
      return lastResult;
    })();
    chainRef.current = run;
    return run;
  }, [syncRange]);

  useEffect(() => {
    if (!enabled || !range) return;
    const last = lastAutoRef.current;
    if (
      last &&
      last.key === rangeKey &&
      Date.now() - last.at < AUTO_SYNC_MIN_INTERVAL_MS
    ) {
      return;
    }
    const timer = window.setTimeout(() => {
      void syncNow();
    }, AUTO_SYNC_DEBOUNCE_MS);
    return () => window.clearTimeout(timer);
  }, [enabled, range, rangeKey, syncNow]);

  return { syncNow, error };
}
