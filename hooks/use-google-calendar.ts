"use client";

import {
  keepPreviousData,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { useCallback, useEffect, useRef } from "react";
import { apiJson } from "@/lib/api-client";
import type { DateRange } from "@/lib/calendar";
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
 * read-only calendar events. Failures stay quiet so the calendar still works.
 */
export function useGoogleTasks(range: DateRange | null, enabled: boolean) {
  return useQuery<CalendarEventSummary[], Error>({
    queryKey: range
      ? googleTasksQueryKey(range)
      : (["google-tasks", "idle"] as const),
    queryFn: async () => {
      if (!range) return [];
      try {
        const data = await apiJson<{ tasks: GoogleTask[] }>(
          `/api/google/tasks?oldest=${encodeURIComponent(
            range.from,
          )}&newest=${encodeURIComponent(range.to)}`,
        );
        return data.tasks
          .map(toGoogleTaskCalendarEvent)
          .filter((event): event is CalendarEventSummary => event !== null);
      } catch {
        return [];
      }
    },
    enabled: enabled && range !== null,
    staleTime: 5 * 60 * 1_000,
    placeholderData: keepPreviousData,
    retry: shouldRetryApiQuery,
    retryDelay: apiRetryDelay,
  });
}

export function googleCalendarEventsQueryKey(range: DateRange) {
  return ["google-calendar", "events", range.from, range.to] as const;
}

/**
 * Events from the athlete's primary Google Calendar in the calendar window,
 * mapped to read-only entries. Failures stay quiet.
 */
export function useGoogleCalendarEvents(
  range: DateRange | null,
  enabled: boolean,
) {
  return useQuery<CalendarEventSummary[], Error>({
    queryKey: range
      ? googleCalendarEventsQueryKey(range)
      : (["google-calendar", "events", "idle"] as const),
    queryFn: async () => {
      if (!range) return [];
      try {
        const data = await apiJson<{ events: CalendarEventSummary[] }>(
          `/api/google/calendar/events?oldest=${encodeURIComponent(
            range.from,
          )}&newest=${encodeURIComponent(range.to)}`,
        );
        return data.events;
      } catch {
        return [];
      }
    },
    enabled: enabled && range !== null,
    staleTime: 5 * 60 * 1_000,
    placeholderData: keepPreviousData,
    retry: shouldRetryApiQuery,
    retryDelay: apiRetryDelay,
  });
}

const AUTO_SYNC_DEBOUNCE_MS = 900;
const AUTO_SYNC_MIN_INTERVAL_MS = 60_000;
const TIME_ZONE_PATTERN = /^[A-Za-z0-9_+\-/]{1,64}$/;

/**
 * Push planned training for the visible range to Google Calendar. Runs once
 * per range when the calendar opens, and on demand after calendar edits.
 * Failures stay quiet so the calendar still works.
 */
export function useGoogleCalendarSync(
  range: DateRange | null,
  enabled: boolean,
) {
  const queryClient = useQueryClient();
  const chainRef = useRef<Promise<void> | null>(null);
  const queuedRef = useRef(false);
  const lastAutoRef = useRef<{ key: string; at: number } | null>(null);
  const rangeKey = range ? `${range.from}:${range.to}` : "";

  const runSync = useCallback(async (): Promise<void> => {
    if (!range || !enabled) return;
    const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    await apiJson<{ ok: true }>("/api/google/calendar/sync", {
      method: "POST",
      body: JSON.stringify({
        from: range.from,
        to: range.to,
        ...(timeZone && TIME_ZONE_PATTERN.test(timeZone) ? { timeZone } : {}),
      }),
    });
    await queryClient.invalidateQueries({
      queryKey: ["google-calendar", "events"],
    });
  }, [range, enabled, queryClient]);

  const syncNow = useCallback((): Promise<void> => {
    if (!enabled || !range) return Promise.resolve();
    if (chainRef.current) {
      queuedRef.current = true;
      return chainRef.current;
    }
    lastAutoRef.current = { key: rangeKey, at: Date.now() };
    const run = (async () => {
      try {
        await runSync();
        while (queuedRef.current) {
          queuedRef.current = false;
          try {
            await runSync();
          } catch {
            // Keep the calendar usable when a follow-up sync fails.
          }
        }
      } catch {
        // Quiet: the calendar still works when sync fails.
      } finally {
        chainRef.current = null;
      }
    })();
    chainRef.current = run;
    return run;
  }, [enabled, range, rangeKey, runSync]);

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

  return { syncNow };
}
