import { StravaRequestError } from "./server";

export type StravaFailure = {
  status: number;
  code: string;
  message: string;
  retryAfterSeconds?: number;
  /** True when the stored Strava tokens are no longer valid. */
  clearStrava?: boolean;
};

export function stravaFailure(error: unknown): StravaFailure {
  if (error instanceof StravaRequestError) {
    switch (error.kind) {
      case "not_configured":
        return {
          status: 503,
          code: "config_error",
          message:
            "Strava is not set up on this server yet. Add STRAVA_CLIENT_ID and STRAVA_CLIENT_SECRET.",
        };
      case "unauthorized":
        return {
          status: 401,
          code: "strava_reauth_required",
          message:
            "Your Strava connection is no longer valid. Connect Strava again.",
          clearStrava: true,
        };
      case "forbidden":
        return {
          status: 403,
          code: "forbidden",
          message:
            "Strava did not allow this request. Reconnect Strava and allow activity access.",
        };
      case "not_found":
        return {
          status: 404,
          code: "not_found",
          message: "That activity was not found in Strava.",
        };
      case "rate_limited":
        return {
          status: 429,
          code: "rate_limited",
          message:
            "Strava is getting too many requests. Wait a minute, then try again.",
          retryAfterSeconds: 60,
        };
      case "network":
        return {
          status: 502,
          code: "network",
          message:
            "Could not reach Strava. Check your connection, then try again.",
        };
      case "invalid_response":
      case "upstream":
        return {
          status: 502,
          code: "upstream_error",
          message: "Strava returned an error. Try again in a moment.",
        };
    }
  }

  return {
    status: 500,
    code: "internal_error",
    message: "Something went wrong on the server. Try again.",
  };
}
