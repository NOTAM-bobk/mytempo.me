import {
  GarminMcpError,
  listGarminMcpTools,
  type GarminMcpConfig,
  type McpOptions,
} from "./client";

/**
 * Check that a server speaks MCP and lists at least one tool. Read-only
 * servers are accepted so the AI assistant can read Garmin data. Workout
 * creation checks for a create tool when it is used.
 */
export async function validateGarminMcpConnection(
  config: GarminMcpConfig,
  options: McpOptions = {},
): Promise<{ serverName: string | null; toolCount: number }> {
  const listed = await listGarminMcpTools(config, options);
  if (listed.tools.length === 0) {
    throw new GarminMcpError("protocol", undefined, "Server listed no tools");
  }
  return { serverName: listed.serverName, toolCount: listed.tools.length };
}
