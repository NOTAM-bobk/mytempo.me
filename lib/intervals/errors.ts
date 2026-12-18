import { SESSION_CONFIG_MESSAGE, SessionConfigError } from "@/lib/session";
import { IntervalsRequestError } from "./server";
import type { ErrorCode } from "./types";

export type ConnectFailure = {
  status: number;
  code: ErrorCode;
  message: string;
  field?: "apiKey" | "athleteId";
};

export type ProxyFailure = {
  status: number;
  code: ErrorCode;
  message: string;
  clearSession?: boolean;
};

export function connectFailure(error: unknown): ConnectFailure {
  if (error instanceof SessionConfigError) {
    return {
      status: 503,
      code: "config_error",
      message: SESSION_CONFIG_MESSAGE,
    };
  }

  if (error instanceof IntervalsRequestError) {
    switch (error.kind) {
      case "unauthorized":
        return {
          status: 401,
          code: "invalid_key",
          field: "apiKey",
          message:
            "intervals.icu did not accept that API key. Copy the full key from Developer Settings and try again.",
        };
      case "forbidden":
        return {
          status: 403,
          code: "athlete_forbidden",
          field: "athleteId",
          message:
            "This API key cannot open that athlete. Check the athlete ID and try again.",
        };
      case "not_found":
        return {
          status: 404,
          code: "athlete_not_found",
          field: "athleteId",
          message:
            "No athlete was found with that ID. It should look like i12345.",
        };
      case "rate_limited":
        return {
          status: 429,
          code: "rate_limited",
          message:
            "intervals.icu is getting too many requests. Wait a minute, then try again.",
        };
      case "network":
        return {
          status: 502,
          code: "network",
          message:
            "Could not reach intervals.icu. Check your connection, then try again.",
        };
      case "invalid_response":
      case "upstream":
        return {
          status: 502,
          code: "upstream_error",
          message: "intervals.icu returned an error. Try again in a moment.",
        };
    }
  }

  return {
    status: 500,
    code: "internal_error",
    message: "Something went wrong on the server. Try again.",
  };
}

export function proxyFailure(error: unknown): ProxyFailure {
  if (error instanceof SessionConfigError) {
    return {
      status: 503,
      code: "config_error",
      message: SESSION_CONFIG_MESSAGE,
    };
  }

  if (error instanceof IntervalsRequestError) {
    switch (error.kind) {
      case "unauthorized":
        return {
          status: 401,
          code: "reauth_required",
          message:
            "Your intervals.icu connection is no longer valid. Connect again.",
          clearSession: true,
        };
      case "forbidden":
        return {
          status: 403,
          code: "forbidden",
          message: "This key cannot open that athlete.",
        };
      case "not_found":
        return {
          status: 404,
          code: "not_found",
          message: "The requested item was not found in intervals.icu.",
        };
      case "rate_limited":
        return {
          status: 429,
          code: "rate_limited",
          message:
            "intervals.icu is getting too many requests. Wait a minute, then try again.",
        };
      case "network":
      case "invalid_response":
      case "upstream":
        return {
          status: 502,
          code: "upstream_error",
          message: "Could not load data from intervals.icu. Try again.",
        };
    }
  }

  return {
    status: 500,
    code: "internal_error",
    message: "Something went wrong on the server. Try again.",
  };
}
