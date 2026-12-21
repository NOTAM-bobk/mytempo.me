import { getStravaConfig } from "./config";
import {
  toStravaActivities,
  toStravaActivity,
  toStravaAthlete,
  toStravaRefreshedTokens,
  toStravaTokenExchange,
} from "./sanitize";
import {
  STRAVA_API_BASE,
  STRAVA_OAUTH_TOKEN_URL,
  type StravaActivity,
  type StravaActivityUpdate,
  type StravaAthlete,
  type StravaTokens,
  type StravaUploadStatus,
} from "./types";

export type StravaFailureKind =
  | "not_configured"
  | "unauthorized"
  | "forbidden"
  | "not_found"
  | "rate_limited"
  | "upstream"
  | "network"
  | "invalid_response";

export class StravaRequestError extends Error {
  readonly kind: StravaFailureKind;
  readonly status?: number;

  constructor(kind: StravaFailureKind, status?: number) {
    super(`Strava request failed: ${kind}`);
    this.name = "StravaRequestError";
    this.kind = kind;
    this.status = status;
  }
}

type FetchLike = typeof fetch;

export type StravaFetchOptions = {
  signal?: AbortSignal;
  fetchImpl?: FetchLike;
  timeoutMs?: number;
};

const DEFAULT_TIMEOUT_MS = 15_000;

function assertSafePath(path: string): void {
  if (!path.startsWith("/") || path.startsWith("//") || /[\s?#]/.test(path)) {
    throw new Error("Invalid Strava API path.");
  }
}

type FetchOutcome = { status: number; text: string };

async function fetchWithTimeout(
  fetchImpl: FetchLike,
  url: string,
  init: RequestInit,
  options: StravaFetchOptions,
): Promise<FetchOutcome> {
  const controller = new AbortController();
  const timer = setTimeout(
    () => controller.abort(),
    options.timeoutMs ?? DEFAULT_TIMEOUT_MS,
  );
  const onAbort = () => controller.abort();
  if (options.signal) {
    if (options.signal.aborted) controller.abort();
    else options.signal.addEventListener("abort", onAbort, { once: true });
  }
  try {
    let response: Response;
    try {
      response = await fetchImpl(url, {
        ...init,
        cache: "no-store",
        // Never follow redirects with a bearer token or client secret attached.
        redirect: "manual",
        signal: controller.signal,
      });
    } catch {
      throw new StravaRequestError("network");
    }
    if (
      response.type === "opaqueredirect" ||
      (response.status >= 300 && response.status < 400)
    ) {
      await response.body?.cancel().catch(() => undefined);
      throw new StravaRequestError("upstream", response.status);
    }
    let text: string;
    try {
      text = await response.text();
    } catch {
      throw new StravaRequestError("invalid_response", response.status);
    }
    if (text.length > 1_000_000) {
      throw new StravaRequestError("invalid_response", response.status);
    }
    return { status: response.status, text };
  } finally {
    clearTimeout(timer);
    options.signal?.removeEventListener("abort", onAbort);
  }
}

function errorForStatus(status: number): StravaRequestError {
  if (status === 401) return new StravaRequestError("unauthorized", 401);
  if (status === 403) return new StravaRequestError("forbidden", 403);
  if (status === 404) return new StravaRequestError("not_found", 404);
  if (status === 429) return new StravaRequestError("rate_limited", 429);
  return new StravaRequestError("upstream", status);
}

async function postToken(
  form: URLSearchParams,
  options: StravaFetchOptions,
): Promise<unknown> {
  const config = getStravaConfig();
  if (!config) throw new StravaRequestError("not_configured");
  form.set("client_id", config.clientId);
  form.set("client_secret", config.clientSecret);

  const fetchImpl = options.fetchImpl ?? fetch;
  const outcome = await fetchWithTimeout(
    fetchImpl,
    STRAVA_OAUTH_TOKEN_URL,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
        Accept: "application/json",
      },
      body: form.toString(),
    },
    options,
  );
  if (outcome.status !== 200) {
    // Invalid or expired authorization codes and refresh tokens return 400/401.
    if (outcome.status === 400 || outcome.status === 401) {
      throw new StravaRequestError("unauthorized", outcome.status);
    }
    throw errorForStatus(outcome.status);
  }
  try {
    return JSON.parse(outcome.text) as unknown;
  } catch {
    throw new StravaRequestError("invalid_response");
  }
}

export type StravaTokenExchange = {
  tokens: StravaTokens;
  athleteId: string;
  athleteName: string | null;
};

/** Exchange the OAuth authorization code for access and refresh tokens. */
export async function exchangeStravaCode(
  code: string,
  options: StravaFetchOptions = {},
): Promise<StravaTokenExchange> {
  const parsed = toStravaTokenExchange(
    await postToken(
      new URLSearchParams({ code, grant_type: "authorization_code" }),
      options,
    ),
  );
  if (!parsed) throw new StravaRequestError("invalid_response");
  return parsed;
}

/** Refresh an expired access token. Strava may return a new refresh token. */
export async function refreshStravaToken(
  refreshToken: string,
  options: StravaFetchOptions = {},
): Promise<StravaTokens> {
  const parsed = toStravaRefreshedTokens(
    await postToken(
      new URLSearchParams({
        grant_type: "refresh_token",
        refresh_token: refreshToken,
      }),
      options,
    ),
    refreshToken,
  );
  if (!parsed) throw new StravaRequestError("invalid_response");
  return parsed;
}

async function stravaApiRequest(
  method: "GET" | "PUT",
  path: string,
  accessToken: string,
  options: {
    query?: Record<string, string>;
    body?: unknown;
  } & StravaFetchOptions = {},
): Promise<unknown> {
  assertSafePath(path);
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(options.query ?? {})) {
    params.set(key, value);
  }
  const query = params.toString();
  const url = `${STRAVA_API_BASE}${path}${query ? `?${query}` : ""}`;

  const headers: Record<string, string> = {
    Authorization: `Bearer ${accessToken}`,
    Accept: "application/json",
  };
  let body: string | undefined;
  if (options.body !== undefined) {
    headers["Content-Type"] = "application/json";
    body = JSON.stringify(options.body);
  }

  const outcome = await fetchWithTimeout(
    options.fetchImpl ?? fetch,
    url,
    { method, headers, body },
    options,
  );
  if (outcome.status < 200 || outcome.status >= 300) {
    throw errorForStatus(outcome.status);
  }
  if (outcome.text.trim().length === 0) {
    if (method === "PUT") return null;
    throw new StravaRequestError("invalid_response", outcome.status);
  }
  try {
    return JSON.parse(outcome.text) as unknown;
  } catch {
    throw new StravaRequestError("invalid_response", outcome.status);
  }
}

/** Fetch the athlete profile with shoes and bikes. Needs profile:read_all. */
export async function fetchStravaAthlete(
  accessToken: string,
  options: StravaFetchOptions = {},
): Promise<StravaAthlete> {
  const raw = await stravaApiRequest("GET", "/athlete", accessToken, options);
  const athlete = toStravaAthlete(raw);
  if (!athlete) throw new StravaRequestError("invalid_response");
  return athlete;
}

export async function fetchStravaActivities(
  accessToken: string,
  input: { after?: number; before?: number; perPage?: number; page?: number },
  options: StravaFetchOptions = {},
): Promise<StravaActivity[]> {
  const query: Record<string, string> = {
    per_page: String(Math.min(Math.max(input.perPage ?? 60, 1), 200)),
    page: String(Math.min(Math.max(input.page ?? 1, 1), 50)),
  };
  if (input.after !== undefined) query.after = String(Math.floor(input.after));
  if (input.before !== undefined) {
    query.before = String(Math.floor(input.before));
  }
  const raw = await stravaApiRequest(
    "GET",
    "/athlete/activities",
    accessToken,
    { ...options, query },
  );
  const activities = toStravaActivities(raw);
  if (!activities) throw new StravaRequestError("invalid_response");
  return activities;
}

export async function fetchStravaActivity(
  accessToken: string,
  activityId: string,
  options: StravaFetchOptions = {},
): Promise<StravaActivity> {
  if (!/^\d{1,20}$/.test(activityId)) {
    throw new StravaRequestError("not_found", 404);
  }
  const raw = await stravaApiRequest(
    "GET",
    `/activities/${activityId}`,
    accessToken,
    options,
  );
  const activity = toStravaActivity(raw);
  if (!activity) throw new StravaRequestError("invalid_response");
  return activity;
}

/** Update an activity's name, description, gear, sport type, or flags. */
export async function updateStravaActivity(
  accessToken: string,
  activityId: string,
  patch: StravaActivityUpdate,
  options: StravaFetchOptions = {},
): Promise<StravaActivity> {
  if (!/^\d{1,20}$/.test(activityId)) {
    throw new StravaRequestError("not_found", 404);
  }
  const body: Record<string, string | boolean> = {};
  if (patch.name !== undefined) body.name = patch.name;
  if (patch.description !== undefined) body.description = patch.description;
  if (patch.gearId !== undefined) body.gear_id = patch.gearId;
  if (patch.sportType !== undefined) body.sport_type = patch.sportType;
  if (patch.commute !== undefined) body.commute = patch.commute;
  if (patch.trainer !== undefined) body.trainer = patch.trainer;
  if (Object.keys(body).length === 0) {
    throw new StravaRequestError("invalid_response");
  }
  const raw = await stravaApiRequest(
    "PUT",
    `/activities/${activityId}`,
    accessToken,
    { ...options, body },
  );
  const activity = toStravaActivity(raw);
  if (!activity) throw new StravaRequestError("invalid_response");
  return activity;
}

/** Strava upload format for a file name, or null when Strava rejects the type. */
export function stravaUploadDataType(filename: string): string | null {
  const lower = filename.trim().toLowerCase();
  if (lower.endsWith(".fit.gz")) return "fit.gz";
  if (lower.endsWith(".tcx.gz")) return "tcx.gz";
  if (lower.endsWith(".gpx.gz")) return "gpx.gz";
  if (lower.endsWith(".fit")) return "fit";
  if (lower.endsWith(".tcx")) return "tcx";
  if (lower.endsWith(".gpx")) return "gpx";
  return null;
}

function toStravaUploadStatus(raw: unknown): StravaUploadStatus | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const record = raw as Record<string, unknown>;
  const text = (value: unknown, max: number) =>
    typeof value === "string" && value.trim().length > 0
      ? value.trim().slice(0, max)
      : null;
  const idRaw = record.id ?? record.id_str;
  const id =
    typeof idRaw === "number" && Number.isFinite(idRaw)
      ? String(idRaw)
      : text(idRaw, 40);
  const activityRaw = record.activity_id;
  const activityId =
    typeof activityRaw === "number" && Number.isSafeInteger(activityRaw) && activityRaw > 0
      ? String(activityRaw)
      : typeof activityRaw === "string" && /^\d{1,20}$/.test(activityRaw.trim())
        ? activityRaw.trim()
        : null;
  return {
    id,
    status: text(record.status, 200),
    activityId,
    error: text(record.error, 300),
  };
}

/** Upload a FIT, TCX, or GPX file to Strava. Processing finishes later. */
export async function uploadStravaActivity(
  accessToken: string,
  input: {
    file: Blob;
    filename: string;
    dataType: string;
    name?: string;
    description?: string;
  },
  options: StravaFetchOptions = {},
): Promise<StravaUploadStatus> {
  if (!["fit", "fit.gz", "tcx", "tcx.gz", "gpx", "gpx.gz"].includes(input.dataType)) {
    throw new StravaRequestError("invalid_response");
  }
  const form = new FormData();
  form.append("file", input.file, input.filename);
  form.append("data_type", input.dataType);
  if (input.name) form.append("name", input.name.slice(0, 80));
  if (input.description) form.append("description", input.description.slice(0, 1000));

  const outcome = await fetchWithTimeout(
    options.fetchImpl ?? fetch,
    `${STRAVA_API_BASE}/uploads`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        Accept: "application/json",
      },
      body: form,
    },
    { ...options, timeoutMs: options.timeoutMs ?? 30_000 },
  );
  if (outcome.status < 200 || outcome.status >= 300) {
    throw errorForStatus(outcome.status);
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(outcome.text) as unknown;
  } catch {
    throw new StravaRequestError("invalid_response", outcome.status);
  }
  const status = toStravaUploadStatus(parsed);
  if (!status) throw new StravaRequestError("invalid_response", outcome.status);
  if (status.error) {
    throw new StravaRequestError("upstream", outcome.status);
  }
  return status;
}

/** Check one Strava upload. Called in a short loop after an upload. */
export async function fetchStravaUploadStatus(
  accessToken: string,
  uploadId: string,
  options: StravaFetchOptions = {},
): Promise<StravaUploadStatus> {
  if (!/^[A-Za-z0-9_-]{1,40}$/.test(uploadId)) {
    throw new StravaRequestError("not_found", 404);
  }
  const raw = await stravaApiRequest(
    "GET",
    `/uploads/${uploadId}`,
    accessToken,
    options,
  );
  const status = toStravaUploadStatus(raw);
  if (!status) throw new StravaRequestError("invalid_response");
  return status;
}

/**
 * Wait a short time for Strava to process an upload. Returns the new activity
 * ID, or an error message when Strava rejects the file or takes too long.
 */
export async function waitForStravaUpload(
  accessToken: string,
  uploadId: string,
  options: StravaFetchOptions & { attempts?: number; delayMs?: number } = {},
): Promise<{ activityId: string | null; error: string | null }> {
  const attempts = Math.min(Math.max(options.attempts ?? 10, 1), 20);
  const delayMs = Math.min(Math.max(options.delayMs ?? 1_200, 0), 5_000);
  let last: StravaUploadStatus | null = null;
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    last = await fetchStravaUploadStatus(accessToken, uploadId, options);
    if (last.activityId) return { activityId: last.activityId, error: null };
    if (last.error) {
      return { activityId: null, error: last.error.slice(0, 200) };
    }
    if (attempt < attempts - 1) {
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  }
  return {
    activityId: null,
    error:
      last?.error ??
      "Strava is still processing this upload. It should appear in Strava soon.",
  };
}
