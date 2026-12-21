import { toPublicAthlete } from "./sanitize";
import type { AthleteProfile } from "./types";

export const DEFAULT_INTERVALS_API_BASE = "https://intervals.icu/api/v1";

export type IntervalsFailureKind =
  | "unauthorized"
  | "forbidden"
  | "not_found"
  | "rate_limited"
  | "upstream"
  | "network"
  | "invalid_response";

export class IntervalsRequestError extends Error {
  readonly kind: IntervalsFailureKind;
  readonly status?: number;

  constructor(kind: IntervalsFailureKind, status?: number) {
    super(`intervals.icu request failed: ${kind}`);
    this.name = "IntervalsRequestError";
    this.kind = kind;
    this.status = status;
  }
}

type FetchLike = typeof fetch;

/**
 * Server-only base URL. The override exists for local tests with a mock
 * server; production deployments never set it.
 */
export function getIntervalsApiBase(): string {
  const configured = process.env.INTERVALS_API_BASE_URL?.trim();
  return (configured || DEFAULT_INTERVALS_API_BASE).replace(/\/+$/, "");
}

function basicAuthHeader(apiKey: string): string {
  // The API key is validated as printable ASCII before it gets here.
  return `Basic ${btoa(`API_KEY:${apiKey}`)}`;
}

export type IntervalsGetOptions = {
  signal?: AbortSignal;
  fetchImpl?: FetchLike;
  timeoutMs?: number;
  /** Query parameters supplied by the validated proxy allowlist. */
  query?: Record<string, string>;
};

export type IntervalsWriteMethod = "POST" | "PUT" | "DELETE";

export type IntervalsWriteOptions = Omit<IntervalsGetOptions, "query"> & {
  query?: Record<string, string>;
  body?: unknown;
};

function buildQueryString(query: Record<string, string> | undefined): string {
  if (!query) return "";
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) params.set(key, value);
  return params.toString();
}

function assertSafePath(path: string): void {
  if (
    !path.startsWith("/") ||
    path.startsWith("//") ||
    /[\s?#]/.test(path)
  ) {
    throw new Error("Invalid intervals.icu API path.");
  }
}

async function intervalsRequest(
  method: "GET" | IntervalsWriteMethod,
  path: string,
  apiKey: string,
  options: IntervalsGetOptions & { body?: unknown; formData?: FormData } = {},
): Promise<unknown> {
  assertSafePath(path);

  const fetchImpl = options.fetchImpl ?? fetch;
  const controller = new AbortController();
  const timeoutMs = options.timeoutMs ?? 15_000;
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  const onAbort = () => controller.abort();
  if (options.signal) {
    if (options.signal.aborted) controller.abort();
    else options.signal.addEventListener("abort", onAbort, { once: true });
  }

  const queryString = buildQueryString(options.query);
  const url = `${getIntervalsApiBase()}${path}${
    queryString ? `?${queryString}` : ""
  }`;

  const headers: Record<string, string> = {
    Authorization: basicAuthHeader(apiKey),
    Accept: "application/json",
  };
  let body: BodyInit | undefined;
  if (options.formData !== undefined) {
    body = options.formData;
  } else if (options.body !== undefined) {
    headers["Content-Type"] = "application/json";
    body = JSON.stringify(options.body);
  }

  let response: Response;
  try {
    response = await fetchImpl(url, {
      method,
      headers,
      body,
      cache: "no-store",
      // Never follow redirects with credentials attached.
      redirect: "manual",
      signal: controller.signal,
    });
  } catch {
    throw new IntervalsRequestError("network");
  } finally {
    clearTimeout(timer);
    options.signal?.removeEventListener("abort", onAbort);
  }

  if (response.status === 401) {
    throw new IntervalsRequestError("unauthorized", 401);
  }
  if (response.status === 403) {
    throw new IntervalsRequestError("forbidden", 403);
  }
  if (response.status === 404) {
    throw new IntervalsRequestError("not_found", 404);
  }
  if (response.status === 429) {
    throw new IntervalsRequestError("rate_limited", 429);
  }
  if (response.type === "opaqueredirect" || (response.status >= 300 && response.status < 400)) {
    throw new IntervalsRequestError("upstream", response.status);
  }
  if (!response.ok) {
    throw new IntervalsRequestError("upstream", response.status);
  }

  let text: string;
  try {
    text = await response.text();
  } catch {
    throw new IntervalsRequestError("invalid_response", response.status);
  }
  // Write endpoints such as mark-seen and delete can answer with no body.
  // Reads always need JSON, so an empty GET body is still an invalid response.
  if (method !== "GET" && text.trim().length === 0) return null;

  try {
    return JSON.parse(text) as unknown;
  } catch {
    throw new IntervalsRequestError("invalid_response", response.status);
  }
}

export function intervalsGet(
  path: string,
  apiKey: string,
  options: IntervalsGetOptions = {},
): Promise<unknown> {
  return intervalsRequest("GET", path, apiKey, options);
}

/** Create, update, or delete an intervals.icu resource with validated JSON. */
export function intervalsWrite(
  method: IntervalsWriteMethod,
  path: string,
  apiKey: string,
  options: IntervalsWriteOptions = {},
): Promise<unknown> {
  return intervalsRequest(method, path, apiKey, options);
}

export type IntervalsUploadOptions = {
  file: Blob;
  filename: string;
  query?: Record<string, string>;
  signal?: AbortSignal;
  fetchImpl?: FetchLike;
  timeoutMs?: number;
};

/** Upload an activity file (FIT, TCX, GPX, or ZIP) as multipart form data. */
export function intervalsUpload(
  path: string,
  apiKey: string,
  options: IntervalsUploadOptions,
): Promise<unknown> {
  const formData = new FormData();
  formData.append("file", options.file, options.filename);
  return intervalsRequest("POST", path, apiKey, {
    query: options.query,
    signal: options.signal,
    fetchImpl: options.fetchImpl,
    timeoutMs: options.timeoutMs ?? 60_000,
    formData,
  });
}

export async function validateAthleteConnection(
  apiKey: string,
  athleteId: string,
  options: Pick<IntervalsGetOptions, "fetchImpl" | "timeoutMs"> = {},
): Promise<AthleteProfile> {
  const raw = await intervalsGet(
    `/athlete/${encodeURIComponent(athleteId)}`,
    apiKey,
    options,
  );
  const athlete = toPublicAthlete(raw);
  if (!athlete) {
    throw new IntervalsRequestError("invalid_response");
  }
  return athlete;
}
