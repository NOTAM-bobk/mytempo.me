/**
 * Safe, allowlisted athlete profile returned to the browser. Raw
 * intervals.icu payloads (which can include `icu_api_key` and email) never
 * leave the server.
 */
export type AthleteProfile = {
  id: string;
  name: string;
  firstName: string | null;
  lastName: string | null;
  measurementPreference: string | null;
  weightKg: number | null;
  weightPrefLb: boolean | null;
  fahrenheit: boolean | null;
  timezone: string | null;
};

export type ErrorCode =
  | "validation_error"
  | "invalid_key"
  | "athlete_forbidden"
  | "athlete_not_found"
  | "rate_limited"
  | "network"
  | "upstream_error"
  | "invalid_response"
  | "config_error"
  | "forbidden"
  | "not_found"
  | "reauth_required"
  | "internal_error";

export type ApiErrorBody = {
  error: {
    code: ErrorCode;
    message: string;
    field?: "apiKey" | "athleteId";
  };
};
