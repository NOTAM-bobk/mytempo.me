"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { apiJson } from "@/lib/api-client";
import type { DateRange } from "@/lib/calendar";
import { toTodoistCalendarEvent, type TodoistTask } from "@/lib/todoist/tasks";
import type { CalendarEventSummary } from "@/lib/intervals/types";
import { apiRetryDelay, shouldRetryApiQuery } from "@/lib/query-retry";

export function todoistTasksQueryKey(range: DateRange) {
  return ["todoist", "tasks", range.from, range.to] as const;
}

/**
 * Todoist tasks with a due date inside the calendar window, mapped to
 * read-only calendar events. Failures stay quiet so the calendar still works.
 */
export function useTodoistTasks(range: DateRange | null, enabled: boolean) {
  return useQuery<CalendarEventSummary[], Error>({
    queryKey: range
      ? todoistTasksQueryKey(range)
      : (["todoist", "tasks", "idle"] as const),
    queryFn: async () => {
      if (!range) return [];
      try {
        const data = await apiJson<{ tasks: TodoistTask[] }>(
          `/api/todoist/tasks?oldest=${encodeURIComponent(
            range.from,
          )}&newest=${encodeURIComponent(range.to)}`,
        );
        return data.tasks
          .map(toTodoistCalendarEvent)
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
