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

/**
 * Streams the proxy may request for the activity detail screen. Kept in a
 * fixed order so time, distance and GPS stay aligned across sampling.
 */
export const ACTIVITY_STREAM_TYPES = [
  "time",
  "distance",
  "latlng",
  "altitude",
  "velocity_smooth",
  "watts",
  "heartrate",
  "cadence",
  "temp",
  "grade_smooth",
] as const;

export type ActivityStreamType = (typeof ACTIVITY_STREAM_TYPES)[number];

/**
 * Safe, allowlisted activity detail for the activity page. Every field is
 * optional/nullable and metric (metres, seconds, m/s, °C). Raw intervals.icu
 * activity objects are never forwarded.
 */
export type ActivityDetail = {
  id: string;
  name: string;
  type: string | null;
  startDateLocal: string | null;
  startDate: string | null;
  limited: boolean;

  // Overview
  distanceMeters: number | null;
  movingTimeSeconds: number | null;
  elapsedTimeSeconds: number | null;
  averageSpeedMps: number | null;
  maxSpeedMps: number | null;
  elevationGainMeters: number | null;
  elevationLossMeters: number | null;
  calories: number | null;
  averageAltitudeMeters: number | null;
  minAltitudeMeters: number | null;
  maxAltitudeMeters: number | null;

  // Heart rate
  averageHeartRate: number | null;
  maxHeartRate: number | null;
  restingHeartRate: number | null;
  lthr: number | null;
  decouplingPercent: number | null;

  // Power
  averageWatts: number | null;
  normalizedPowerWatts: number | null;
  intensityPercent: number | null;
  variabilityIndex: number | null;
  ftpWatts: number | null;
  workKj: number | null;
  wattsPerKg: number | null;
  efficiencyFactor: number | null;

  // Cadence and running dynamics
  averageCadence: number | null;
  averageStrideMeters: number | null;
  groundContactTimeMs: number | null;
  verticalOscillationMm: number | null;
  verticalRatioPercent: number | null;
  stanceTimeBalancePercent: number | null;
  lrBalancePercent: number | null;

  // Environment
  averageTempC: number | null;
  minTempC: number | null;
  maxTempC: number | null;
  averageWeatherTempC: number | null;
  averageFeelsLikeC: number | null;
  averageWindSpeedMps: number | null;
  averageWindGustMps: number | null;
  prevailingWindDeg: number | null;
  headwindPercent: number | null;
  tailwindPercent: number | null;
  averageCloudsPercent: number | null;

  // Load and effect
  trainingLoad: number | null;
  perceivedExertion: number | null;
  feel: number | null;
  compliance: number | null;
  polarizationIndex: number | null;
  strainScore: number | null;
  trimp: number | null;
  weightKg: number | null;

  // Zones (raw API zone times and boundaries)
  hrZoneTimes: number[] | null;
  powerZoneTimes: { id: string; secs: number }[] | null;
  paceZoneTimes: number[] | null;
  hrZones: number[] | null;
  powerZones: number[] | null;
  paceZones: number[] | null;
  thresholdPaceMps: number | null;
  useGapZoneTimes: boolean;

  // Streams that can be requested for this activity.
  availableStreams: ActivityStreamType[];
};

export type ActivityInterval = {
  id: string;
  type: string | null;
  label: string | null;
  startIndex: number | null;
  endIndex: number | null;
  startTimeSeconds: number | null;
  movingTimeSeconds: number | null;
  elapsedTimeSeconds: number | null;
  distanceMeters: number | null;
  averageWatts: number | null;
  weightedAverageWatts: number | null;
  maxWatts: number | null;
  averageHeartRate: number | null;
  maxHeartRate: number | null;
  averageSpeedMps: number | null;
  averageCadence: number | null;
  gapMps: number | null;
  elevationGainMeters: number | null;
  zone: number | null;
};

export type SanitizedActivityStream = {
  type: ActivityStreamType;
  data: (number | null)[];
  /** Longitudes when type is latlng; data holds latitudes. */
  data2?: (number | null)[];
};

export type ActivitySplit = {
  number: number;
  startMeters: number;
  endMeters: number;
  distanceMeters: number;
  durationSeconds: number;
  /** Seconds for one full split unit (km or mile); partial splits scale up. */
  paceSecondsPerUnit: number;
  elevationChangeMeters: number | null;
  averageHeartRate: number | null;
  partial: boolean;
};

export type ActivitySplits = {
  unitMeters: number;
  splits: ActivitySplit[];
  fastestSplitIndex: number | null;
};

export type ActivityStreamsResponse = {
  streams: SanitizedActivityStream[];
  /** Original sample index for each returned point (shared by all streams). */
  indices: number[];
  /** Sample count of the upstream streams before downsampling. */
  length: number;
  splits: { km: ActivitySplits | null; mile: ActivitySplits | null };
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
