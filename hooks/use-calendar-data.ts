"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { ApiClientError, apiJson } from "@/lib/api-client";
import type { DateRange } from "@/lib/calendar";
import { addDays, dateKeyFromLocalDate } from "@/lib/date-keys";
import type { GarminDay, GarminInsights } from "@/lib/garmin/types";
import type {
  ActivitySummary,
  CalendarEventSummary,
  WellnessDay,
} from "@/lib/intervals/types";
import { apiRetryDelay, shouldRetryApiQuery } from "@/lib/query-retry";

/** True only when the date is strictly after today. Unknown today is not future. */
export function isFutureDateKey(
  dateKey: string,
  todayKey: string | null,
): boolean {
  return todayKey !== null && dateKey > todayKey;
}

/**
 * Drop day metrics for future dates so future calendar cards, agenda rows,
 * and day sheets stay empty until the day arrives. Passing null keeps all.
 */
export function withoutFutureDayMetrics<T>(
  metricsByDate: ReadonlyMap<string, T>,
  todayKey: string | null,
): Map<string, T> {
  const result = new Map<string, T>();
  for (const [dateKey, value] of metricsByDate) {
    if (!isFutureDateKey(dateKey, todayKey)) result.set(dateKey, value);
  }
  return result;
}

export type CalendarData = {
  /** The fetch window this data covers, kept with the data for coverage checks. */
  range: DateRange;
  activities: ActivitySummary[];
  events: CalendarEventSummary[];
  wellness: WellnessDay[];
};

function rangeQuery(range: DateRange): string {
  return `oldest=${encodeURIComponent(range.from)}&newest=${encodeURIComponent(range.to)}`;
}

export function calendarDataQueryKey(range: DateRange) {
  return ["calendar", range.from, range.to] as const;
}

async function fetchCalendarWellness(query: string): Promise<WellnessDay[]> {
  try {
    const data = await apiJson<{ wellness: WellnessDay[] }>(
      `/api/intervals/athlete/0/wellness?${query}`,
    );
    return data.wellness;
  } catch {
    // Wellness is optional context for day cards; sessions still load.
    return [];
  }
}

export async function fetchCalendarData(
  range: DateRange,
): Promise<CalendarData> {
  const query = rangeQuery(range);
  const [activitiesResponse, eventsResponse, wellness] = await Promise.all([
    apiJson<{ activities: ActivitySummary[] }>(
      `/api/intervals/athlete/0/activities?${query}`,
    ),
    apiJson<{ events: CalendarEventSummary[] }>(
      `/api/intervals/athlete/0/events?${query}`,
    ),
    fetchCalendarWellness(query),
  ]);
  return {
    range,
    activities: activitiesResponse.activities,
    events: eventsResponse.events,
    wellness,
  };
}

/**
 * Fetch activities, events, and wellness for the current view window (visible
 * range plus a one-week buffer). Previous data stays visible while the next
 * window loads so week and month navigation feel immediate.
 */
export function useCalendarData(range: DateRange | null, enabled = true) {
  return useQuery<CalendarData, Error>({
    queryKey: range ? calendarDataQueryKey(range) : ["calendar", "idle"],
    queryFn: () => {
      if (!range) throw new Error("No calendar range selected.");
      return fetchCalendarData(range);
    },
    enabled: enabled && range !== null,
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
export function useWellnessDay(dateKey: string | null, enabled = true) {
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
    enabled: enabled && dateKey !== null,
    staleTime: 5 * 60 * 1_000,
    retry: shouldRetryApiQuery,
    retryDelay: apiRetryDelay,
  });
}

export function heatmapActivitiesQueryKey(range: DateRange) {
  return ["heatmap", "activities", range.from, range.to] as const;
}

/**
 * Load activities for a map range that reaches further back than the calendar
 * window. The current calendar activities stay visible while older data loads.
 */
export function useHeatmapActivities(range: DateRange | null) {
  return useQuery<ActivitySummary[], Error>({
    queryKey: range
      ? heatmapActivitiesQueryKey(range)
      : (["heatmap", "activities", "idle"] as const),
    queryFn: async () => {
      if (!range) return [];
      const data = await apiJson<{ activities: ActivitySummary[] }>(
        `/api/intervals/athlete/0/activities?${rangeQuery(range)}`,
      );
      return data.activities;
    },
    enabled: range !== null,
    staleTime: 5 * 60 * 1_000,
    placeholderData: keepPreviousData,
    retry: shouldRetryApiQuery,
    retryDelay: apiRetryDelay,
  });
}

/** Garmin's insights route accepts at most 31 days per request. */
const GARMIN_CHUNK_DAYS = 31;

function splitRange(range: DateRange): DateRange[] {
  const chunks: DateRange[] = [];
  let from = range.from;
  while (from <= range.to) {
    const candidate = addDays(from, GARMIN_CHUNK_DAYS - 1);
    const to = candidate < range.to ? candidate : range.to;
    chunks.push({ from, to });
    from = addDays(to, 1);
  }
  return chunks;
}

export function garminCalendarDaysQueryKey(range: DateRange) {
  return ["garmin", "calendar", range.from, range.to] as const;
}

export async function fetchGarminCalendarDays(
  range: DateRange,
): Promise<GarminDay[]> {
  // Future days have no Garmin data, so the request stops at today.
  const today = dateKeyFromLocalDate(new Date());
  const to = range.to > today ? today : range.to;
  if (range.from > to) return [];
  const chunks = splitRange({ from: range.from, to });
  const responses = await Promise.all(
    chunks.map((chunk) =>
      apiJson<{ insights: GarminInsights }>(
        `/api/garmin/insights?start=${encodeURIComponent(
          chunk.from,
        )}&end=${encodeURIComponent(chunk.to)}`,
      ),
    ),
  );
  const byDate = new Map<string, GarminDay>();
  for (const response of responses) {
    for (const day of response.insights.days) byDate.set(day.date, day);
  }
  return [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date));
}

/**
 * Garmin daily summaries for calendar day cards (steps, floors, calories).
 * The visible month grid can span 42 days, so requests are split into 31-day
 * chunks. A failure stays quiet: the calendar still works with intervals data.
 */
export function useCalendarGarminDays(
  range: DateRange | null,
  enabled: boolean,
) {
  return useQuery<GarminDay[], Error>({
    queryKey: range
      ? garminCalendarDaysQueryKey(range)
      : (["garmin", "calendar", "idle"] as const),
    queryFn: () => {
      if (!range) throw new Error("No Garmin range selected.");
      return fetchGarminCalendarDays(range);
    },
    enabled: enabled && range !== null,
    staleTime: 5 * 60 * 1_000,
    placeholderData: keepPreviousData,
    retry: false,
  });
}
