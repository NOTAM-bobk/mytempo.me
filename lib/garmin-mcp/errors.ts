import { GarminMcpError } from "./client";

export type GarminMcpFailure = {
  status: number;
  code: string;
  message: string;
  field?: "url" | "token";
  retryAfterSeconds?: number;
};

/** Workout creation needs a server with a create tool, not a read-only one. */
export function garminMcpReadOnlyFailure(): GarminMcpFailure {
  return {
    status: 422,
    code: "garmin_mcp_read_only",
    message:
      "This Garmin MCP server is read-only and cannot create workouts. Use a server with write access, like Garmin Community MCP or MissingMCP, to create and schedule workouts.",
  };
}

export function garminMcpConnectFailure(error: unknown): GarminMcpFailure {
  if (error instanceof GarminMcpError) {
    switch (error.kind) {
      case "invalid_url":
      case "blocked_url":
        return {
          status: 400,
          code: "invalid_garmin_mcp_url",
          field: "url",
          message:
            "Use the public HTTPS address of your Garmin MCP server, like https://mcp.garmincommunitymcp.com/mcp.",
        };
      case "unauthorized":
        return {
          status: 401,
          code: "invalid_garmin_mcp_token",
          field: "token",
          message:
            "The Garmin MCP server did not accept this token. Check the token, or use the MissingMCP sign-in if the server needs a browser sign-in.",
        };
      case "forbidden":
        return {
          status: 403,
          code: "garmin_mcp_forbidden",
          field: "token",
          message: "The Garmin MCP server did not allow access with this token.",
        };
      case "not_found":
        return {
          status: 404,
          code: "garmin_mcp_not_found",
          field: "url",
          message: "No MCP server answered at this URL. Check the address.",
        };
      case "rate_limited":
        return {
          status: 429,
          code: "rate_limited",
          message:
            "The Garmin MCP server is busy. Wait a minute, then try again.",
          retryAfterSeconds: 60,
        };
      case "network":
        return {
          status: 502,
          code: "network",
          field: "url",
          message:
            "Could not reach the Garmin MCP server. Check the URL and your connection.",
        };
      case "protocol":
      case "invalid_response":
      case "rpc":
      case "upstream":
        return {
          status: 502,
          code: "garmin_mcp_error",
          field: "url",
          message:
            "The server did not answer like a Garmin MCP server. Check the URL.",
        };
    }
  }
  return {
    status: 500,
    code: "internal_error",
    message: "Something went wrong on the server. Try again.",
  };
}

export function garminMcpFailure(error: unknown): GarminMcpFailure {
  if (error instanceof GarminMcpError) {
    switch (error.kind) {
      case "invalid_url":
      case "blocked_url":
        return {
          status: 400,
          code: "invalid_garmin_mcp_url",
          message:
            "The saved Garmin MCP URL is not valid. Connect it again in Settings.",
        };
      case "unauthorized":
        return {
          status: 401,
          code: "garmin_mcp_token_rejected",
          message: "Garmin MCP rejected the token. Reconnect it in Settings.",
        };
      case "forbidden":
        return {
          status: 403,
          code: "garmin_mcp_forbidden",
          message: "Garmin MCP did not allow this request.",
        };
      case "not_found":
        return {
          status: 404,
          code: "garmin_mcp_not_found",
          message: "Garmin MCP has no tool or data for this request.",
        };
      case "rate_limited":
        return {
          status: 429,
          code: "rate_limited",
          message:
            "Garmin MCP is getting too many requests. Wait a minute, then try again.",
          retryAfterSeconds: 60,
        };
      case "network":
        return {
          status: 502,
          code: "network",
          message:
            "Could not reach Garmin MCP. Check the connection in Settings.",
        };
      case "protocol":
      case "invalid_response":
      case "rpc":
      case "upstream":
        return {
          status: 502,
          code: "garmin_mcp_error",
          message: "Garmin MCP returned an error. Try again in a moment.",
        };
    }
  }
  return {
    status: 500,
    code: "internal_error",
    message: "Something went wrong on the server. Try again.",
  };
}
