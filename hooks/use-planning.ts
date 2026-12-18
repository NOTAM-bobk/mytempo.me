"use client";

import { useMutation, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { apiJson } from "@/lib/api-client";
import type { CalendarData } from "@/hooks/use-calendar-data";
import type { DateKey } from "@/lib/date-keys";
import type { CalendarEventSummary } from "@/lib/intervals/types";
import {
  eventTouchesRange,
  shiftEventToDay,
  type EventWriteInput,
} from "@/lib/planning";

type EventResponse = { event: CalendarEventSummary };

type CalendarQueryKey = readonly ["calendar", string, string];

function isCalendarQueryKey(key: readonly unknown[]): key is CalendarQueryKey {
  return (
    key.length >= 3 &&
    key[0] === "calendar" &&
    typeof key[1] === "string" &&
    typeof key[2] === "string"
  );
}

function patchCalendarCaches(
  queryClient: QueryClient,
  update: (
    events: CalendarEventSummary[],
    key: CalendarQueryKey,
  ) => CalendarEventSummary[] | null,
): void {
  const entries = queryClient.getQueriesData<CalendarData>({
    queryKey: ["calendar"],
  });
  for (const [key, data] of entries) {
    if (!data || !isCalendarQueryKey(key)) continue;
    const next = update(data.events, key);
    if (!next) continue;
    queryClient.setQueryData<CalendarData>(key, { ...data, events: next });
  }
}

function upsertInRange(
  events: readonly CalendarEventSummary[],
  event: CalendarEventSummary,
  range: CalendarData["range"],
): CalendarEventSummary[] {
  const without = events.filter((item) => item.id !== event.id);
  return eventTouchesRange(event, range) ? [...without, event] : without;
}

function removeFromRange(
  events: readonly CalendarEventSummary[],
  eventId: string,
): CalendarEventSummary[] {
  return events.filter((event) => event.id !== eventId);
}

type RescheduleVariables = {
  event: CalendarEventSummary;
  targetDay: DateKey;
};

type RescheduleContext = {
  previous: Array<[readonly unknown[], CalendarData | undefined]>;
};

/**
 * Create, update, delete, and reschedule calendar events. All calendar cache
 * entries are patched in place so prefetched periods stay consistent. A
 * reschedule applies an optimistic move and restores every snapshot on error.
 */
export function useEventMutations() {
  const queryClient = useQueryClient();

  const createMutation = useMutation<
    EventResponse,
    Error,
    { input: EventWriteInput }
  >({
    mutationFn: ({ input }) =>
      apiJson<EventResponse>("/api/intervals/athlete/0/events", {
        method: "POST",
        body: JSON.stringify(input),
      }),
    onSuccess: ({ event }) => {
      patchCalendarCaches(queryClient, (events, key) => {
        const range = { from: key[1], to: key[2] };
        return upsertInRange(events, event, range);
      });
    },
  });

  const updateMutation = useMutation<
    EventResponse,
    Error,
    { eventId: string; input: EventWriteInput }
  >({
    mutationFn: ({ eventId, input }) =>
      apiJson<EventResponse>(
        `/api/intervals/athlete/0/events/${encodeURIComponent(eventId)}`,
        {
          method: "PUT",
          body: JSON.stringify(input),
        },
      ),
    onSuccess: ({ event }) => {
      patchCalendarCaches(queryClient, (events, key) => {
        const range = { from: key[1], to: key[2] };
        return upsertInRange(events, event, range);
      });
    },
  });

  const deleteMutation = useMutation<
    { ok: true },
    Error,
    { eventId: string }
  >({
    mutationFn: ({ eventId }) =>
      apiJson<{ ok: true }>(
        `/api/intervals/athlete/0/events/${encodeURIComponent(eventId)}`,
        { method: "DELETE" },
      ),
    onSuccess: (_data, { eventId }) => {
      patchCalendarCaches(queryClient, (events) =>
        removeFromRange(events, eventId),
      );
    },
  });

  const rescheduleMutation = useMutation<
    EventResponse,
    Error,
    RescheduleVariables,
    RescheduleContext
  >({
    mutationFn: ({ event, targetDay }) => {
      const shifted = shiftEventToDay(event, targetDay);
      if (!shifted) {
        return Promise.reject(new Error("This event cannot be moved."));
      }
      return apiJson<EventResponse>(
        `/api/intervals/athlete/0/events/${encodeURIComponent(event.id)}`,
        {
          method: "PUT",
          body: JSON.stringify(shifted),
        },
      );
    },
    onMutate: async ({ event, targetDay }) => {
      await queryClient.cancelQueries({ queryKey: ["calendar"] });
      const previous = queryClient.getQueriesData<CalendarData>({
        queryKey: ["calendar"],
      });
      const shifted = shiftEventToDay(event, targetDay);
      if (shifted) {
        const optimisticEvent: CalendarEventSummary = {
          ...event,
          startDateLocal: shifted.startDateLocal,
          endDateLocal: shifted.endDateLocal,
        };
        patchCalendarCaches(queryClient, (events, key) => {
          const range = { from: key[1], to: key[2] };
          return upsertInRange(events, optimisticEvent, range);
        });
      }
      return { previous };
    },
    onError: (_error, _variables, context) => {
      if (!context) return;
      for (const [key, data] of context.previous) {
        if (data) queryClient.setQueryData(key, data);
      }
    },
    onSuccess: ({ event }) => {
      patchCalendarCaches(queryClient, (events, key) => {
        const range = { from: key[1], to: key[2] };
        return upsertInRange(events, event, range);
      });
    },
  });

  return {
    createEvent: createMutation.mutateAsync,
    updateEvent: updateMutation.mutateAsync,
    deleteEvent: deleteMutation.mutateAsync,
    rescheduleEvent: rescheduleMutation.mutate,
  };
}

export type EventMutations = ReturnType<typeof useEventMutations>;
