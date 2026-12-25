"use client";

import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { apiJson } from "@/lib/api-client";
import { UNREAD_NOTES_KEY } from "@/hooks/use-unread";
import type { DateRange } from "@/lib/calendar";
import type {
  CoachAthleteStatus,
  CoachCalendarActivity,
  CoachCalendarEvent,
  CoachOverview,
  CoachPlannedEvent,
  CoachSharedActivityNote,
} from "@/lib/coach/types";
import type { EventWriteInput } from "@/lib/planning";
import type { CalendarEventSummary } from "@/lib/intervals/types";
import type { WorkoutFormValues } from "@/lib/garmin-mcp/workout-spec";
import { apiRetryDelay, shouldRetryApiQuery } from "@/lib/query-retry";
import type { WorkoutLibraryEntry } from "@/lib/workout-library";

export const coachKeys = {
  all: ["coach"] as const,
  overview: ["coach", "overview"] as const,
  events: (athletePublicId: string) =>
    ["coach", "events", athletePublicId] as const,
  activityNotes: (athletePublicId: string) =>
    ["coach", "activity-notes", athletePublicId] as const,
  calendar: (from: string, to: string) =>
    ["coach", "calendar", from, to] as const,
  plan: (from: string, to: string) => ["coach", "plan", from, to] as const,
  activities: (from: string, to: string) =>
    ["coach", "activities", from, to] as const,
  workouts: ["coach", "workouts"] as const,
};

/** Coaching overview: athletes, pending coach requests, accepted coaches. */
export function useCoachOverview(enabled = true) {
  return useQuery<CoachOverview, Error>({
    queryKey: coachKeys.overview,
    queryFn: () => apiJson<CoachOverview>("/api/coach"),
    enabled,
    staleTime: 30_000,
    retry: shouldRetryApiQuery,
    retryDelay: apiRetryDelay,
  });
}

export async function fetchCoachEvents(
  athletePublicId: string,
): Promise<CoachPlannedEvent[]> {
  const data = await apiJson<{ ok: true; events: CoachPlannedEvent[] }>(
    `/api/coach/events?athlete=${encodeURIComponent(athletePublicId)}`,
  );
  return data.events;
}

/** Planned activities the signed-in coach added for one accepted athlete. */
export function useCoachEvents(athletePublicId: string | null) {
  return useQuery<CoachPlannedEvent[], Error>({
    queryKey: athletePublicId
      ? coachKeys.events(athletePublicId)
      : (["coach", "events", "idle"] as const),
    queryFn: () => {
      if (!athletePublicId) return [];
      return fetchCoachEvents(athletePublicId);
    },
    enabled: athletePublicId !== null,
    staleTime: 15_000,
    retry: shouldRetryApiQuery,
    retryDelay: apiRetryDelay,
  });
}

/** Activity notes an accepted athlete shared with this coach. */
export function useCoachActivityNotes(athletePublicId: string | null) {
  return useQuery<CoachSharedActivityNote[], Error>({
    queryKey: athletePublicId
      ? coachKeys.activityNotes(athletePublicId)
      : (["coach", "activity-notes", "idle"] as const),
    queryFn: async () => {
      if (!athletePublicId) return [];
      const data = await apiJson<{
        ok: true;
        notes: CoachSharedActivityNote[];
      }>(
        `/api/coach/activity-notes?athlete=${encodeURIComponent(athletePublicId)}`,
      );
      return data.notes;
    },
    enabled: athletePublicId !== null,
    staleTime: 15_000,
    retry: shouldRetryApiQuery,
    retryDelay: apiRetryDelay,
  });
}

/**
 * Read-only planned activities from accepted coaches for the athlete's own
 * calendar. A failure stays quiet: the calendar still works without them.
 */
export function useCoachCalendarEvents(
  range: DateRange | null,
  enabled: boolean,
) {
  return useQuery<CalendarEventSummary[], Error>({
    queryKey: range
      ? coachKeys.calendar(range.from, range.to)
      : (["coach", "calendar", "idle"] as const),
    queryFn: async () => {
      if (!range) return [];
      try {
        const data = await apiJson<{ ok: true; events: CalendarEventSummary[] }>(
          `/api/coach/calendar?oldest=${encodeURIComponent(range.from)}&newest=${encodeURIComponent(range.to)}`,
        );
        return data.events;
      } catch {
        return [];
      }
    },
    enabled: enabled && range !== null,
    staleTime: 15_000,
    refetchInterval: 30_000,
    placeholderData: keepPreviousData,
    retry: false,
  });
}

/**
 * Planned activities this coach added for every accepted athlete in a date
 * range. Powers the coach calendar.
 */
export function useCoachCalendarPlan(
  range: DateRange | null,
  enabled: boolean,
) {
  return useQuery<CoachCalendarEvent[], Error>({
    queryKey: range
      ? coachKeys.plan(range.from, range.to)
      : (["coach", "plan", "idle"] as const),
    queryFn: async () => {
      if (!range) return [];
      const data = await apiJson<{ ok: true; events: CoachCalendarEvent[] }>(
        `/api/coach/events?oldest=${encodeURIComponent(range.from)}&newest=${encodeURIComponent(range.to)}`,
      );
      return data.events;
    },
    enabled: enabled && range !== null,
    staleTime: 15_000,
    placeholderData: keepPreviousData,
    retry: shouldRetryApiQuery,
    retryDelay: apiRetryDelay,
  });
}

/**
 * Completed activities accepted athletes shared in a date range. Powers the
 * completed entries on the coach calendar. A failure stays quiet: the
 * calendar still works without them.
 */
export function useCoachCalendarActivities(
  range: DateRange | null,
  enabled: boolean,
) {
  return useQuery<CoachCalendarActivity[], Error>({
    queryKey: range
      ? coachKeys.activities(range.from, range.to)
      : (["coach", "activities", "idle"] as const),
    queryFn: async () => {
      if (!range) return [];
      try {
        const data = await apiJson<{
          ok: true;
          activities: CoachCalendarActivity[];
        }>(
          `/api/coach/activities?oldest=${encodeURIComponent(range.from)}&newest=${encodeURIComponent(range.to)}`,
        );
        return data.activities;
      } catch {
        return [];
      }
    },
    enabled: enabled && range !== null,
    staleTime: 15_000,
    refetchInterval: 30_000,
    placeholderData: keepPreviousData,
    retry: false,
  });
}

export type CoachWorkoutsResponse = {
  ok: true;
  configured: boolean;
  workouts: WorkoutLibraryEntry[];
};

/** Saved workouts in the signed-in coach's library. */
export function useCoachWorkouts(enabled = true) {
  return useQuery<CoachWorkoutsResponse, Error>({
    queryKey: coachKeys.workouts,
    queryFn: () => apiJson<CoachWorkoutsResponse>("/api/coach/workouts"),
    enabled,
    staleTime: 15_000,
    retry: shouldRetryApiQuery,
    retryDelay: apiRetryDelay,
  });
}

export type CoachRequestResult = {
  ok: true;
  status: CoachAthleteStatus;
  created: boolean;
  athlete: { publicId: string; name: string };
};

/** Send a coach request to an athlete by public ID or public name. */
export function useCoachRequestAthlete() {
  const queryClient = useQueryClient();
  return useMutation<CoachRequestResult, Error, string>({
    mutationFn: (athlete) =>
      apiJson<CoachRequestResult>("/api/coach", {
        method: "POST",
        body: JSON.stringify({ action: "request", athlete }),
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: coachKeys.overview });
    },
  });
}

/** Accept or decline a pending coach request on the athlete's side. */
export function useCoachRespondRequest() {
  const queryClient = useQueryClient();
  return useMutation<
    { ok: true; status: "accepted" | "declined"; id: string },
    Error,
    { id: string; action: "accept" | "decline" }
  >({
    mutationFn: ({ id, action }) =>
      apiJson("/api/coach", {
        method: "POST",
        body: JSON.stringify({ action, id }),
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: coachKeys.all });
      void queryClient.invalidateQueries({
        queryKey: ["messages", "mytempo", "overview"],
      });
    },
  });
}

/** Remove an athlete (or cancel a pending request) as the coach. */
export function useCoachRemoveAthlete() {
  const queryClient = useQueryClient();
  return useMutation<{ ok: true }, Error, { id: string }>({
    mutationFn: ({ id }) =>
      apiJson("/api/coach", {
        method: "POST",
        body: JSON.stringify({ action: "remove_athlete", id }),
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: coachKeys.all });
      void queryClient.invalidateQueries({
        queryKey: ["messages", "mytempo", "overview"],
      });
    },
  });
}

/** Remove an accepted coach (or cancel a link) as the athlete. */
export function useCoachRemoveCoach() {
  const queryClient = useQueryClient();
  return useMutation<{ ok: true }, Error, { id: string }>({
    mutationFn: ({ id }) =>
      apiJson("/api/coach", {
        method: "POST",
        body: JSON.stringify({ action: "remove_coach", id }),
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: coachKeys.all });
      void queryClient.invalidateQueries({
        queryKey: ["messages", "mytempo", "overview"],
      });
    },
  });
}

export type SaveCoachEventInput = {
  athlete: string;
  eventId?: string;
  event: EventWriteInput;
};

/** Add a planned activity for an athlete, or update one this coach added. */
export function useSaveCoachEvent() {
  const queryClient = useQueryClient();
  return useMutation<
    { ok: true; event: CoachPlannedEvent },
    Error,
    SaveCoachEventInput
  >({
    mutationFn: ({ athlete, eventId, event }) =>
      eventId
        ? apiJson(`/api/coach/events/${encodeURIComponent(eventId)}`, {
            method: "PUT",
            body: JSON.stringify({ event }),
          })
        : apiJson("/api/coach/events", {
            method: "POST",
            body: JSON.stringify({ athlete, event }),
          }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: coachKeys.all });
    },
  });
}

export type SaveCoachEventsInput = {
  athletes: string[];
  event: EventWriteInput;
};

/** Add one planned activity to the calendars of several athletes at once. */
export function useSaveCoachEvents() {
  const queryClient = useQueryClient();
  return useMutation<
    { ok: true; events: CoachPlannedEvent[] },
    Error,
    SaveCoachEventsInput
  >({
    mutationFn: (input) =>
      apiJson("/api/coach/events", {
        method: "POST",
        body: JSON.stringify(input),
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: coachKeys.all });
    },
  });
}

export function useDeleteCoachEvent() {
  const queryClient = useQueryClient();
  return useMutation<{ ok: true }, Error, { eventId: string }>({
    mutationFn: ({ eventId }) =>
      apiJson(`/api/coach/events/${encodeURIComponent(eventId)}`, {
        method: "DELETE",
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: coachKeys.all });
    },
  });
}

/** Save a workout to the coach library, or update a saved one with `id`. */
export function useSaveCoachWorkout() {
  const queryClient = useQueryClient();
  return useMutation<
    { ok: true; workout: WorkoutLibraryEntry },
    Error,
    { id?: string; form: WorkoutFormValues }
  >({
    mutationFn: (input) =>
      apiJson("/api/coach/workouts", {
        method: "POST",
        body: JSON.stringify(input),
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: coachKeys.workouts });
    },
  });
}

export type SaveCoachActivityNoteInput = {
  athlete: string;
  activityId: string;
  note: string;
  activityName: string;
  activityDate: string;
};

/** Save this coach's note on one activity an athlete shared. */
export function useSaveCoachActivityNote() {
  const queryClient = useQueryClient();
  return useMutation<
    { ok: true; note: { activityId: string; note: string; updatedAt: string } },
    Error,
    SaveCoachActivityNoteInput
  >({
    mutationFn: (input) =>
      apiJson("/api/coach/activity-notes", {
        method: "POST",
        body: JSON.stringify(input),
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: coachKeys.all });
      void queryClient.invalidateQueries({ queryKey: UNREAD_NOTES_KEY });
    },
  });
}

export function useDeleteCoachWorkout() {
  const queryClient = useQueryClient();
  return useMutation<{ ok: true }, Error, { workoutId: string }>({
    mutationFn: ({ workoutId }) =>
      apiJson(`/api/coach/workouts/${encodeURIComponent(workoutId)}`, {
        method: "DELETE",
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: coachKeys.workouts });
    },
  });
}
