import type { ActivityStreams } from "@/lib/intervals/types";

/**
 * Shared types for the activity file library.
 *
 * Uploaded FIT, GPX, and TCX files are kept in three layers:
 * 1. The original file bytes live in object storage (a private Supabase
 *    Storage bucket).
 * 2. The summary and metadata live in Postgres (`mytempo_activity_files`),
 *    with daily fitness scores in `mytempo_activity_daily`.
 * 3. The second-by-second arrays live in object storage as one gzip JSON
 *    blob per file and are only loaded when a chart opens.
 *
 * Parsing and stream encoding run in a background job. Until the job finishes
 * the summary has status "pending" or "processing" and its workout fields are
 * null.
 */

export const ACTIVITY_FILE_FORMATS = ["fit", "gpx", "tcx"] as const;
export type ActivityFileFormat = (typeof ACTIVITY_FILE_FORMATS)[number];

/** Background processing state of an uploaded file. */
export type ActivityFileStatus = "pending" | "processing" | "ready" | "failed";

/** Where a training load number came from. */
export type TrainingLoadSource = "device" | "heart_rate" | "power";

/** Lightweight workout summary shown in lists. Never includes raw streams. */
export type ActivityFileSummary = {
  id: string;
  /** Job state. Only "ready" files have stats and charts. */
  status: ActivityFileStatus;
  /** User title or parsed title; falls back to the file name while processing. */
  title: string;
  /** App sport type, such as Run, TrailRun, Ride, VirtualRide, Swim. Null until parsed. */
  sport: string | null;
  format: ActivityFileFormat;
  fileName: string;
  fileSizeBytes: number;
  /** True when the uploaded file was gzip-compressed (.fit.gz and so on). */
  gzip: boolean;
  /** ISO instant of the activity start (UTC). Null until parsed. */
  startedAt: string | null;
  /** Start as local wall time in YYYY-MM-DDTHH:mm:ss form. Null until parsed. */
  startedAtLocal: string | null;
  durationSeconds: number | null;
  movingTimeSeconds: number | null;
  distanceMeters: number | null;
  averageHeartRate: number | null;
  maxHeartRate: number | null;
  averagePowerWatts: number | null;
  maxPowerWatts: number | null;
  averageSpeedMps: number | null;
  elevationGainMeters: number | null;
  calories: number | null;
  trainingLoad: number | null;
  trainingLoadSource: TrainingLoadSource | null;
  /** Number of samples stored in the full-resolution stream blob. */
  sampleCount: number | null;
  /** Size of the compressed stream blob in bytes. */
  streamBytes: number | null;
  createdAt: string;
  /** Why processing failed. Set only when status is "failed". */
  errorMessage: string | null;
};

/** Workout fields filled in by the background job after parsing. */
export type ParsedActivityFileFields = {
  title: string;
  sport: string;
  format: ActivityFileFormat;
  gzip: boolean;
  startedAt: string;
  startedAtLocal: string;
  durationSeconds: number;
  movingTimeSeconds: number;
  distanceMeters: number | null;
  averageHeartRate: number | null;
  maxHeartRate: number | null;
  averagePowerWatts: number | null;
  maxPowerWatts: number | null;
  averageSpeedMps: number | null;
  elevationGainMeters: number | null;
  calories: number | null;
  trainingLoad: number | null;
  trainingLoadSource: TrainingLoadSource | null;
  sampleCount: number;
  streamBytes: number;
};

/** Summary plus server-only fields. Never send this object to the browser. */
export type StoredActivityFile = ActivityFileSummary & {
  /** Title sent with the upload, before the parser fills in a fallback. */
  submittedTitle: string | null;
  /** ISO instant when the current processing run started, or null. */
  processingStartedAt: string | null;
  rawObjectPath: string;
  streamsObjectPath: string;
};

/** Full-resolution, index-aligned arrays as stored in the stream blob. */
export type ActivityFileStreams = {
  /** Seconds from the activity start. */
  time: number[];
  /** Cumulative metres. */
  distance: (number | null)[];
  /** Beats per minute. */
  heartrate: (number | null)[];
  watts: (number | null)[];
  /** Metres per second. */
  speed: (number | null)[];
  cadence: (number | null)[];
  /** Metres above sea level. */
  altitude: (number | null)[];
  /** Degrees Celsius. */
  temp: (number | null)[];
  latitude: (number | null)[];
  longitude: (number | null)[];
};

export const ACTIVITY_FILE_STREAMS_VERSION = 1 as const;

export type ActivityFileStreamsPayload = {
  version: typeof ACTIVITY_FILE_STREAMS_VERSION;
  originalLength: number;
  streams: ActivityFileStreams;
};

/** One stored daily fitness score row. */
export type DailyFitnessRow = {
  /** Calendar day in YYYY-MM-DD form. */
  day: string;
  /** Total estimated training load for the day. */
  trainingLoad: number;
  /** Chronic training load: 42-day average. */
  fitness: number;
  /** Acute training load: 7-day average. */
  fatigue: number;
  /** Form: fitness minus fatigue. */
  form: number;
};

export type ActivityFileLibraryReason =
  | "demo"
  | "account_required"
  | "storage_not_configured"
  | "storage_not_ready";

export type ActivityFilesOverview =
  | {
      available: true;
      files: ActivityFileSummary[];
      daily: DailyFitnessRow[];
    }
  | {
      available: false;
      reason: ActivityFileLibraryReason;
      message: string;
      files: [];
      daily: [];
    };

export type ActivityFileDetailResponse = {
  file: ActivityFileSummary;
};

/** Chart-ready streams fetched from the compressed blob on demand. */
export type ActivityFileStreamsResponse = {
  streams: ActivityStreams;
  /** Full-resolution sample count stored in object storage. */
  originalLength: number;
  encoding: "gzip+json";
  bytes: number;
};
