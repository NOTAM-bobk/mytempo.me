import { z } from "zod";

/**
 * Shared, client-safe rules for activity notes and activity edits. Routes
 * validate every body with these schemas; UI uses the same limits.
 */

export const ACTIVITY_NOTE_MAX_LENGTH = 4000;
export const ACTIVITY_NAME_MAX_LENGTH = 160;
export const ACTIVITY_DESCRIPTION_MAX_LENGTH = 2000;

export const ACTIVITY_NOTE_VISIBILITIES = ["self", "coach"] as const;

export type ActivityNoteVisibility = (typeof ACTIVITY_NOTE_VISIBILITIES)[number];

export type ActivityNote = {
  activityId: string;
  note: string;
  visibility: ActivityNoteVisibility;
  activityName: string;
  activityDate: string;
  updatedAt: string;
};

/** A note a coach left on an athlete activity. */
export type ActivityCoachNote = {
  activityId: string;
  note: string;
  coachName: string;
  createdAt: string;
  updatedAt: string;
  readAt: string | null;
};

export type ActivityNoteResponse = {
  ok: true;
  available: boolean;
  note: ActivityNote | null;
  /** Notes from coaches linked to the athlete, newest first. */
  coachNotes?: ActivityCoachNote[];
  message?: string;
};

export const activityNotePutSchema = z
  .object({
    note: z
      .string()
      .max(
        ACTIVITY_NOTE_MAX_LENGTH,
        `Keep the note to ${ACTIVITY_NOTE_MAX_LENGTH.toLocaleString("en-US")} characters or fewer.`,
      ),
    visibility: z.enum(ACTIVITY_NOTE_VISIBILITIES),
    activityName: z.string().max(ACTIVITY_NAME_MAX_LENGTH),
    activityDate: z.string().max(40),
  })
  .strict();

export type ActivityNotePutInput = z.infer<typeof activityNotePutSchema>;

export const activityEditSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(1, "Add a name for this activity.")
      .max(
        ACTIVITY_NAME_MAX_LENGTH,
        `Keep the name to ${ACTIVITY_NAME_MAX_LENGTH} characters or fewer.`,
      ),
    description: z
      .string()
      .max(
        ACTIVITY_DESCRIPTION_MAX_LENGTH,
        `Keep the description to ${ACTIVITY_DESCRIPTION_MAX_LENGTH.toLocaleString("en-US")} characters or fewer.`,
      ),
  })
  .strict();

export type ActivityEditInput = z.infer<typeof activityEditSchema>;

/** Trim a description and turn an empty one into null. */
export function normalizeActivityDescription(value: string): string | null {
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

/** Short label used on the coach athlete page. */
export function activityNoteVisibilityLabel(
  visibility: ActivityNoteVisibility,
): string {
  return visibility === "coach" ? "Shared with coach" : "Only you";
}
