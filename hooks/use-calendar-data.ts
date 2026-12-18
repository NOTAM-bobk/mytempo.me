"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { ApiClientError, apiJson } from "@/lib/api-client";
import type { DateRange } from "@/lib/calendar";
import type {
  ActivitySummary,
  CalendarEventSummary,
  WellnessDay,
} from "@/lib/intervals/types";
import { apiRetryDelay, shouldRetryApiQuery } from "@/lib/query-retry";

export type CalendarData = {
  /** The fetch window this data covers, kept with the data for coverage checks. */
  range: DateRange;
  activities: ActivitySummary[];
  events: CalendarEventSummary[];
};

function rangeQuery(range: DateRange): string {
  return `oldest=${encodeURIComponent(range.from)}&newest=${encodeURIComponent(range.to)}`;
}

export function calendarDataQueryKey(range: DateRange) {
  return ["calendar", range.from, range.to] as const;
}

export async function fetchCalendarData(
  range: DateRange,
): Promise<CalendarData> {
  const query = rangeQuery(range);
  const [activitiesResponse, eventsResponse] = await Promise.all([
    apiJson<{ activities: ActivitySummary[] }>(
      `/api/intervals/athlete/0/activities?${query}`,
    ),
    apiJson<{ events: CalendarEventSummary[] }>(
      `/api/intervals/athlete/0/events?${query}`,
    ),
  ]);
  return {
    range,
    activities: activitiesResponse.activities,
    events: eventsResponse.events,
  };
}

/**
 * Fetch activities and events for the current view window (visible range
 * plus a one-week buffer). Previous data stays visible while the next window
 * loads so week and month navigation feel immediate.
 */
export function useCalendarData(range: DateRange | null) {
  return useQuery<CalendarData, Error>({
    queryKey: range ? calendarDataQueryKey(range) : ["calendar", "idle"],
    queryFn: () => {
      if (!range) throw new Error("No calendar range selected.");
      return fetchCalendarData(range);
    },
    enabled: range !== null,
    staleTime: 5 * 60 * 1_000,
    placeholderData: keepPreviousData,
    retry: shouldRetryApiQuery,
    retryDelay: apiRetryDelay,
  });
}

export function wellnessQueryKey(dateKey: string) {
  return ["wellness", dateKey] as const;
}

/**
 * Load wellness for one day. A missing record (404) is a normal empty day,
 * not an error.
 */
export function useWellnessDay(dateKey: string | null) {
  return useQuery<WellnessDay | null, Error>({
    queryKey: dateKey ? wellnessQueryKey(dateKey) : ["wellness", "idle"],
    queryFn: async () => {
      if (!dateKey) return null;
      try {
        const data = await apiJson<{ wellness: WellnessDay | null }>(
          `/api/intervals/athlete/0/wellness/${encodeURIComponent(dateKey)}`,
        );
        return data.wellness;
      } catch (error) {
        if (error instanceof ApiClientError && error.status === 404) {
          return null;
        }
        throw error;
      }
    },
    enabled: dateKey !== null,
    staleTime: 5 * 60 * 1_000,
    retry: shouldRetryApiQuery,
    retryDelay: apiRetryDelay,
  });
}
