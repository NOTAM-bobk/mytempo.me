export const STRAVA_API_BASE = "https://www.strava.com/api/v3";
export const STRAVA_OAUTH_AUTHORIZE_URL = "https://www.strava.com/oauth/authorize";
export const STRAVA_OAUTH_TOKEN_URL = "https://www.strava.com/oauth/token";

/** Scopes needed to read activities and gear, and to update activities. */
export const STRAVA_SCOPES = [
  "read",
  "profile:read_all",
  "activity:read_all",
  "activity:write",
] as const;

export type StravaTokens = {
  accessToken: string;
  refreshToken: string;
  /** Unix time in seconds when the access token expires. */
  expiresAt: number;
  scope: string | null;
};

export type StravaGear = {
  id: string;
  name: string;
  primary: boolean;
  distanceMeters: number | null;
};

export type StravaAthlete = {
  id: string;
  name: string;
  shoes: StravaGear[];
  bikes: StravaGear[];
};

/** Allowlisted Strava activity summary or detail. */
export type StravaActivity = {
  id: string;
  name: string;
  description: string | null;
  sportType: string | null;
  type: string | null;
  startDate: string | null;
  startDateLocal: string | null;
  /** Unix time in seconds when the activity started. */
  startEpoch: number | null;
  distanceMeters: number | null;
  movingTimeSeconds: number | null;
  elapsedTimeSeconds: number | null;
  averageSpeedMps: number | null;
  averageHeartRate: number | null;
  maxHeartRate: number | null;
  averageWatts: number | null;
  trainingLoad: number | null;
  gearId: string | null;
  manual: boolean;
  isPrivate: boolean;
  trainer: boolean;
  commute: boolean;
};

/** Fields mytempo.me may change on a Strava activity. */
export type StravaActivityUpdate = {
  name?: string;
  description?: string;
  gearId?: string;
  sportType?: string;
  commute?: boolean;
  trainer?: boolean;
};

/** Result of a Strava activity file upload check. */
export type StravaUploadStatus = {
  id: string | null;
  status: string | null;
  activityId: string | null;
  error: string | null;
};
