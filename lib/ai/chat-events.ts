import {
  isWorkoutCreateTool,
  isWorkoutScheduleTool,
} from "@/lib/garmin-mcp/tools";

export type ChatMessage = { role: "user" | "assistant"; content: string };

export type ChatAction = {
  tool: string;
  label: string;
  ok: boolean;
  detail: string;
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

/** Short, plain-language label for a tool call shown to the athlete. */
export function describeToolCall(
  name: string,
  args: Record<string, unknown>,
): string {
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
