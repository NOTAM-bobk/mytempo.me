import { z } from "zod";
import { isValidDateKey, type DateKey } from "@/lib/date-keys";
import { GOOGLE_TASK_EVENT_CATEGORY } from "@/lib/external-calendar";
import type { CalendarEventSummary } from "@/lib/intervals/types";

export { GOOGLE_TASK_EVENT_CATEGORY };

export type GoogleTask = {
  id: string;
  listId: string;
  title: string;
  notes: string | null;
  /** Local due date (YYYY-MM-DD), or null when the task has no date. */
  dueDate: DateKey | null;
  completed: boolean;
};

const googleTaskRawSchema = z.object({
  id: z.string().min(1).max(200),
  title: z.string().max(2_000).optional().nullable(),
  notes: z.string().max(20_000).optional().nullable(),
  due: z.string().max(40).optional().nullable(),
  status: z.string().max(20).optional().nullable(),
  deleted: z.boolean().optional(),
  hidden: z.boolean().optional(),
});

function clip(value: string | null | undefined, max: number): string | null {
  if (!value) return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  return trimmed.length > max ? trimmed.slice(0, max) : trimmed;
}

function parseDueDate(value: string | null | undefined): DateKey | null {
  const raw = value?.trim() ?? "";
  if (raw.length < 10) return null;
  const date = raw.slice(0, 10);
  return isValidDateKey(date) ? date : null;
}

/** Allowlist one Google Task resource. Broken or deleted items are skipped. */
export function parseGoogleTask(
  raw: unknown,
  listId: string,
): GoogleTask | null {
  const parsed = googleTaskRawSchema.safeParse(raw);
  if (!parsed.success) return null;
  const item = parsed.data;
  if (item.deleted === true || item.hidden === true) return null;
  return {
    id: item.id,
    listId,
    title: clip(item.title, 160) ?? "Google Task",
    notes: clip(item.notes, 1_000),
    dueDate: parseDueDate(item.due),
    completed: item.status === "completed",
  };
}

export function isGoogleTaskInRange(
  task: GoogleTask,
  from: DateKey,
  to: DateKey,
): boolean {
  return task.dueDate !== null && task.dueDate >= from && task.dueDate <= to;
}

/** Show a Google Task as a read-only calendar event on its due date. */
export function toGoogleTaskCalendarEvent(
  task: GoogleTask,
): CalendarEventSummary | null {
  if (!task.dueDate) return null;
  return {
    id: `google-task:${task.id}`,
    startDateLocal: task.dueDate,
    endDateLocal: null,
    category: GOOGLE_TASK_EVENT_CATEGORY,
    type: null,
    name: task.title,
    description: task.notes,
    plannedTimeSeconds: null,
    plannedDistanceMeters: null,
    plannedLoad: null,
    canEdit: false,
  };
}

export const googleTaskCreateSchema = z
  .object({
    title: z
      .string()
      .trim()
      .min(1, "Add a title for the task.")
      .max(160, "Keep the title to 160 characters or fewer."),
    dueDate: z
      .string()
      .trim()
      .refine((value) => isValidDateKey(value), "Choose a valid date."),
    notes: z
      .string()
      .trim()
      .max(1_000, "Keep the notes to 1,000 characters or fewer.")
      .optional(),
  })
  .strict();

export type GoogleTaskCreateInput = z.infer<typeof googleTaskCreateSchema>;
