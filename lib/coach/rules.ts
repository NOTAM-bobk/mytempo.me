import { z } from "zod";
import { normalizePublicId, PUBLIC_ID_PATTERN } from "@/lib/account/rules";
import { isValidDateKey } from "@/lib/date-keys";
import { eventWriteSchema } from "@/lib/planning";
import { workoutFormSchema } from "@/lib/workout-library";

export const COACH_ID_MAX_CHARS = 80;

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export const coachLinkIdSchema = z
  .string()
  .regex(UUID_PATTERN, "Choose a coach or athlete from the list.");

export const coachPublicIdSchema = z
  .string()
  .transform(normalizePublicId)
  .pipe(z.string().regex(PUBLIC_ID_PATTERN, "Choose an athlete from the list."));

/** Public ID or public display name typed in the Add athlete dialog. */
export const coachAthleteRefSchema = z
  .string()
  .transform((value) =>
    value
      .replace(/[\u0000-\u001f\u007f]/g, " ")
      .replace(/\s+/g, " ")
      .trim(),
  )
  .pipe(
    z
      .string()
      .min(1, "Enter a public ID or public name.")
      .max(
        COACH_ID_MAX_CHARS,
        "Keep the public ID or name to 80 characters or fewer.",
      ),
  );

export const coachRequestActionSchema = z
  .object({
    action: z.literal("request"),
    athlete: coachAthleteRefSchema,
  })
  .strict();

export const coachRespondActionSchema = z
  .object({
    action: z.enum(["accept", "decline"]),
    id: coachLinkIdSchema,
  })
  .strict();

export const coachRemoveActionSchema = z
  .object({
    action: z.literal("remove_athlete"),
    id: coachLinkIdSchema,
  })
  .strict();

/** Athlete removes an accepted coach (or an old pending link). */
export const coachRemoveCoachActionSchema = z
  .object({
    action: z.literal("remove_coach"),
    id: coachLinkIdSchema,
  })
  .strict();

export const coachActionSchema = z.discriminatedUnion("action", [
  coachRequestActionSchema,
  coachRespondActionSchema,
  coachRemoveActionSchema,
  coachRemoveCoachActionSchema,
]);

export const COACH_EVENT_ATHLETE_LIMIT = 50;

/** One planned activity for one athlete, or a list of athletes at once. */
export const coachEventCreateSchema = z
  .object({
    athlete: coachPublicIdSchema.optional(),
    athletes: z
      .array(coachPublicIdSchema)
      .min(1, "Choose at least one athlete.")
      .max(
        COACH_EVENT_ATHLETE_LIMIT,
        `Choose up to ${COACH_EVENT_ATHLETE_LIMIT} athletes.`,
      )
      .optional(),
    event: eventWriteSchema,
  })
  .strict()
  .superRefine((value, ctx) => {
    if (!value.athlete && !value.athletes) {
      ctx.addIssue({
        code: "custom",
        path: ["athlete"],
        message: "Choose at least one athlete.",
      });
    }
    if (value.athlete && value.athletes) {
      ctx.addIssue({
        code: "custom",
        path: ["athletes"],
        message: "Choose one athlete or a list, not both.",
      });
    }
  });

export const coachEventUpdateSchema = z
  .object({
    event: eventWriteSchema,
  })
  .strict();

export const coachWorkoutSaveSchema = z
  .object({
    id: coachLinkIdSchema.optional(),
    form: workoutFormSchema,
  })
  .strict();

/** A coach's note on one activity an athlete shared with them. */
export const coachActivityNoteSchema = z
  .object({
    athlete: coachPublicIdSchema,
    activityId: z
      .string()
      .trim()
      .regex(/^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/, "Choose an activity first."),
    note: z
      .string()
      .trim()
      .min(1, "Write a note first.")
      .max(4000, "Keep the note to 4,000 characters or fewer."),
    activityName: z.string().max(160).optional(),
    activityDate: z.string().max(40).optional(),
  })
  .strict();

export type CoachActivityNoteInput = z.infer<typeof coachActivityNoteSchema>;

/** Max activity summaries one athlete shares with their coach in one request. */
export const COACH_ACTIVITY_SHARE_LIMIT = 120;

const optionalNumber = (max: number) =>
  z.number().finite().nonnegative().max(max).nullable().optional();

/** One activity summary an athlete shares with their accepted coaches. */
export const coachActivityShareItemSchema = z
  .object({
    activityId: z.string().trim().min(1).max(120),
    name: z.string().trim().max(200),
    type: z.string().trim().max(80).nullable().optional(),
    startDateLocal: z
      .string()
      .trim()
      .min(10)
      .max(40)
      .refine(
        (value) => isValidDateKey(value.slice(0, 10)),
        "Send a valid activity date.",
      ),
    distanceMeters: optionalNumber(1_000_000),
    movingTimeSeconds: optionalNumber(1_000_000),
    averageHeartRate: optionalNumber(400),
    trainingLoad: optionalNumber(10_000),
  })
  .strict();

export type CoachActivityShareItem = z.infer<
  typeof coachActivityShareItemSchema
>;

/** Body of POST /api/coach/activities: the athlete's activity summaries. */
export const coachActivityShareSchema = z
  .object({
    activities: z
      .array(coachActivityShareItemSchema)
      .max(COACH_ACTIVITY_SHARE_LIMIT),
  })
  .strict();
