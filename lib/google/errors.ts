import { GoogleApiError } from "./server";
import { GoogleTokenError } from "./tokens";

export type GoogleFailure = {
  status: number;
  code: string;
  message: string;
  retryAfterSeconds?: number;
};

/** Map Google API and token errors to safe user-facing JSON error bodies. */
export function googleProxyFailure(error: unknown): GoogleFailure {
  if (error instanceof GoogleTokenError || error instanceof GoogleApiError) {
    switch (error.kind) {
      case "unauthorized":
      case "forbidden":
        return {
          status: 401,
          code: "reauth_required",
          message:
            "Your Google connection is no longer valid. Connect Google again in Settings.",
        };
      case "insufficient_scope":
        return {
          status: 401,
          code: "reauth_required",
          message:
            "Your Google connection is missing a permission it needs. Connect Google again in Settings.",
        };
      case "not_found":
        return {
          status: 404,
          code: "not_found",
          message: "Google did not find this item. Check your Google account.",
        };
      case "rate_limited":
        return {
          status: 429,
          code: "rate_limited",
          message:
            "Google is getting too many requests. Wait a minute, then try again.",
          retryAfterSeconds:
            error instanceof GoogleApiError && error.retryAfterMs !== undefined
              ? Math.max(1, Math.ceil(error.retryAfterMs / 1_000))
              : 60,
        };
      case "api_disabled":
        return {
          status: 503,
          code: "api_disabled",
          message:
            "Google Tasks or Google Calendar is not switched on for this site yet. Try again later.",
        };
      case "config":
        return {
          status: 503,
          code: "config_error",
          message:
            "Google connections are not set up on this server yet. Add GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET.",
        };
      case "network":
      case "invalid_response":
      case "upstream":
        return {
          status: 502,
          code: "upstream_error",
          message: "Could not reach Google right now. Try again in a moment.",
        };
    }
  }
  return {
    status: 500,
    code: "internal_error",
    message: "Something went wrong on the server. Try again.",
  };
}
