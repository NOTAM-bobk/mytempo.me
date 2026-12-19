import {
  listGarminMcpTools,
  type GarminMcpConfig,
  type McpOptions,
} from "./client";
import { hasGarminMcpWriteAccess } from "./tools";

export class GarminMcpReadOnlyError extends Error {
  constructor() {
    super("Garmin MCP server has no workout creation tool.");
    this.name = "GarminMcpReadOnlyError";
  }
}

/**
 * Check that a server speaks MCP and can create workouts. A read-only server
 * is rejected so the connection always means write access.
 */
export async function validateGarminMcpConnection(
  config: GarminMcpConfig,
  options: McpOptions = {},
): Promise<{ serverName: string | null; toolCount: number }> {
  const listed = await listGarminMcpTools(config, options);
  if (!hasGarminMcpWriteAccess(listed.tools)) {
    throw new GarminMcpReadOnlyError();
  }
  return { serverName: listed.serverName, toolCount: listed.tools.length };
}
