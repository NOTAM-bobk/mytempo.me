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
  /** Calendar event paired to this activity by intervals.icu, when present. */
  pairedEventId?: string | null;
  /** intervals.icu compliance percentage; negative means ignore compliance. */
  compliance?: number | null;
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
  /** False when intervals.icu locks this event (athlete_cannot_edit). */
  canEdit?: boolean;
  /** Set when a coach planned this event; the athlete cannot edit it. */
  fromCoach?: { name: string; publicId: string } | null;
};

export type ActivityInterval = {
  id: string | null;
  type: string | null;
  label: string | null;
  startIndex: number | null;
  endIndex: number | null;
  startTimeSeconds: number | null;
  endTimeSeconds: number | null;
  movingTimeSeconds: number | null;
  elapsedTimeSeconds: number | null;
  distanceMeters: number | null;
  averageSpeedMps: number | null;
  averageWatts: number | null;
  weightedAverageWatts: number | null;
  averageHeartRate: number | null;
  maxHeartRate: number | null;
  averageCadence: number | null;
};

export type ActivityZoneKind = "heartRate" | "power" | "pace";

export type ActivityZoneBucket = {
  zone: number;
  seconds: number;
  /** bpm for heart rate, watts for power, m/s for pace. Null when open-ended. */
  lower: number | null;
  /** bpm for heart rate, watts for power, m/s for pace. Null when open-ended. */
  upper: number | null;
};

export type ActivityZonePaceUnit = "swim" | "distance";

export type ActivityZoneSet = {
  kind: ActivityZoneKind;
  totalSeconds: number;
  buckets: ActivityZoneBucket[];
  /** Set for pace zones: whether grade-adjusted or raw pace was used. */
  basis?: "pace" | "gap";
  /** For aggregated pace zones: swim is per 100 m/yd, distance is per km/mi. */
  paceUnit?: ActivityZonePaceUnit;
};

/** Minimal activity record used to aggregate zone time over a date range. */
export type ActivityZoneSummary = {
  id: string;
  date: string | null;
  type: string | null;
  zoneSets: ActivityZoneSet[];
};

/**
 * Safe, allowlisted activity detail for the activity page. Every metric is
 * optional because intervals.icu omits fields that a device did not record.
 */
export type ActivityDetail = {
  id: string;
  name: string;
  description: string | null;
  startDateLocal: string | null;
  startDate: string | null;
  type: string | null;
  subType: string | null;
  trainer: boolean;
  commute: boolean;
  race: boolean;
  limited: boolean;
  deviceName: string | null;

  distanceMeters: number | null;
  movingTimeSeconds: number | null;
  elapsedTimeSeconds: number | null;
  elevationGainMeters: number | null;
  elevationLossMeters: number | null;
  averageSpeedMps: number | null;
  maxSpeedMps: number | null;
  averageHeartRate: number | null;
  maxHeartRate: number | null;
  averageCadence: number | null;
  maxCadence: number | null;
  calories: number | null;
  averageTempC: number | null;

  hasWeather: boolean;
  averageWeatherTempC: number | null;
  averageFeelsLikeC: number | null;
  averageWindSpeedMps: number | null;
  averageWindGustMps: number | null;
  prevailingWindDeg: number | null;
  averageClouds: number | null;
  headwindPercent: number | null;
  tailwindPercent: number | null;
  maxRain: number | null;
  maxSnow: number | null;

  averageWatts: number | null;
  weightedAverageWatts: number | null;
  maxWatts: number | null;
  trainingLoad: number | null;
  /** intervals.icu intensity as a percentage of threshold (for example 86.9). */
  intensityPercent: number | null;
  variabilityIndex: number | null;
  ftpWatts: number | null;
  joules: number | null;
  weightKg: number | null;

  decouplingPercent: number | null;
  efficiencyFactor: number | null;
  trimp: number | null;
  strainScore: number | null;
  powerLoad: number | null;
  hrLoad: number | null;
  paceLoad: number | null;

  stanceTimeMs: number | null;
  verticalOscillationMm: number | null;
  verticalRatio: number | null;
  strideLengthMeters: number | null;
  stanceBalancePercent: number | null;
  legSpringStiffness: number | null;
  impactLoadingRate: number | null;

  zoneSets: ActivityZoneSet[];
};

/** Downsampled, index-aligned activity streams used by charts, map, and splits. */
export type ActivityStreams = {
  /** Number of samples before downsampling. */
  originalLength: number;
  time: number[];
  distance: (number | null)[];
  watts: (number | null)[];
  heartrate: (number | null)[];
  speed: (number | null)[];
  cadence: (number | null)[];
  altitude: (number | null)[];
  temp: (number | null)[];
  latitude: (number | null)[];
  longitude: (number | null)[];
};

export type WellnessDay = {
  date: string;
  restingHeartRate: number | null;
  hrv: number | null;
  sleepSeconds: number | null;
  sleepScore: number | null;
  steps: number | null;
  weightKg: number | null;
  ctl: number | null;
  atl: number | null;
  rampRate: number | null;
  readiness: number | null;
};

/**
 * One zone row from the athlete's intervals.icu sport settings. Heart-rate
 * bounds are bpm; power bounds are percent of FTP; pace bounds are percent
 * of threshold speed. Null means open-ended.
 */
export type TrainingZone = {
  zone: number;
  name: string | null;
  lower: number | null;
  upper: number | null;
};

/** Allowlisted sport settings and training zones for the zones viewer. */
export type SportZoneGroup = {
  id: string;
  label: string;
  types: string[];
  other: boolean;
  ftpWatts: number | null;
  indoorFtpWatts: number | null;
  lthr: number | null;
  maxHeartRate: number | null;
  thresholdPaceMps: number | null;
  heartRateZones: TrainingZone[];
  powerZones: TrainingZone[];
  paceZones: TrainingZone[];
};

export type CurveKind = "power" | "pace";

/** One allowlisted point on an athlete power or pace curve. */
export type CurvePoint = {
  /** Seconds for power curves; metres for pace curves. */
  x: number;
  /** Watts for power curves; seconds for pace curves. */
  y: number;
  activityId: string | null;
};

/** Allowlisted athlete curve returned by intervals.icu. */
export type AthleteCurve = {
  id: string;
  label: string;
  startDateLocal: string | null;
  endDateLocal: string | null;
  days: number | null;
  movingTimeSeconds: number | null;
  trainingLoad: number | null;
  points: CurvePoint[];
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
