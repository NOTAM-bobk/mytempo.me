export class ApiClientError extends Error {
  readonly status: number;
  readonly code: string;
  readonly field?: string;
  readonly retryAfterSeconds?: number;

  constructor(
    status: number,
    code: string,
    message: string,
    field?: string,
    retryAfterSeconds?: number,
  ) {
    super(message);
    this.name = "ApiClientError";
    this.status = status;
    this.code = code;
    this.field = field;
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

type ErrorEnvelope = {
  error?: {
    code?: unknown;
    message?: unknown;
    field?: unknown;
  };
};

/**
 * Ask the server to skip its response cache for requests that start within
 * this window. Used by manual refresh so it always fetches fresh data.
 */
let freshDataUntilMs = 0;

export function requestFreshData(windowMs = 5_000): void {
  freshDataUntilMs = Math.max(freshDataUntilMs, Date.now() + windowMs);
}

function wantsFreshData(): boolean {
  return Date.now() < freshDataUntilMs;
}

async function readJson(response: Response): Promise<unknown> {
  try {
    return (await response.json()) as unknown;
  } catch {
    return null;
  }
}

function readRetryAfter(response: Response): number | undefined {
  const header = response.headers.get("retry-after")?.trim();
  if (!header || !/^\d+$/.test(header)) return undefined;
  const seconds = Number(header);
  return Number.isFinite(seconds) && seconds > 0 ? seconds : undefined;
}

export async function apiJson<T>(
  url: string,
  init: RequestInit = {},
): Promise<T> {
  const headers = new Headers(init.headers);
  headers.set("Accept", "application/json");
  if (typeof init.body === "string") {
    headers.set("Content-Type", "application/json");
  }
  const method = (init.method ?? "GET").toUpperCase();
  if (method === "GET" && wantsFreshData()) {
    headers.set("X-Skip-Cache", "1");
  }

  let response: Response;
  try {
    response = await fetch(url, {
      ...init,
      headers,
      credentials: "same-origin",
      cache: "no-store",
    });
  } catch {
    throw new ApiClientError(
      0,
      "network",
      "Could not reach the server. Check your connection and try again.",
    );
  }

  const body = await readJson(response);

  if (!response.ok) {
    const error = (body as ErrorEnvelope | null)?.error;
    const code = typeof error?.code === "string" ? error.code : "unknown";
    const message =
      typeof error?.message === "string"
        ? error.message
        : "The request failed. Try again.";
    const field = typeof error?.field === "string" ? error.field : undefined;
    throw new ApiClientError(
      response.status,
      code,
      message,
      field,
      readRetryAfter(response),
    );
  }

  return body as T;
}
