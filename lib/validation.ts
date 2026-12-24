import { z } from "zod";
import { normalizeOutboundUrl } from "@/lib/security/outbound-url";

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

export const garminMcpUrlSchema = z
  .string()
  .trim()
  .min(1, "Enter your Garmin MCP server URL.")
  .max(300, "That URL is too long.")
  .refine((value) => {
    try {
      const url = new URL(value);
      if (url.username || url.password || url.hash) return false;
      if (url.protocol === "https:") return true;
      if (url.protocol === "http:") {
        return (
          url.hostname === "localhost" ||
          url.hostname === "127.0.0.1" ||
          url.hostname === "[::1]"
        );
      }
      return false;
    } catch {
      return false;
    }
  }, "Enter the full server URL, like https://mcp.garmincommunitymcp.com/mcp.");

export const garminMcpTokenSchema = z
  .string()
  .trim()
  .min(8, "Enter the access key from your Garmin MCP server.")
  .max(2048, "That token is too long.")
  .regex(
    API_KEY_PATTERN,
    "The token can only contain letters, numbers, and symbols.",
  )
  .optional();

export const todoistApiKeySchema = z
  .string()
  .trim()
  .min(8, "Enter your Todoist API token.")
  .max(
    512,
    "That Todoist API token is too long. Check that you copied only the token.",
  )
  .regex(
    API_KEY_PATTERN,
    "The Todoist API token can only contain letters, numbers, and symbols.",
  );

export const aiApiKeySchema = z
  .string()
  .trim()
  .min(8, "Enter your AI API key.")
  .max(300, "That API key is too long. Check that you copied only the key.")
  .regex(API_KEY_PATTERN, "The API key can only contain letters, numbers, and symbols.");

export const aiBaseUrlSchema = z
  .string()
  .trim()
  .min(1, "Enter the API base URL.")
  .max(200, "That URL is too long.")
  .refine(
    (value) =>
      normalizeOutboundUrl(value, { maxLength: 200, allowSearch: false }).ok,
    "Enter a public API base URL, like https://api.openai.com/v1.",
  );

export const aiModelSchema = z
  .string()
  .trim()
  .min(1, "Enter a model name.")
  .max(80, "That model name is too long.")
  .regex(
    /^[A-Za-z0-9][A-Za-z0-9._:\/-]*$/,
    "Use letters, numbers, dots, dashes, colons, or slashes for the model name.",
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
  z.object({
    provider: z.literal("garminMcp"),
    url: garminMcpUrlSchema,
    token: garminMcpTokenSchema,
  }),
  z.object({
    provider: z.literal("todoist"),
    apiKey: todoistApiKeySchema,
  }),
  z.object({
    provider: z.literal("ai"),
    apiKey: aiApiKeySchema,
    baseUrl: aiBaseUrlSchema.optional(),
    model: aiModelSchema.optional(),
  }),
]);

export type AddConnectionRequest = z.infer<typeof addConnectionSchema>;

export const removeConnectionSchema = z.object({
  provider: z.enum([
    "intervals",
    "garmin",
    "strava",
    "garminMcp",
    "todoist",
    "googleTasks",
    "googleCalendar",
    "ai",
  ]),
  deleteGoogleCopies: z.boolean().optional(),
});

export function firstFieldError(error: z.ZodError, field: string): string | null {
  for (const issue of error.issues) {
    if (issue.path[0] === field) return issue.message;
  }
  return null;
}
