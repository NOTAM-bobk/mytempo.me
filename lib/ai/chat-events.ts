import {
  isWorkoutCreateTool,
  isWorkoutScheduleTool,
} from "@/lib/garmin-mcp/tools";
import type { BrainCategory } from "@/lib/brain";
import type { PreferencesPatch } from "@/lib/prefs";

export type ChatImageAttachment = {
  kind: "image";
  name: string;
  mimeType: "image/png" | "image/jpeg" | "image/webp" | "image/gif";
  dataUrl: string;
};

export type ChatFileAttachment = {
  kind: "file";
  name: string;
  mimeType: string;
  text: string;
};

export type ChatAttachment = ChatImageAttachment | ChatFileAttachment;

/** Attachment name and kind kept in saved chat history. */
export type ChatAttachmentSummary = {
  kind: ChatAttachment["kind"];
  name: string;
};

export type ChatMessage = {
  role: "user" | "assistant";
  content: string;
  /** Images and text files sent with a user message. */
  attachments?: ChatAttachment[];
};

export type ChatAction = {
  tool: string;
  label: string;
  ok: boolean;
  detail: string;
  /** Set when a confirmed settings change should be applied in the browser. */
  preferences?: PreferencesPatch;
  /** Set when a confirmed Athlete Brain note should be saved in the browser. */
  brain?: { title: string; detail: string; category: BrainCategory };
  /** Set when a confirmed Athlete Brain note edit should be applied in the browser. */
  brainEdit?: {
    id: string;
    title: string;
    detail: string;
    category?: BrainCategory;
  };
};

export type PendingAction = {
  id: string;
  tool: string;
  label: string;
  arguments: Record<string, unknown>;
};

export type ChatResult = {
  reply: string;
  actions: ChatAction[];
  pending: PendingAction[];
};

export type ChatErrorPayload = {
  status: number;
  code: string;
  message: string;
  retryAfterSeconds?: number;
};

export type ChatStreamEvent =
  | { type: "status"; label: string }
  | { type: "delta"; text: string }
  | { type: "done"; result: ChatResult }
  | { type: "error"; error: ChatErrorPayload };

function shortValue(value: unknown, maxLength: number): string | null {
  if (typeof value === "number" && Number.isFinite(value)) {
    return String(value);
  }
  if (typeof value !== "string") return null;
  const cleaned = value.replace(/\s+/g, " ").trim();
  return cleaned ? cleaned.slice(0, maxLength) : null;
}

function firstArgument(
  args: Record<string, unknown>,
  keys: readonly string[],
): string | null {
  for (const key of keys) {
    if (!(key in args)) continue;
    const value = shortValue(args[key], 80);
    if (value) return value;
  }
  return null;
}

const NAV_ITEM_LABELS: Record<string, string> = {
  calendar: "Calendar",
  activities: "Activities",
  fitness: "Fitness & wellness",
  recovery: "Recovery",
  tools: "Tools",
  progress: "Progress",
  messages: "Messages",
  ai: "AI Coach",
  brain: "Athlete Brain",
  automation: "Automation",
  planning: "Planning",
};

function preferenceValue(value: unknown): string {
  return typeof value === "string" ? value : String(value);
}

/** Plain-language summary of a partial settings change. */
export function describePreferencePatch(patch: PreferencesPatch): string {
  const parts: string[] = [];
  for (const [key, value] of Object.entries(patch)) {
    switch (key) {
      case "theme":
        parts.push(`theme set to ${preferenceValue(value)}`);
        break;
      case "accent":
        parts.push(`accent color set to ${preferenceValue(value)}`);
        break;
      case "background":
        parts.push(`background color set to ${preferenceValue(value)}`);
        break;
      case "units":
        parts.push(
          value === null
            ? "units follow profile default"
            : `units set to ${preferenceValue(value)}`,
        );
        break;
      case "firstDayOfWeek":
        parts.push(value === 1 ? "week starts on Monday" : "week starts on Sunday");
        break;
      case "defaultCalendarView":
        parts.push(`calendar view set to ${preferenceValue(value)}`);
        break;
      case "sidebarCollapsed":
        parts.push(value ? "collapse sidebar" : "expand sidebar");
        break;
      case "calendarShowActivities":
        parts.push(
          value ? "show calendar activities" : "hide calendar activities",
        );
        break;
      case "calendarShowPlanned":
        parts.push(value ? "show planned events" : "hide planned events");
        break;
      case "calendarShowNotes":
        parts.push(value ? "show calendar notes" : "hide calendar notes");
        break;
      case "calendarShowMetrics":
        parts.push(value ? "show daily metrics" : "hide daily metrics");
        break;
      case "offlineSnapshot":
        parts.push(
          value ? "turn offline snapshot on" : "turn offline snapshot off",
        );
        break;
      case "progressEnabled":
        parts.push(value ? "turn progress on" : "turn progress off");
        break;
      case "progressInlineBadges":
        parts.push(
          value
            ? "turn inline progress badges on"
            : "turn inline progress badges off",
        );
        break;
      case "chatMascotPose":
        parts.push(`chat hare pose set to ${preferenceValue(value)}`);
        break;
      case "hiddenNavItems": {
        const items = Array.isArray(value) ? value : [];
        if (items.length === 0) {
          parts.push("show all sidebar items");
        } else {
          const names = items.map(
            (item) => NAV_ITEM_LABELS[String(item)] ?? String(item),
          );
          parts.push(`hide in sidebar: ${names.join(", ")}`);
        }
        break;
      }
      default:
        parts.push(`${key} changed`);
    }
  }
  return parts.join(", ");
}

const LOCAL_TOOL_LABELS: Record<string, string> = {
  get_training_overview: "Get training overview",
  get_recent_activities: "Get recent activities",
  get_activity_detail: "Get activity detail",
  get_planned_events: "Get planned events",
  get_wellness: "Get wellness",
  get_zones: "Get zones",
  predict_race_times: "Predict race times",
  calculate_splits: "Calculate splits",
  analyze_training_load: "Analyze training load",
  get_personal_bests: "Get personal bests",
};

function describeLocalToolCall(
  name: string,
  args: Record<string, unknown>,
): string | null {
  const base = LOCAL_TOOL_LABELS[name];
  if (!base) return null;
  if (name === "get_activity_detail") {
    const value =
      firstArgument(args, ["query", "activity_id", "id"]) ;
    return value ? `${base}: ${value}` : base;
  }
  if (name === "get_recent_activities") {
    const sport = firstArgument(args, ["sport"]);
    return sport ? `${base} (${sport.toLowerCase()})` : base;
  }
  if (name === "get_zones" || name === "get_personal_bests") {
    const sport = firstArgument(args, ["sport"]);
    return sport ? `${base} (${sport.toLowerCase()})` : base;
  }
  return base;
}

/** Short, plain-language label for a tool call shown to the athlete. */
export function describeToolCall(
  name: string,
  args: Record<string, unknown>,
): string {
  if (name === "mytempo_create_calendar_event") {
    const eventName = firstArgument(args, ["name"]);
    const date = firstArgument(args, ["date"]);
    if (eventName && date) return `Create calendar event: ${eventName} on ${date}`;
    if (eventName) return `Create calendar event: ${eventName}`;
    return "Create calendar event";
  }
  if (name === "mytempo_update_calendar_event") {
    const eventName = firstArgument(args, ["name"]);
    const date = firstArgument(args, ["date"]);
    if (eventName && date) return `Update calendar event: ${eventName} on ${date}`;
    if (eventName) return `Update calendar event: ${eventName}`;
    return "Update calendar event";
  }
  if (name === "mytempo_delete_calendar_event") {
    const eventName = firstArgument(args, ["name"]);
    const eventId = firstArgument(args, ["eventId", "id"]);
    const date = firstArgument(args, ["date"]);
    if (eventName && date) return `Delete calendar event: ${eventName} on ${date}`;
    if (eventName) return `Delete calendar event: ${eventName}`;
    if (eventId) return `Delete calendar event #${eventId}`;
    return "Delete calendar event";
  }
  if (name === "mytempo_get_calendar_events") {
    const oldest = firstArgument(args, ["oldest"]);
    const newest = firstArgument(args, ["newest"]);
    return oldest && newest
      ? `Check calendar ${oldest} to ${newest}`
      : "Check calendar events";
  }
  if (name === "mytempo_get_activities") {
    const oldest = firstArgument(args, ["oldest"]);
    const newest = firstArgument(args, ["newest"]);
    return oldest && newest
      ? `Check activities ${oldest} to ${newest}`
      : "Check recent activities";
  }
  if (name === "mytempo_update_preferences") {
    const summary = describePreferencePatch(args as PreferencesPatch);
    return summary ? `Update settings: ${summary}`.slice(0, 180) : "Update settings";
  }
  if (name === "mytempo_save_brain_entry") {
    const title = firstArgument(args, ["title"]);
    return title
      ? `Save to Athlete Brain: ${title}`.slice(0, 180)
      : "Save to Athlete Brain";
  }
  if (name === "mytempo_update_brain_entry") {
    const title = firstArgument(args, ["title"]);
    return title
      ? `Update Athlete Brain note: ${title}`.slice(0, 180)
      : "Update Athlete Brain note";
  }

  const localLabel = describeLocalToolCall(name, args);
  if (localLabel) return localLabel;
  const workoutName = firstArgument(args, [
    "name",
    "title",
    "workout_name",
  ]);
  if (isWorkoutCreateTool(name)) {
    return workoutName ? `Create workout: ${workoutName}` : "Create workout";
  }
  if (isWorkoutScheduleTool(name)) {
    const workoutId = firstArgument(args, [
      "workout_id",
      "workoutId",
      "workout",
      "id",
    ]);
    const date = firstArgument(args, [
      "schedule_date",
      "scheduleDate",
      "date",
      "start_date",
    ]);
    const parts = ["Schedule workout"];
    if (workoutId) parts.push(`#${workoutId.replace(/^#/, "")}`);
    if (date) parts.push(`for ${date}`);
    return parts.join(" ");
  }
  return name
    .replace(/_/g, " ")
    .replace(/\b\w/g, (character) => character.toUpperCase());
}

/** Fewer than one full sentence of explanation for an action result. */
export function cleanActionDetail(text: string, fallback: string): string {
  const cleaned = text.replace(/\s+/g, " ").trim();
  return cleaned ? cleaned.slice(0, 240) : fallback;
}
