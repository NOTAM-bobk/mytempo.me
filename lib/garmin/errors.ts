import { GarminRequestError } from "./server";

export type GarminConnectFailure = {
  status: number;
  code: string;
  message: string;
  field?: "garminApiKey";
  retryAfterSeconds?: number;
};

export type GarminProxyFailure = {
  status: number;
  code: string;
  message: string;
  retryAfterSeconds?: number;
};

export function garminConnectFailure(error: unknown): GarminConnectFailure {
  if (error instanceof GarminRequestError) {
    switch (error.kind) {
      case "unauthorized":
        return {
          status: 401,
          code: "invalid_garmin_key",
          field: "garminApiKey",
          message:
            "Garmin did not accept this API key. Create a new Personal API key in Garmin Connect and try again.",
        };
      case "forbidden":
        return {
          status: 403,
          code: "garmin_forbidden",
          field: "garminApiKey",
          message: "Garmin did not allow access with this key.",
        };
      case "not_found":
        return {
          status: 404,
          code: "garmin_profile_not_found",
          field: "garminApiKey",
          message: "Garmin could not find your profile with this key.",
        };
      case "rate_limited":
        return {
          status: 429,
          code: "rate_limited",
          message:
            "Garmin is getting too many requests. Wait a minute, then try again.",
          retryAfterSeconds:
            error.retryAfterMs !== undefined
              ? Math.max(1, Math.ceil(error.retryAfterMs / 1_000))
              : 60,
        };
      case "network":
        return {
          status: 502,
          code: "network",
          message: "Could not reach Garmin. Check your connection, then try again.",
        };
      case "invalid_response":
      case "upstream":
        return {
          status: 502,
          code: "upstream_error",
          message: "Garmin returned an error. Try again in a moment.",
        };
    }
  }

  return {
    status: 500,
    code: "internal_error",
    message: "Something went wrong on the server. Try again.",
  };
}

export function garminProxyFailure(error: unknown): GarminProxyFailure {
  if (error instanceof GarminRequestError) {
    switch (error.kind) {
      case "unauthorized":
        return {
          status: 401,
          code: "garmin_key_rejected",
          message: "Garmin rejected the API key. Add a new key in Settings.",
        };
      case "forbidden":
        return {
          status: 403,
          code: "garmin_forbidden",
          message: "Garmin did not allow this request.",
        };
      case "not_found":
        return {
          status: 404,
          code: "not_found",
          message: "Garmin has no data for this date.",
        };
      case "rate_limited":
        return {
          status: 429,
          code: "rate_limited",
          message: "Garmin is getting too many requests. Wait a minute, then try again.",
          retryAfterSeconds:
            error.retryAfterMs !== undefined
              ? Math.max(1, Math.ceil(error.retryAfterMs / 1_000))
              : 60,
        };
      case "network":
        return {
          status: 502,
          code: "network",
          message: "Could not reach Garmin. Try again.",
        };
      case "invalid_response":
      case "upstream":
        return {
          status: 502,
          code: "upstream_error",
          message: "Garmin returned an error. Try again in a moment.",
        };
    }
  }

  return {
    status: 500,
    code: "internal_error",
    message: "Something went wrong on the server. Try again.",
  };
}
