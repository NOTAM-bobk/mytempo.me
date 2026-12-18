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

/**
 * Safe, allowlisted activity summary for the calendar, day sheet, and
 * activity list. Raw intervals.icu activity payloads are never forwarded.
 * All distances are metres, times are seconds, and speeds are m/s.
 */
export type ActivitySummary = {
  id: string;
  name: string;
  startDateLocal: string | null;
  startDate: string | null;
  type: string | null;
  distanceMeters: number | null;
  movingTimeSeconds: number | null;
  elevationGainMeters: number | null;
  averageSpeedMps: number | null;
  averageHeartRate: number | null;
  averageWatts: number | null;
  trainingLoad: number | null;
  /** True for near-empty stubs that intervals.icu returns for Strava items. */
  limited: boolean;
};

export type CalendarEventSummary = {
  id: string;
  startDateLocal: string | null;
  endDateLocal: string | null;
  category: string;
  type: string | null;
  name: string;
  description: string | null;
  plannedTimeSeconds: number | null;
  plannedDistanceMeters: number | null;
  plannedLoad: number | null;
};

export type WellnessDay = {
  date: string;
  restingHeartRate: number | null;
  hrv: number | null;
  sleepSeconds: number | null;
  sleepScore: number | null;
  weightKg: number | null;
  ctl: number | null;
  atl: number | null;
  readiness: number | null;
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
