import { z } from "zod";
import {
  isValidDateKey,
  type DateKey,
} from "@/lib/date-keys";
import type { CalendarEventSummary } from "@/lib/intervals/types";

/** Todoist tasks show on the calendar as read-only entries. */
export const TODOIST_EVENT_CATEGORY = "TODOIST";

export type TodoistTask = {
  id: string;
  content: string;
  description: string | null;
  /** Local due date (YYYY-MM-DD), or null when the task has no date. */
  dueDate: DateKey | null;
  /** 24-hour local due time (HH:MM), or null for an all-day task. */
  dueTime: string | null;
};

const todositIdSchema = z.union([z.string(), z.number()]);

const todoistDueSchema = z.object({
  date: z.string().optional().nullable(),
  datetime: z.string().optional().nullable(),
});

const todoistTaskSchema = z.object({
  id: todositIdSchema,
  content: z.string().min(1).max(1_000),
  description: z.string().max(4_000).optional().nullable(),
  due: todoistDueSchema.optional().nullable(),
});

const todoistPageSchema = z.object({
  results: z.array(z.unknown()),
  next_cursor: z.string().nullable().optional(),
});

const TIME_PATTERN = /T(\d{2}:\d{2})/;

function parseDue(
  due: { date?: string | null; datetime?: string | null } | null | undefined,
): { dueDate: DateKey | null; dueTime: string | null } {
  if (!due) return { dueDate: null, dueTime: null };
  const rawDate = due.date?.trim();
  const rawDateTime = due.datetime?.trim() ?? "";
  let dueDate: DateKey | null =
    rawDate && isValidDateKey(rawDate) ? rawDate : null;
  let dueTime: string | null = null;
  const timeMatch = rawDateTime.match(TIME_PATTERN);
  if (timeMatch?.[1]) dueTime = timeMatch[1];
  if (!dueDate && rawDateTime.length >= 10) {
    const datePart = rawDateTime.slice(0, 10);
    if (isValidDateKey(datePart)) dueDate = datePart;
  }
  if (!dueDate) dueTime = null;
  return { dueDate, dueTime };
}

/** Allowlist Todoist tasks. Unknown or broken items are skipped. */
export function parseTodoistTasks(payload: unknown): {
  tasks: TodoistTask[];
  nextCursor: string | null;
} {
  const page = todoistPageSchema.safeParse(payload);
  if (!page.success) return { tasks: [], nextCursor: null };
  const tasks: TodoistTask[] = [];
  for (const item of page.data.results) {
    const parsed = todoistTaskSchema.safeParse(item);
    if (!parsed.success) continue;
    const { dueDate, dueTime } = parseDue(parsed.data.due);
    tasks.push({
      id: String(parsed.data.id),
      content: parsed.data.content.trim(),
      description: parsed.data.description?.trim() || null,
      dueDate,
      dueTime,
    });
  }
  const nextCursor =
    typeof page.data.next_cursor === "string" && page.data.next_cursor.trim()
      ? page.data.next_cursor
      : null;
  return { tasks, nextCursor };
}

export function isTaskInRange(
  task: TodoistTask,
  from: DateKey,
  to: DateKey,
): boolean {
  return task.dueDate !== null && task.dueDate >= from && task.dueDate <= to;
}

/** Show a Todoist task as a read-only calendar event on its due date. */
export function toTodoistCalendarEvent(
  task: TodoistTask,
): CalendarEventSummary | null {
  if (!task.dueDate) return null;
  return {
    id: `todoist:${task.id}`,
    startDateLocal: task.dueTime
      ? `${task.dueDate}T${task.dueTime}:00`
      : task.dueDate,
    endDateLocal: null,
    category: TODOIST_EVENT_CATEGORY,
    type: null,
    name: task.content,
    description: task.description,
    plannedTimeSeconds: null,
    plannedDistanceMeters: null,
    plannedLoad: null,
    canEdit: false,
  };
}
