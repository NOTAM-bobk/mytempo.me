import type { McpTool } from "./client";

const DESTRUCTIVE_NAME_PATTERN =
  /delete|remove|unschedule|drop|garmin_api_write|api_write|manual_activity|set_activity|complete_activity/;

const RAW_NAME_PATTERN = /raw$/;

function normalizeName(name: string): string {
  return name.toLowerCase();
}

/**
 * True for tools that create a workout on the server. Names follow the common
 * Garmin MCP servers: create_workout, create_garmin_workout, upload_workout,
 * create_running_workout, create_workouts, and so on.
 */
export function isWorkoutCreateTool(name: string): boolean {
  const lower = normalizeName(name);
  if (RAW_NAME_PATTERN.test(lower)) return false;
  if (!lower.includes("workout")) return false;
  return /(^|_)(create|add|upload|new)(_|$)/.test(lower) || /^(create|add|upload).*workout/.test(lower);
}

/** True for tools that schedule a saved workout on a calendar date. */
export function isWorkoutScheduleTool(name: string): boolean {
  const lower = normalizeName(name);
  return lower.includes("workout") && /(^|_)(schedule|reschedule)(_|$)/.test(lower);
}

/** True when the server has at least one tool that can create a workout. */
export function hasGarminMcpWriteAccess(tools: readonly McpTool[]): boolean {
  return findCreateWorkoutTool(tools) !== null;
}

const CREATE_TOOL_PRIORITY = [
  "create_workout",
  "create_garmin_workout",
  "upload_workout",
  "create_running_workout",
  "create_simple_interval_workout",
  "create_cycling_workout",
  "create_swim_workout",
  "create_strength_workout",
] as const;

export function findCreateWorkoutTool(
  tools: readonly McpTool[],
): McpTool | null {
  for (const name of CREATE_TOOL_PRIORITY) {
    const match = tools.find((tool) => normalizeName(tool.name) === name);
    if (match) return match;
  }
  const matches = tools
    .filter((tool) => isWorkoutCreateTool(tool.name))
    .sort((a, b) => a.name.localeCompare(b.name));
  return matches[0] ?? null;
}

export function findScheduleWorkoutTool(
  tools: readonly McpTool[],
): McpTool | null {
  for (const name of ["schedule_workout", "schedule_garmin_workout"]) {
    const exact = tools.find((tool) => normalizeName(tool.name) === name);
    if (exact) return exact;
  }
  const matches = tools
    .filter((tool) => isWorkoutScheduleTool(tool.name))
    .sort((a, b) => a.name.localeCompare(b.name));
  return matches[0] ?? null;
}

/**
 * Tools the AI assistant may call. Workout creation and scheduling are
 * allowed. Destructive, delete, raw API, and unrelated write tools are not.
 * Read-only lookup tools are allowed so the assistant can use real data.
 */
export function isAiAllowedMcpTool(tool: McpTool): boolean {
  const lower = normalizeName(tool.name);
  if (tool.annotations?.destructiveHint === true) return false;
  if (DESTRUCTIVE_NAME_PATTERN.test(lower)) return false;
  if (RAW_NAME_PATTERN.test(lower)) return false;
  if (isWorkoutCreateTool(tool.name)) return true;
  if (isWorkoutScheduleTool(tool.name)) return true;
  if (tool.annotations?.readOnlyHint === true) return true;
  if (/^(update|edit|create|add|set|log|push|send|unschedule)_/.test(lower)) {
    return false;
  }
  return /^(get|list|search|read|fetch|today$|daily_|training_status|race_predictions|hrv|sleep|readiness|vo2|body_battery|steps)/.test(
    lower,
  );
}

const AI_TOOL_LIMIT = 40;

export function selectAiTools(tools: readonly McpTool[]): McpTool[] {
  return tools.filter(isAiAllowedMcpTool).slice(0, AI_TOOL_LIMIT);
}
