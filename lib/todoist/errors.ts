import { TodoistRequestError } from "./server";

export type TodoistConnectFailure = {
  status: number;
  code: string;
  message: string;
  field?: "apiKey";
  retryAfterSeconds?: number;
};

export function todoistConnectFailure(
  error: unknown,
): TodoistConnectFailure {
  if (error instanceof TodoistRequestError) {
    switch (error.kind) {
      case "unauthorized":
        return {
          status: 401,
          code: "invalid_key",
          field: "apiKey",
          message:
            "Todoist did not accept that API token. Copy the full token from Todoist Developer settings and try again.",
        };
      case "forbidden":
        return {
          status: 403,
          code: "forbidden",
          field: "apiKey",
          message: "Todoist did not allow access with this token.",
        };
      case "rate_limited":
        return {
          status: 429,
          code: "rate_limited",
          message:
            "Todoist is getting too many requests. Wait a minute, then try again.",
          retryAfterSeconds:
            error.retryAfterMs !== undefined
              ? Math.max(1, Math.ceil(error.retryAfterMs / 1_000))
              : 60,
        };
      case "network":
        return {
          status: 502,
          code: "network",
          message: "Could not reach Todoist. Check your connection, then try again.",
        };
      case "invalid_response":
      case "upstream":
        return {
          status: 502,
          code: "upstream_error",
          message: "Todoist returned an error. Try again in a moment.",
        };
    }
  }

  return {
    status: 500,
    code: "internal_error",
    message: "Something went wrong on the server. Try again.",
  };
}

export function todoistProxyFailure(error: unknown): {
  status: number;
  code: string;
  message: string;
  retryAfterSeconds?: number;
} {
  if (error instanceof TodoistRequestError) {
    switch (error.kind) {
      case "unauthorized":
      case "forbidden":
        return {
          status: 401,
          code: "reauth_required",
          message:
            "Your Todoist connection is no longer valid. Add the token again in Settings.",
        };
      case "rate_limited":
        return {
          status: 429,
          code: "rate_limited",
          message:
            "Todoist is getting too many requests. Wait a minute, then try again.",
          retryAfterSeconds:
            error.retryAfterMs !== undefined
              ? Math.max(1, Math.ceil(error.retryAfterMs / 1_000))
              : 60,
        };
      case "network":
      case "invalid_response":
      case "upstream":
        return {
          status: 502,
          code: "upstream_error",
          message: "Could not load tasks from Todoist. Try again.",
        };
    }
  }
  return {
    status: 500,
    code: "internal_error",
    message: "Something went wrong on the server. Try again.",
  };
}
