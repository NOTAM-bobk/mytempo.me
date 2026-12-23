import { z } from "zod";
import {
  deleteAccountEvent,
  saveAccountEvent,
} from "@/lib/account/supabase";
import {
  BRAIN_CATEGORIES,
  BRAIN_DETAIL_MAX,
  BRAIN_FACT_PREFIX,
  BRAIN_TITLE_MAX,
  type BrainCategory,
} from "@/lib/brain";
import { getActivityDateKey } from "@/lib/calendar";
import {
  addDays,
  diffDays,
  isValidDateKey,
  MAX_DATE_KEY,
  MIN_DATE_KEY,
  type DateKey,
} from "@/lib/date-keys";
import {
  clearIntervalsSessionCache,
  isServerCacheEnabled,
} from "@/lib/intervals/cache";
import {
  toPublicActivities,
  toPublicEvent,
  toPublicEvents,
} from "@/lib/intervals/sanitize";
import {
  IntervalsRequestError,
  intervalsGet,
  intervalsWrite,
} from "@/lib/intervals/server";
import {
  eventWriteSchema,
  isMarkerEventCategory,
  normalizeLocalDateTimeValue,
  toUpstreamEventPayload,
  WRITABLE_EVENT_CATEGORIES,
  type EventWriteInput,
  type PlannedEventCategory,
} from "@/lib/planning";
import {
  preferencesPatchSchema,
  type PreferencesPatch,
} from "@/lib/prefs";
import type { SessionPayload } from "@/lib/session";
import {
  cleanActionDetail,
  describeToolCall,
  type ChatAction,
} from "./chat-events";

/**
 * First-party tools the assistant can use for zone2.fyi itself: intervals.icu
 * calendar events, schedule/activity lookups, and browser-stored app settings.
 * Write tools never run inside the chat loop; they wait for confirmation in
 * /api/ai/confirm.
 */

export const APP_TOOL_NAMES = [
  "mytempo_create_calendar_event",
  "mytempo_update_calendar_event",
  "mytempo_delete_calendar_event",
  "mytempo_get_calendar_events",
  "mytempo_get_activities",
  "mytempo_update_preferences",
  "mytempo_save_brain_entry",
  "mytempo_update_brain_entry",
] as const;

export type AppToolName = (typeof APP_TOOL_NAMES)[number];

const APP_TOOL_NAME_SET = new Set<string>(APP_TOOL_NAMES);

const CALENDAR_WRITE_TOOLS: readonly AppToolName[] = [
  "mytempo_create_calendar_event",
  "mytempo_update_calendar_event",
  "mytempo_delete_calendar_event",
];

export const APP_READ_TOOL_NAMES: readonly AppToolName[] = [
  "mytempo_get_calendar_events",
  "mytempo_get_activities",
];

export function isAppToolName(value: string): value is AppToolName {
  return APP_TOOL_NAME_SET.has(value);
}

export function isAppReadToolName(value: string): boolean {
  return APP_READ_TOOL_NAMES.includes(value as AppToolName);
}

/** App tools that make a change and therefore require confirmation. */
export function isConfirmableAppTool(value: string): boolean {
  return (
    CALENDAR_WRITE_TOOLS.includes(value as AppToolName) ||
    value === "mytempo_update_preferences" ||
    value === "mytempo_save_brain_entry" ||
    value === "mytempo_update_brain_entry"
  );
}

/** True when an app tool needs an intervals.icu connection. */
export function requiresIntervalsConnection(value: string): boolean {
  return (
    value !== "mytempo_update_preferences" &&
    value !== "mytempo_save_brain_entry" &&
    value !== "mytempo_update_brain_entry"
  );
}

export function isCalendarWriteTool(value: string): boolean {
  return CALENDAR_WRITE_TOOLS.includes(value as AppToolName);
}

/* -------------------------------------------------------------------------- */
/* Argument schemas                                                           */
/* -------------------------------------------------------------------------- */

const dateKeySchema = z
  .string()
  .trim()
  .refine(
    (value) =>
      isValidDateKey(value) && value >= MIN_DATE_KEY && value <= MAX_DATE_KEY,
    { message: "Use a valid date in YYYY-MM-DD form." },
  );

const localDateTimeSchema = z
  .string()
  .trim()
  .refine((value) => normalizeLocalDateTimeValue(value) !== null, {
    message: "Use a valid date (YYYY-MM-DD) or date and time (YYYY-MM-DDTHH:mm).",
  });

const eventIdSchema = z
  .string()
  .trim()
  .regex(/^[1-9]\d{0,15}$/, { message: "Event id must be a positive number." })
  .refine((value) => Number.isSafeInteger(Number(value)), {
    message: "Event id must be a positive number.",
  });

const eventFields = {
  name: z.string().trim().min(1, "Add a name for this event.").max(160),
  date: localDateTimeSchema,
  category: z.enum(WRITABLE_EVENT_CATEGORIES),
  sport: z.string().trim().max(60).optional(),
  description: z.string().trim().max(1000).optional(),
  durationMinutes: z.number().finite().min(1).max(10080).optional(),
  distanceKm: z.number().finite().gt(0).max(1000).optional(),
  load: z.number().int().min(1).max(10000).optional(),
};

export const createCalendarEventArgsSchema = z
  .object({
    ...eventFields,
    category: z.enum(WRITABLE_EVENT_CATEGORIES).default("WORKOUT"),
  })
  .strict();

export const updateCalendarEventArgsSchema = z
  .object({
    eventId: eventIdSchema,
    ...eventFields,
  })
  .strict();

export const deleteCalendarEventArgsSchema = z
  .object({
    eventId: eventIdSchema,
    name: z.string().trim().min(1).max(160).optional(),
    date: z.string().trim().max(32).optional(),
  })
  .strict();

export const getCalendarEventsArgsSchema = z
  .object({
    oldest: dateKeySchema,
    newest: dateKeySchema,
  })
  .strict();

export const getActivitiesArgsSchema = z
  .object({
    oldest: dateKeySchema.optional(),
    newest: dateKeySchema.optional(),
    limit: z.number().int().min(1).max(50).optional(),
  })
  .strict();

export const brainEntryArgsSchema = z
  .object({
    title: z
      .string()
      .trim()
      .min(1, "Add a short title for the brain note.")
      .max(BRAIN_TITLE_MAX),
    detail: z
      .string()
      .trim()
      .min(1, "Add the detail to save in the brain.")
      .max(BRAIN_DETAIL_MAX),
    category: z.enum(BRAIN_CATEGORIES).default("other"),
  })
  .strict();

export type BrainEntryInput = {
  title: string;
  detail: string;
  category: BrainCategory;
};

export const brainUpdateArgsSchema = z
  .object({
    id: z
      .string()
      .trim()
      .min(1, "Choose the brain note to edit.")
      .max(80)
      .refine((value) => !value.startsWith(BRAIN_FACT_PREFIX), {
        message: "Activity facts update automatically and cannot be edited.",
      }),
    title: z
      .string()
      .trim()
      .min(1, "Add a short title for the brain note.")
      .max(BRAIN_TITLE_MAX),
    detail: z
      .string()
      .trim()
      .min(1, "Add the detail to save in the brain.")
      .max(BRAIN_DETAIL_MAX),
    category: z.enum(BRAIN_CATEGORIES).optional(),
  })
  .strict();

export type BrainUpdateInput = {
  id: string;
  title: string;
  detail: string;
  category?: BrainCategory;
};

/* -------------------------------------------------------------------------- */
/* Validation helpers                                                         */
/* -------------------------------------------------------------------------- */

function firstIssueMessage(error: z.ZodError, fallback: string): string {
  const issue = error.issues[0];
  if (!issue) return fallback;
  return issue.message || fallback;
}

type EventArgs = {
  name: string;
  date: string;
  category: PlannedEventCategory;
  sport?: string;
  description?: string;
  durationMinutes?: number;
  distanceKm?: number;
  load?: number;
};

function buildEventWriteInput(
  args: EventArgs,
): { ok: true; input: EventWriteInput } | { ok: false; error: string } {
  const startDateLocal = normalizeLocalDateTimeValue(args.date);
  if (!startDateLocal) {
    return {
      ok: false,
      error: "Use a valid date (YYYY-MM-DD) or date and time (YYYY-MM-DDTHH:mm).",
    };
  }
  const marker = isMarkerEventCategory(args.category);
  if (
    marker &&
    (args.sport !== undefined ||
      args.durationMinutes !== undefined ||
      args.distanceKm !== undefined ||
      args.load !== undefined)
  ) {
    return {
      ok: false,
      error: "Notes and calendar markers do not have a sport or target values.",
    };
  }
  const parsed = eventWriteSchema.safeParse({
    category: args.category,
    type: marker ? null : (args.sport?.trim() || "Run"),
    name: args.name,
    description: args.description ?? null,
    startDateLocal,
    endDateLocal: null,
    plannedTimeSeconds: marker
      ? null
      : args.durationMinutes !== undefined
        ? Math.round(args.durationMinutes * 60)
        : null,
    plannedDistanceMeters: marker
      ? null
      : args.distanceKm !== undefined
        ? Math.round(args.distanceKm * 1000 * 100) / 100
        : null,
    plannedLoad: marker ? null : (args.load ?? null),
  });
  if (!parsed.success) {
    return {
      ok: false,
      error: firstIssueMessage(parsed.error, "Check the event details."),
    };
  }
  return { ok: true, input: parsed.data };
}

export type CalendarWritePlan =
  | { kind: "create"; input: EventWriteInput }
  | { kind: "update"; eventId: string; input: EventWriteInput }
  | { kind: "delete"; eventId: string; name: string | null };

export type CalendarWriteValidation =
  | { ok: true; plan: CalendarWritePlan; args: Record<string, unknown> }
  | { ok: false; error: string };

/** Validate and normalize arguments for a calendar write tool. */
export function validateCalendarEventArgs(
  tool: string,
  rawArgs: Record<string, unknown>,
): CalendarWriteValidation {
  if (tool === "mytempo_create_calendar_event") {
    const parsed = createCalendarEventArgsSchema.safeParse(rawArgs);
    if (!parsed.success) {
      return {
        ok: false,
        error: firstIssueMessage(parsed.error, "Check the event details."),
      };
    }
    const built = buildEventWriteInput(parsed.data);
    if (!built.ok) return built;
    return {
      ok: true,
      plan: { kind: "create", input: built.input },
      args: { ...parsed.data },
    };
  }

  if (tool === "mytempo_update_calendar_event") {
    const parsed = updateCalendarEventArgsSchema.safeParse(rawArgs);
    if (!parsed.success) {
      return {
        ok: false,
        error: firstIssueMessage(parsed.error, "Check the event details."),
      };
    }
    const built = buildEventWriteInput(parsed.data);
    if (!built.ok) return built;
    return {
      ok: true,
      plan: { kind: "update", eventId: parsed.data.eventId, input: built.input },
      args: { ...parsed.data },
    };
  }

  if (tool === "mytempo_delete_calendar_event") {
    const parsed = deleteCalendarEventArgsSchema.safeParse(rawArgs);
    if (!parsed.success) {
      return {
        ok: false,
        error: firstIssueMessage(parsed.error, "Check the event id."),
      };
    }
    return {
      ok: true,
      plan: {
        kind: "delete",
        eventId: parsed.data.eventId,
        name: parsed.data.name ?? null,
      },
      args: { ...parsed.data },
    };
  }

  return { ok: false, error: "This tool is not a calendar change." };
}

export type PreferencesPatchResult =
  | { ok: true; patch: PreferencesPatch }
  | { ok: false; error: string };

/**
 * Validate a partial app-settings update. Unknown keys and empty patches are
 * rejected. Only keys supplied by the caller are returned, so omitted fields
 * do not pick up schema defaults.
 */
export function parsePreferencesPatch(
  raw: Record<string, unknown>,
): PreferencesPatchResult {
  const keys = Object.keys(raw);
  if (keys.length === 0) {
    return { ok: false, error: "Choose at least one setting to change." };
  }
  const parsed = preferencesPatchSchema.safeParse(raw);
  if (!parsed.success) {
    return {
      ok: false,
      error: firstIssueMessage(parsed.error, "Check the settings and try again."),
    };
  }
  const data = parsed.data as Record<string, unknown>;
  const patch: Record<string, unknown> = {};
  for (const key of keys) {
    if (Object.prototype.hasOwnProperty.call(data, key) && data[key] !== undefined) {
      patch[key] = data[key];
    }
  }
  if (Object.keys(patch).length === 0) {
    return { ok: false, error: "Choose at least one setting to change." };
  }
  return { ok: true, patch: patch as PreferencesPatch };
}

export type PreparedAppAction =
  | {
      ok: true;
      tool: AppToolName;
      arguments: Record<string, unknown>;
      label: string;
    }
  | { ok: false; error: string };

/** Validate first-party write arguments and build the pending action data. */
export function prepareAppWriteAction(
  tool: string,
  rawArgs: Record<string, unknown>,
): PreparedAppAction {
  if (!isAppToolName(tool)) {
    return { ok: false, error: "This action is not available." };
  }
  if (tool === "mytempo_update_preferences") {
    const parsed = parsePreferencesPatch(rawArgs);
    if (!parsed.ok) return parsed;
    const args = parsed.patch as Record<string, unknown>;
    return { ok: true, tool, arguments: args, label: describeToolCall(tool, args) };
  }
  if (tool === "mytempo_save_brain_entry") {
    const parsed = brainEntryArgsSchema.safeParse(rawArgs);
    if (!parsed.success) {
      return {
        ok: false,
        error: firstIssueMessage(parsed.error, "Check the brain note."),
      };
    }
    const args: Record<string, unknown> = { ...parsed.data };
    return { ok: true, tool, arguments: args, label: describeToolCall(tool, args) };
  }
  if (tool === "mytempo_update_brain_entry") {
    const parsed = brainUpdateArgsSchema.safeParse(rawArgs);
    if (!parsed.success) {
      return {
        ok: false,
        error: firstIssueMessage(parsed.error, "Check the brain note."),
      };
    }
    const args: Record<string, unknown> = { ...parsed.data };
    return { ok: true, tool, arguments: args, label: describeToolCall(tool, args) };
  }
  if (isCalendarWriteTool(tool)) {
    const validated = validateCalendarEventArgs(tool, rawArgs);
    if (!validated.ok) return validated;
    return {
      ok: true,
      tool,
      arguments: validated.args,
      label: describeToolCall(tool, validated.args),
    };
  }
  return { ok: false, error: "This action does not make changes." };
}

/* -------------------------------------------------------------------------- */
/* OpenAI tool definitions                                                    */
/* -------------------------------------------------------------------------- */

export type AppToolDefinition = {
  type: "function";
  function: {
    name: AppToolName;
    description: string;
    parameters: Record<string, unknown>;
  };
};

const EVENT_FIELD_PROPERTIES = {
  name: { type: "string", description: "Short event title, up to 160 characters." },
  date: {
    type: "string",
    description:
      "Start date in YYYY-MM-DD form, or YYYY-MM-DDTHH:mm for a timed start.",
  },
  category: {
    type: "string",
    enum: [...WRITABLE_EVENT_CATEGORIES],
    description:
      "WORKOUT for training sessions, RACE_A/B/C for races, TARGET for goals, PLAN for training phases, HOLIDAY/SICK/INJURED for calendar markers, NOTE for notes.",
  },
  sport: {
    type: "string",
    description:
      'Activity type for workouts, races, goals, and phases: for example "Run", "TrailRun", "Ride", "VirtualRide", "GravelRide", "Swim", "WeightTraining", "Hike", or "Other". Defaults to "Run". Do not set for notes or calendar markers.',
  },
  description: {
    type: "string",
    description: "Optional coaching notes or steps, up to 1000 characters.",
  },
  durationMinutes: {
    type: "number",
    description: "Optional planned duration in minutes.",
  },
  distanceKm: {
    type: "number",
    description: "Optional planned distance in kilometers.",
  },
  load: {
    type: "integer",
    description: "Optional planned training load.",
  },
} as const;

const CALENDAR_TOOL_DEFINITIONS: AppToolDefinition[] = [
  {
    type: "function",
    function: {
      name: "mytempo_create_calendar_event",
      description:
        "Prepare a new event on the athlete's intervals.icu calendar: a planned workout, race, or note. The event is held for the athlete's confirmation and is not saved until they confirm. Use YYYY-MM-DD dates.",
      parameters: {
        type: "object",
        additionalProperties: false,
        properties: EVENT_FIELD_PROPERTIES,
        required: ["name", "date"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "mytempo_update_calendar_event",
      description:
        "Prepare changes to an existing intervals.icu calendar event. This replaces all editable fields, so pass the full event details: omitted optional fields (sport, description, durationMinutes, distanceKm, load) are cleared. Find the eventId with mytempo_get_calendar_events first. Held for confirmation.",
      parameters: {
        type: "object",
        additionalProperties: false,
        properties: {
          eventId: {
            type: "string",
            description: "Numeric event id from mytempo_get_calendar_events.",
          },
          ...EVENT_FIELD_PROPERTIES,
          category: EVENT_FIELD_PROPERTIES.category,
        },
        required: ["eventId", "name", "date", "category"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "mytempo_delete_calendar_event",
      description:
        "Prepare to delete an event from the athlete's intervals.icu calendar. Find the eventId with mytempo_get_calendar_events first. Held for confirmation.",
      parameters: {
        type: "object",
        additionalProperties: false,
        properties: {
          eventId: {
            type: "string",
            description: "Numeric event id from mytempo_get_calendar_events.",
          },
          name: {
            type: "string",
            description: "Optional event name to show on the confirmation card.",
          },
          date: {
            type: "string",
            description: "Optional event date to show on the confirmation card.",
          },
        },
        required: ["eventId"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "mytempo_get_calendar_events",
      description:
        "Read calendar events from intervals.icu for a date range of up to 92 days. Returns event ids, names, dates, categories, sports, and targets. Use this to answer schedule questions or to look up an event before updating or deleting it.",
      parameters: {
        type: "object",
        additionalProperties: false,
        properties: {
          oldest: {
            type: "string",
            description: "First day of the range in YYYY-MM-DD form.",
          },
          newest: {
            type: "string",
            description: "Last day of the range in YYYY-MM-DD form (inclusive).",
          },
        },
        required: ["oldest", "newest"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "mytempo_get_activities",
      description:
        "Read completed activities from intervals.icu for a date range of up to 92 days. Defaults to the last 30 days. Returns activity ids, dates, sports, names, duration, distance, load, and heart rate.",
      parameters: {
        type: "object",
        additionalProperties: false,
        properties: {
          oldest: {
            type: "string",
            description: "First day of the range in YYYY-MM-DD form.",
          },
          newest: {
            type: "string",
            description: "Last day of the range in YYYY-MM-DD form (inclusive).",
          },
          limit: {
            type: "integer",
            minimum: 1,
            maximum: 50,
            description: "Maximum number of newest activities to return. Default 15.",
          },
        },
      },
    },
  },
];

const PREFERENCES_TOOL_DEFINITION: AppToolDefinition = {
  type: "function",
  function: {
    name: "mytempo_update_preferences",
    description:
      "Prepare changes to the athlete's zone2.fyi app settings stored in their browser: theme, accent color, background color, units, first day of week, default calendar view, sidebar visibility, calendar display, offline snapshot, and progress options. Include only the settings to change. hiddenNavItems replaces the full list of sidebar items to hide, so include every item that should stay hidden. Held for confirmation.",
    parameters: {
      type: "object",
      additionalProperties: false,
      properties: {
        theme: {
          type: "string",
          enum: ["system", "light", "dark"],
          description: "App color theme.",
        },
        accent: {
          type: "string",
          enum: ["neutral", "papaya", "teal", "blue", "violet", "rose"],
          description: "App accent color.",
        },
        background: {
          type: "string",
          enum: ["default", "sand", "sage", "sky", "lavender", "rose"],
          description: "Page background color tint.",
        },
        units: {
          type: ["string", "null"],
          enum: ["metric", "imperial", null],
          description:
            'Unit system. Use null to follow the athlete\'s intervals.icu profile default.',
        },
        firstDayOfWeek: {
          type: "integer",
          enum: [0, 1],
          description: "0 for Sunday, 1 for Monday.",
        },
        defaultCalendarView: {
          type: "string",
          enum: ["week", "month", "agenda"],
          description: "Calendar view that opens first.",
        },
        sidebarCollapsed: {
          type: "boolean",
          description: "True to collapse the desktop sidebar to icons.",
        },
        calendarShowActivities: {
          type: "boolean",
          description: "Show completed activities on the calendar.",
        },
        calendarShowPlanned: {
          type: "boolean",
          description: "Show planned events on the calendar.",
        },
        calendarShowNotes: {
          type: "boolean",
          description: "Show notes on the calendar.",
        },
        calendarShowMetrics: {
          type: "boolean",
          description: "Show daily metrics on the calendar.",
        },
        offlineSnapshot: {
          type: "boolean",
          description: "Save a read-only offline snapshot on this device.",
        },
        progressEnabled: {
          type: "boolean",
          description: "Enable Progress and Achievements.",
        },
        progressInlineBadges: {
          type: "boolean",
          description: "Show the inline weekly progress pill in the calendar.",
        },
        hiddenNavItems: {
          type: "array",
          items: {
            type: "string",
            enum: [
              "calendar",
              "activities",
              "fitness",
              "recovery",
              "tools",
              "progress",
              "messages",
              "ai",
              "brain",
              "automation",
              "planning",
            ],
          },
          description:
            "Complete list of sidebar items to hide. Available ids: calendar, activities, fitness, recovery, tools, progress, messages, ai, brain, automation, planning.",
        },
      },
    },
  },
};

const BRAIN_TOOL_DEFINITION: AppToolDefinition = {
  type: "function",
  function: {
    name: "mytempo_save_brain_entry",
    description:
      "Prepare a new note for the athlete's Athlete Brain: a lasting fact, preference, goal, injury, routine, or other context about the athlete. Use this when the athlete asks you to remember something about themselves. Held for confirmation; the note is saved in their browser.",
    parameters: {
      type: "object",
      additionalProperties: false,
      properties: {
        title: {
          type: "string",
          description: `Short label for the note, up to ${BRAIN_TITLE_MAX} characters.`,
        },
        detail: {
          type: "string",
          description: `The fact or context to remember, up to ${BRAIN_DETAIL_MAX} characters.`,
        },
        category: {
          type: "string",
          enum: [...BRAIN_CATEGORIES],
          description:
            "Best fit: profile, training, health, goals, preferences, or other.",
        },
      },
      required: ["title", "detail", "category"],
    },
  },
};

const BRAIN_UPDATE_TOOL_DEFINITION: AppToolDefinition = {
  type: "function",
  function: {
    name: "mytempo_update_brain_entry",
    description:
      "Prepare an edit to an existing Athlete Brain note saved by the athlete or by you. Pass the note id from the Athlete Brain list, plus the full new title and detail; add category only when it should change. Do not use this for activity facts, which update automatically. Held for confirmation; the edit is saved in their browser.",
    parameters: {
      type: "object",
      additionalProperties: false,
      properties: {
        id: {
          type: "string",
          description: "Note id from the Athlete Brain list.",
        },
        title: {
          type: "string",
          description: `Short label for the note, up to ${BRAIN_TITLE_MAX} characters.`,
        },
        detail: {
          type: "string",
          description: `The full note text, up to ${BRAIN_DETAIL_MAX} characters.`,
        },
        category: {
          type: "string",
          enum: [...BRAIN_CATEGORIES],
          description:
            "Best fit: profile, training, health, goals, preferences, or other. Omit to keep the current category.",
        },
      },
      required: ["id", "title", "detail"],
    },
  },
};

/**
 * Tool definitions shown to the model. Calendar tools need an intervals.icu
 * connection; preference and brain tools work in every session.
 */
export function buildAppToolDefinitions(options: {
  hasIntervals: boolean;
}): AppToolDefinition[] {
  return [
    ...(options.hasIntervals ? CALENDAR_TOOL_DEFINITIONS : []),
    PREFERENCES_TOOL_DEFINITION,
    BRAIN_TOOL_DEFINITION,
    BRAIN_UPDATE_TOOL_DEFINITION,
  ];
}

/* -------------------------------------------------------------------------- */
/* Read tools                                                                 */
/* -------------------------------------------------------------------------- */

const READ_RANGE_MAX_DAYS = 92;
const MAX_EVENT_RESULTS = 40;
const MAX_ACTIVITY_RESULTS = 50;

export type AppToolContext = {
  session: Pick<SessionPayload, "sid" | "apiKey" | "athleteId" | "demo">;
  today: DateKey;
  signal?: AbortSignal;
};

export type AppReadResult = { ok: boolean; text: string };

export function intervalsActionDetail(error: unknown): string {
  if (error instanceof IntervalsRequestError) {
    switch (error.kind) {
      case "unauthorized":
        return "intervals.icu rejected the API key. Reconnect intervals.icu in Settings.";
      case "forbidden":
        return "This intervals.icu key cannot change that athlete.";
      case "not_found":
        return "That item was not found in intervals.icu. It may have been deleted already.";
      case "rate_limited":
        return "intervals.icu is rate limiting requests. Wait a minute, then try again.";
      case "network":
        return "Could not reach intervals.icu. Check your connection, then try again.";
      case "invalid_response":
      case "upstream":
        return "intervals.icu could not complete this request. Try again.";
    }
  }
  return "intervals.icu could not complete this request. Try again.";
}

function checkRange(
  oldest: DateKey,
  newest: DateKey,
): string | null {
  if (oldest > newest) {
    return "The start date must be on or before the end date.";
  }
  if (diffDays(newest, oldest) > READ_RANGE_MAX_DAYS) {
    return `Ask for a range of ${READ_RANGE_MAX_DAYS} days or fewer.`;
  }
  return null;
}

function compactEvent(event: {
  id: string;
  startDateLocal: string | null;
  category: string;
  type: string | null;
  name: string;
  description: string | null;
  plannedTimeSeconds: number | null;
  plannedDistanceMeters: number | null;
  plannedLoad: number | null;
}): Record<string, unknown> {
  return {
    id: event.id,
    date: event.startDateLocal,
    category: event.category,
    name: event.name,
    sport: event.type,
    description: event.description ? event.description.slice(0, 240) : null,
    durationSeconds: event.plannedTimeSeconds,
    distanceMeters: event.plannedDistanceMeters,
    load: event.plannedLoad,
  };
}

async function readCalendarEvents(
  args: Record<string, unknown>,
  ctx: AppToolContext,
): Promise<AppReadResult> {
  const parsed = getCalendarEventsArgsSchema.safeParse(args);
  if (!parsed.success) {
    return {
      ok: false,
      text: `Error: ${firstIssueMessage(parsed.error, "Check the date range.")}`,
    };
  }
  const rangeError = checkRange(parsed.data.oldest, parsed.data.newest);
  if (rangeError) return { ok: false, text: `Error: ${rangeError}` };
  const apiKey = ctx.session.apiKey;
  const athleteId = ctx.session.athleteId;
  if (!apiKey || !athleteId) {
    return {
      ok: false,
      text: "Error: intervals.icu is not connected. Ask the athlete to connect it in Settings.",
    };
  }
  try {
    const raw = await intervalsGet(
      `/athlete/${encodeURIComponent(athleteId)}/events`,
      apiKey,
      {
        query: { oldest: parsed.data.oldest, newest: parsed.data.newest },
        signal: ctx.signal,
      },
    );
    const events = toPublicEvents(raw);
    if (!events) throw new IntervalsRequestError("invalid_response");
    const sorted = [...events].sort((a, b) =>
      (a.startDateLocal ?? "").localeCompare(b.startDateLocal ?? ""),
    );
    const compact = sorted.slice(0, MAX_EVENT_RESULTS).map(compactEvent);
    return {
      ok: true,
      text: JSON.stringify({
        oldest: parsed.data.oldest,
        newest: parsed.data.newest,
        total: events.length,
        events: compact,
      }),
    };
  } catch (error) {
    return { ok: false, text: `Error: ${intervalsActionDetail(error)}` };
  }
}

async function readActivities(
  args: Record<string, unknown>,
  ctx: AppToolContext,
): Promise<AppReadResult> {
  const parsed = getActivitiesArgsSchema.safeParse(args);
  if (!parsed.success) {
    return {
      ok: false,
      text: `Error: ${firstIssueMessage(parsed.error, "Check the date range.")}`,
    };
  }
  const newest = parsed.data.newest ?? ctx.today;
  const oldest = parsed.data.oldest ?? addDays(newest, -30);
  const rangeError = checkRange(oldest, newest);
  if (rangeError) return { ok: false, text: `Error: ${rangeError}` };
  const apiKey = ctx.session.apiKey;
  const athleteId = ctx.session.athleteId;
  if (!apiKey || !athleteId) {
    return {
      ok: false,
      text: "Error: intervals.icu is not connected. Ask the athlete to connect it in Settings.",
    };
  }
  const limit = Math.min(parsed.data.limit ?? 15, MAX_ACTIVITY_RESULTS);
  try {
    const raw = await intervalsGet(
      `/athlete/${encodeURIComponent(athleteId)}/activities`,
      apiKey,
      { query: { oldest, newest }, signal: ctx.signal },
    );
    const activities = toPublicActivities(raw);
    if (!activities) throw new IntervalsRequestError("invalid_response");
    const sorted = [...activities].sort((a, b) =>
      (getActivityDateKey(b) ?? "").localeCompare(getActivityDateKey(a) ?? ""),
    );
    const compact = sorted.slice(0, limit).map((activity) => ({
      id: activity.id,
      date: getActivityDateKey(activity),
      type: activity.type,
      name: activity.name,
      movingTimeSeconds: activity.movingTimeSeconds,
      distanceMeters: activity.distanceMeters,
      trainingLoad: activity.trainingLoad,
      averageHeartRate: activity.averageHeartRate,
      averageWatts: activity.averageWatts,
    }));
    return {
      ok: true,
      text: JSON.stringify({
        oldest,
        newest,
        total: activities.length,
        activities: compact,
      }),
    };
  } catch (error) {
    return { ok: false, text: `Error: ${intervalsActionDetail(error)}` };
  }
}

/** Execute a read-only first-party tool during the chat tool loop. */
export async function executeAppReadTool(
  tool: string,
  args: Record<string, unknown>,
  ctx: AppToolContext,
): Promise<AppReadResult> {
  if (tool === "mytempo_get_calendar_events") {
    return readCalendarEvents(args, ctx);
  }
  if (tool === "mytempo_get_activities") {
    return readActivities(args, ctx);
  }
  return { ok: false, text: `Error: Tool ${tool} is not available.` };
}

/* -------------------------------------------------------------------------- */
/* Confirmed writes                                                           */
/* -------------------------------------------------------------------------- */

export type AppActionSession = Pick<
  SessionPayload,
  "sid" | "apiKey" | "athleteId" | "demo" | "account"
>;

function eventDayLabel(input: EventWriteInput): string {
  return input.startDateLocal.slice(0, 10);
}

/**
 * Run one first-party action the athlete confirmed. Calendar writes go to
 * intervals.icu (and are refused in demo sessions); settings changes are
 * handed back to the browser to apply locally.
 */
export async function executeConfirmedAppAction(
  session: AppActionSession,
  action: { tool: string; arguments: Record<string, unknown> },
  options: { signal?: AbortSignal } = {},
): Promise<ChatAction> {
  const tool = action.tool;
  const rawLabel = describeToolCall(tool, action.arguments);

  if (tool === "mytempo_update_preferences") {
    const parsed = parsePreferencesPatch(action.arguments);
    if (!parsed.ok) {
      return { tool, label: rawLabel, ok: false, detail: parsed.error };
    }
    const patchArgs = parsed.patch as Record<string, unknown>;
    return {
      tool,
      label: describeToolCall(tool, patchArgs),
      ok: true,
      detail: "Settings saved on this device.",
      preferences: parsed.patch,
    };
  }

  if (tool === "mytempo_save_brain_entry") {
    const parsed = brainEntryArgsSchema.safeParse(action.arguments);
    if (!parsed.success) {
      return {
        tool,
        label: rawLabel,
        ok: false,
        detail: firstIssueMessage(parsed.error, "Check the brain note."),
      };
    }
    const args: Record<string, unknown> = { ...parsed.data };
    const brain: BrainEntryInput = parsed.data;
    return {
      tool,
      label: describeToolCall(tool, args),
      ok: true,
      detail: "Saved to your Athlete Brain.",
      brain,
    };
  }

  if (tool === "mytempo_update_brain_entry") {
    const parsed = brainUpdateArgsSchema.safeParse(action.arguments);
    if (!parsed.success) {
      return {
        tool,
        label: rawLabel,
        ok: false,
        detail: firstIssueMessage(parsed.error, "Check the brain note."),
      };
    }
    const args: Record<string, unknown> = { ...parsed.data };
    const brainEdit: BrainUpdateInput = parsed.data;
    return {
      tool,
      label: describeToolCall(tool, args),
      ok: true,
      detail: "Updated in your Athlete Brain.",
      brainEdit,
    };
  }

  if (!isCalendarWriteTool(tool)) {
    return {
      tool,
      label: rawLabel,
      ok: false,
      detail: "This action cannot be confirmed from the assistant.",
    };
  }

  if (session.demo) {
    return {
      tool,
      label: rawLabel,
      ok: false,
      detail:
        "Demo mode is read-only. Connect your intervals.icu account to change your calendar.",
    };
  }

  if (!session.apiKey || !session.athleteId) {
    return {
      tool,
      label: rawLabel,
      ok: false,
      detail: "Connect intervals.icu in Settings to change your calendar.",
    };
  }

  const validated = validateCalendarEventArgs(tool, action.arguments);
  if (!validated.ok) {
    return { tool, label: rawLabel, ok: false, detail: validated.error };
  }
  const label = describeToolCall(tool, validated.args);
  const plan = validated.plan;
  const apiKey = session.apiKey;
  const athleteBase = `/athlete/${encodeURIComponent(session.athleteId)}/events`;

  try {
    if (plan.kind === "delete") {
      await intervalsWrite("DELETE", `${athleteBase}/${plan.eventId}`, apiKey, {
        signal: options.signal,
      });
      if (session.account) {
        await deleteAccountEvent(session.account.id, plan.eventId).catch(
          () => undefined,
        );
      }
      if (isServerCacheEnabled()) clearIntervalsSessionCache(session.sid);
      return {
        tool,
        label,
        ok: true,
        detail: cleanActionDetail(
          plan.name
            ? `Deleted calendar event "${plan.name}".`
            : "Deleted calendar event.",
          "Deleted calendar event.",
        ),
      };
    }

    const payload = toUpstreamEventPayload(plan.input, plan.kind);
    const raw =
      plan.kind === "create"
        ? await intervalsWrite("POST", athleteBase, apiKey, {
            query: { upsertOnUid: "false" },
            body: payload,
            signal: options.signal,
          })
        : await intervalsWrite(
            "PUT",
            `${athleteBase}/${plan.eventId}`,
            apiKey,
            { body: payload, signal: options.signal },
          );
    const event = toPublicEvent(raw);
    if (!event) throw new IntervalsRequestError("invalid_response");
    if (session.account) {
      await saveAccountEvent(session.account.id, event).catch(() => undefined);
    }
    if (isServerCacheEnabled()) clearIntervalsSessionCache(session.sid);
    const day = eventDayLabel(plan.input);
    return {
      tool,
      label,
      ok: true,
      detail: cleanActionDetail(
        plan.kind === "create"
          ? `Created "${plan.input.name}" on ${day}.`
          : `Updated "${plan.input.name}" on ${day}.`,
        plan.kind === "create"
          ? "Calendar event created."
          : "Calendar event updated.",
      ),
    };
  } catch (error) {
    return { tool, label, ok: false, detail: intervalsActionDetail(error) };
  }
}
