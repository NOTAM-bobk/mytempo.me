import type { GarminConnectResult, GarminProfile } from "./types";

export const DEFAULT_GARMIN_API_BASE = "https://personal.connectapi.garmin.com";
export const GARMIN_TOKEN_PATH =
  "/personalapitoken-service/personal-api/personal-api-key/token";
const TOKEN_REFRESH_WINDOW_MS = 60 * 60 * 1_000;
const DEFAULT_TIMEOUT_MS = 15_000;

export type GarminFailureKind =
  | "unauthorized"
  | "forbidden"
  | "not_found"
  | "rate_limited"
  | "upstream"
  | "network"
  | "invalid_response";

export class GarminRequestError extends Error {
  readonly kind: GarminFailureKind;
  readonly status?: number;

  constructor(kind: GarminFailureKind, status?: number) {
    super(`Garmin request failed: ${kind}`);
    this.name = "GarminRequestError";
    this.kind = kind;
    this.status = status;
  }
}

type FetchLike = typeof fetch;

type RequestOptions = {
  signal?: AbortSignal;
  fetchImpl?: FetchLike;
  timeoutMs?: number;
};

export type GarminGetOptions = RequestOptions & {
  query?: Record<string, string>;
};

type TokenEntry = { token: string; expiresAtMs: number };

const tokenCache = new Map<string, TokenEntry>();
const inflightTokens = new Map<string, Promise<TokenEntry>>();

/**
 * Server-only base URL. The override exists for local preview and tests with
 * a mock server; production deployments never set it.
 */
export function getGarminApiBase(): string {
  const configured = process.env.GARMIN_API_BASE_URL?.trim();
  return (configured || DEFAULT_GARMIN_API_BASE).replace(/\/+$/, "");
}

export function clearGarminTokenCache(): void {
  tokenCache.clear();
  inflightTokens.clear();
}

function decodeJwtExpiryMs(token: string): number | null {
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  try {
    const payload = parts[1]!.replace(/-/g, "+").replace(/_/g, "/");
    const padded = payload + "=".repeat((4 - (payload.length % 4)) % 4);
    const binary = atob(padded);
    const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));
    const decoded = JSON.parse(new TextDecoder().decode(bytes)) as unknown;
    if (!decoded || typeof decoded !== "object") return null;
    const exp = (decoded as { exp?: unknown }).exp;
    if (typeof exp !== "number" || !Number.isFinite(exp)) return null;
    return exp * 1_000;
  } catch {
    return null;
  }
}

function createTimeoutRequest(options: RequestOptions): {
  signal: AbortSignal;
  cleanup: () => void;
} {
  const controller = new AbortController();
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const onAbort = () => controller.abort();
  if (options.signal) {
    if (options.signal.aborted) controller.abort();
    else options.signal.addEventListener("abort", onAbort, { once: true });
  }
  return {
    signal: controller.signal,
    cleanup: () => {
      clearTimeout(timer);
      options.signal?.removeEventListener("abort", onAbort);
    },
  };
}

async function requestToken(
  apiKey: string,
  options: RequestOptions,
): Promise<TokenEntry> {
  const fetchImpl = options.fetchImpl ?? fetch;
  const base = getGarminApiBase();
  const { signal, cleanup } = createTimeoutRequest(options);

  let response: Response;
  try {
    response = await fetchImpl(`${base}${GARMIN_TOKEN_PATH}`, {
      method: "POST",
      headers: {
        Accept: "*/*",
        Authorization: `ApiKey ${apiKey}`,
      },
      cache: "no-store",
      redirect: "manual",
      signal,
    });
  } catch {
    throw new GarminRequestError("network");
  } finally {
    cleanup();
  }

  if (
    response.type === "opaqueredirect" ||
    (response.status >= 300 && response.status < 400)
  ) {
    throw new GarminRequestError("upstream", response.status);
  }
  if (response.status === 400 || response.status === 401 || response.status === 403) {
    throw new GarminRequestError("unauthorized", response.status);
  }
  if (response.status === 429) {
    throw new GarminRequestError("rate_limited", 429);
  }
  if (!response.ok) {
    throw new GarminRequestError("upstream", response.status);
  }

  let token: string;
  try {
    token = (await response.text()).trim();
  } catch {
    throw new GarminRequestError("invalid_response", response.status);
  }
  const expiresAtMs = token ? decodeJwtExpiryMs(token) : null;
  if (!token || expiresAtMs === null || expiresAtMs <= Date.now()) {
    throw new GarminRequestError("invalid_response", response.status);
  }
  return { token, expiresAtMs };
}

async function getAccessToken(
  apiKey: string,
  options: RequestOptions & { forceRefresh?: boolean },
): Promise<string> {
  const cacheKey = `${getGarminApiBase()}\0${apiKey}`;
  const canUseCache = options.fetchImpl === undefined;

  if (canUseCache && !options.forceRefresh) {
    const cached = tokenCache.get(cacheKey);
    if (cached && cached.expiresAtMs - Date.now() > TOKEN_REFRESH_WINDOW_MS) {
      return cached.token;
    }
  }

  if (canUseCache && !options.forceRefresh) {
    const pending = inflightTokens.get(cacheKey);
    if (pending) return (await pending).token;
  }

  const request = requestToken(apiKey, options).then((entry) => {
    if (canUseCache) {
      if (tokenCache.size >= 100) {
        const oldest = tokenCache.keys().next().value;
        if (oldest !== undefined) tokenCache.delete(oldest);
      }
      tokenCache.set(cacheKey, entry);
    }
    return entry;
  });

  if (canUseCache) {
    inflightTokens.set(cacheKey, request);
    request.finally(() => inflightTokens.delete(cacheKey)).catch(() => {});
  }

  return (await request).token;
}

function buildQueryString(query: Record<string, string> | undefined): string {
  if (!query) return "";
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) params.set(key, value);
  return params.toString();
}

function assertSafePath(path: string): void {
  if (!path.startsWith("/") || path.startsWith("//") || /[\s?#]/.test(path)) {
    throw new Error("Invalid Garmin API path.");
  }
}

async function garminGetOnce(
  path: string,
  apiKey: string,
  options: GarminGetOptions,
  forceRefresh: boolean,
): Promise<unknown> {
  const fetchImpl = options.fetchImpl ?? fetch;
  const base = getGarminApiBase();
  const token = await getAccessToken(apiKey, {
    fetchImpl: options.fetchImpl,
    signal: options.signal,
    timeoutMs: options.timeoutMs,
    forceRefresh,
  });
  const queryString = buildQueryString(options.query);
  const { signal, cleanup } = createTimeoutRequest(options);

  let response: Response;
  try {
    response = await fetchImpl(
      `${base}${path}${queryString ? `?${queryString}` : ""}`,
      {
        method: "GET",
        headers: {
          Accept: "application/json",
          Authorization: `Bearer ${token}`,
        },
        cache: "no-store",
        redirect: "manual",
        signal,
      },
    );
  } catch {
    throw new GarminRequestError("network");
  } finally {
    cleanup();
  }

  if (response.status === 401) {
    throw new GarminRequestError("unauthorized", 401);
  }
  if (response.status === 403) {
    throw new GarminRequestError("forbidden", 403);
  }
  if (response.status === 404) {
    throw new GarminRequestError("not_found", 404);
  }
  if (response.status === 429) {
    throw new GarminRequestError("rate_limited", 429);
  }
  if (
    response.type === "opaqueredirect" ||
    (response.status >= 300 && response.status < 400)
  ) {
    throw new GarminRequestError("upstream", response.status);
  }
  if (!response.ok) {
    throw new GarminRequestError("upstream", response.status);
  }

  let text: string;
  try {
    text = await response.text();
  } catch {
    throw new GarminRequestError("invalid_response", response.status);
  }
  if (response.status === 204 || text.trim().length === 0) return null;

  try {
    return JSON.parse(text) as unknown;
  } catch {
    throw new GarminRequestError("invalid_response", response.status);
  }
}

export async function garminGet(
  path: string,
  apiKey: string,
  options: GarminGetOptions = {},
): Promise<unknown> {
  assertSafePath(path);
  try {
    return await garminGetOnce(path, apiKey, options, false);
  } catch (error) {
    if (error instanceof GarminRequestError && error.kind === "unauthorized") {
      // Garmin tokens last 24 hours; an early 401 can be fixed with a new one.
      return garminGetOnce(path, apiKey, options, true);
    }
    throw error;
  }
}

function toProfile(raw: unknown): GarminProfile | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const record = raw as Record<string, unknown>;
  return {
    displayName:
      typeof record.displayName === "string" && record.displayName.trim()
        ? record.displayName.trim()
        : null,
  };
}

export async function validateGarminConnection(
  apiKey: string,
  options: Pick<GarminGetOptions, "fetchImpl" | "timeoutMs" | "signal"> = {},
): Promise<GarminConnectResult> {
  const raw = await garminGet(
    "/userprofile-service/userprofile/settings",
    apiKey,
    options,
  );
  const profile = toProfile(raw);
  if (!profile) throw new GarminRequestError("invalid_response");
  return { profile };
}
