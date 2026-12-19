import { z } from "zod";

export const ATHLETE_ID_PATTERN = /^i\d{1,12}$/;
export const API_KEY_PATTERN = /^[\x21-\x7E]+$/;

export function normalizeAthleteId(value: string): string {
  const normalized = value.trim().toLowerCase();
  if (/^\d{1,12}$/.test(normalized)) return `i${normalized}`;
  return normalized;
}

export const apiKeySchema = z
  .string()
  .trim()
  .min(8, "Enter your intervals.icu API key.")
  .max(256, "That API key is too long. Check that you copied only the key.")
  .regex(
    API_KEY_PATTERN,
    "The API key can only contain letters, numbers, and symbols.",
  );

export const athleteIdSchema = z
  .string()
  .trim()
  .transform((value) => normalizeAthleteId(value))
  .pipe(
    z
      .string()
      .regex(
        ATHLETE_ID_PATTERN,
        "Enter the athlete ID from intervals.icu, like i12345.",
      ),
  );

export const garminApiKeySchema = z
  .string()
  .trim()
  .min(8, "Enter your Garmin Personal API key.")
  .max(
    512,
    "That Garmin API key is too long. Check that you copied only the key.",
  )
  .regex(
    API_KEY_PATTERN,
    "The Garmin API key can only contain letters, numbers, and symbols.",
  );

export const connectRequestSchema = z
  .object({
    apiKey: apiKeySchema.optional(),
    athleteId: athleteIdSchema.optional(),
    garminApiKey: garminApiKeySchema.optional(),
  })
  .superRefine((value, ctx) => {
    const hasApiKey = value.apiKey !== undefined;
    const hasAthleteId = value.athleteId !== undefined;
    if (hasApiKey !== hasAthleteId) {
      const field = hasApiKey ? "athleteId" : "apiKey";
      ctx.addIssue({
        code: "custom",
        path: [field],
        message:
          field === "athleteId"
            ? "Enter your intervals.icu athlete ID too."
            : "Enter your intervals.icu API key too.",
      });
    }
    if (!value.garminApiKey && !hasApiKey && !hasAthleteId) {
      ctx.addIssue({
        code: "custom",
        path: ["apiKey"],
        message: "Enter an API key to connect an account.",
      });
    }
  });

export type ConnectRequest = z.infer<typeof connectRequestSchema>;

export const addConnectionSchema = z.discriminatedUnion("provider", [
  z.object({
    provider: z.literal("intervals"),
    apiKey: apiKeySchema,
    athleteId: athleteIdSchema,
  }),
  z.object({
    provider: z.literal("garmin"),
    garminApiKey: garminApiKeySchema,
  }),
]);

export type AddConnectionRequest = z.infer<typeof addConnectionSchema>;

export const removeConnectionSchema = z.object({
  provider: z.enum(["intervals", "garmin"]),
});

export function firstFieldError(error: z.ZodError, field: string): string | null {
  for (const issue of error.issues) {
    if (issue.path[0] === field) return issue.message;
  }
  return null;
}
