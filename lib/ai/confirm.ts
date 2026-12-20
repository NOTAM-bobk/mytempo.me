import { z } from "zod";
import {
  callGarminMcpTool,
  listGarminMcpTools,
  type GarminMcpConfig,
  type McpTool,
} from "@/lib/garmin-mcp/client";
import { garminMcpFailure } from "@/lib/garmin-mcp/errors";
import {
  isWorkoutCreateTool,
  isWorkoutScheduleTool,
} from "@/lib/garmin-mcp/tools";
import type { SessionPayload } from "@/lib/session";
import {
  executeConfirmedAppAction,
  isConfirmableAppTool,
} from "./app-tools";
import { cleanActionDetail, describeToolCall, type ChatAction } from "./chat-events";
import { MAX_PENDING_ACTIONS } from "./chat";

export const confirmActionsRequestSchema = z
  .object({
    actions: z
      .array(
        z
          .object({
            tool: z.string().trim().min(1).max(120),
            arguments: z.record(z.string(), z.unknown()),
          })
          .strict(),
      )
      .min(1)
      .max(MAX_PENDING_ACTIONS),
  })
  .strict();

export type ConfirmActionInput = z.infer<
  typeof confirmActionsRequestSchema
>["actions"][number];

/** Only workout creation and scheduling tools can be confirmed here. */
export function isConfirmableWorkoutTool(name: string): boolean {
  return isWorkoutCreateTool(name) || isWorkoutScheduleTool(name);
}

function successDetail(text: string): string {
  const cleaned = text.replace(/\s+/g, " ").trim();
  if (!cleaned) return "Garmin Connect confirmed the change.";
  try {
    JSON.parse(cleaned);
    // Raw JSON is not useful in the chat card; show a short confirmation.
    return "Garmin Connect confirmed the change.";
  } catch {
    return cleaned.slice(0, 240);
  }
}

/**
 * Run the Garmin MCP write tools an athlete explicitly confirmed in chat.
 * Destructive, unknown, and non-workout tools are always refused.
 */
export async function executeConfirmedWorkoutActions(
  session: Pick<SessionPayload, "garminMcpUrl" | "garminMcpToken">,
  actions: readonly ConfirmActionInput[],
  options: { signal?: AbortSignal } = {},
): Promise<ChatAction[]> {
  const results: ChatAction[] = [];
  if (!session.garminMcpUrl) {
    return actions.map((action) => ({
      tool: action.tool,
      label: describeToolCall(action.tool, action.arguments),
      ok: false,
      detail: "Garmin MCP is not connected.",
    }));
  }
  const config: GarminMcpConfig = {
    url: session.garminMcpUrl,
    token: session.garminMcpToken,
  };

  let tools: McpTool[] | null = null;
  let listError: string | null = null;
  try {
    const listed = await listGarminMcpTools(config, {
      signal: options.signal,
      timeoutMs: 15_000,
    });
    tools = listed.tools;
  } catch (error) {
    listError = garminMcpFailure(error).message;
  }

  for (const action of actions) {
    const label = describeToolCall(action.tool, action.arguments);
    if (!isConfirmableWorkoutTool(action.tool)) {
      results.push({
        tool: action.tool,
        label,
        ok: false,
        detail: "This action cannot be confirmed from the assistant.",
      });
      continue;
    }
    if (!tools) {
      results.push({
        tool: action.tool,
        label,
        ok: false,
        detail: listError ?? "Could not reach Garmin MCP.",
      });
      continue;
    }
    const tool = tools.find((item) => item.name === action.tool);
    if (!tool) {
      results.push({
        tool: action.tool,
        label,
        ok: false,
        detail: "This Garmin tool is not available right now.",
      });
      continue;
    }
    if (tool.annotations?.destructiveHint === true) {
      results.push({
        tool: tool.name,
        label,
        ok: false,
        detail: "This tool is not allowed.",
      });
      continue;
    }
    try {
      const result = await callGarminMcpTool(config, tool.name, action.arguments, {
        signal: options.signal,
        timeoutMs: 30_000,
      });
      const ok = !result.isError;
      results.push({
        tool: tool.name,
        label,
        ok,
        detail: ok
          ? successDetail(result.text)
          : cleanActionDetail(
              result.text,
              "Garmin MCP could not complete this change.",
            ),
      });
    } catch (error) {
      results.push({
        tool: tool.name,
        label,
        ok: false,
        detail: garminMcpFailure(error).message,
      });
    }
  }

  return results;
}

/**
 * Run every action the athlete confirmed. App actions (calendar events and
 * settings) are handled first-party; Garmin workout create/schedule actions
 * still go through the connected Garmin MCP server. Anything else is refused.
 */
export async function executeConfirmedActions(
  session: Pick<
    SessionPayload,
    | "sid"
    | "apiKey"
    | "athleteId"
    | "demo"
    | "garminMcpUrl"
    | "garminMcpToken"
  >,
  actions: readonly ConfirmActionInput[],
  options: { signal?: AbortSignal } = {},
): Promise<ChatAction[]> {
  const garminInputs = actions.filter((action) =>
    isConfirmableWorkoutTool(action.tool),
  );
  const garminResults =
    garminInputs.length > 0
      ? await executeConfirmedWorkoutActions(session, garminInputs, options)
      : [];

  const results: ChatAction[] = [];
  let garminIndex = 0;
  for (const action of actions) {
    if (isConfirmableWorkoutTool(action.tool)) {
      results.push(garminResults[garminIndex]!);
      garminIndex += 1;
      continue;
    }
    if (isConfirmableAppTool(action.tool)) {
      results.push(
        await executeConfirmedAppAction(session, action, options),
      );
      continue;
    }
    results.push({
      tool: action.tool,
      label: describeToolCall(action.tool, action.arguments),
      ok: false,
      detail: "This action cannot be confirmed from the assistant.",
    });
  }
  return results;
}
