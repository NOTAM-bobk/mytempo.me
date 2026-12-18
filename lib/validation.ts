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

export const connectRequestSchema = z.object({
  apiKey: apiKeySchema,
  athleteId: athleteIdSchema,
});

export type ConnectRequest = z.infer<typeof connectRequestSchema>;

export function firstFieldError(error: z.ZodError, field: string): string | null {
  for (const issue of error.issues) {
    if (issue.path[0] === field) return issue.message;
  }
  return null;
}
