import {
  parseGoogleSyncState,
  type GoogleSyncState,
} from "./sync-state";

/**
 * Server-only storage adapter for Google Calendar sync history.
 *
 * One row per zone2 account in mytempo_google_sync keeps the last sync
 * result and short change markers. When the table is missing, Google sync
 * still works without history; Settings shows that history is unavailable.
 */

export const GOOGLE_SYNC_STORE_TIMEOUT_MS = 10_000;

export class GoogleSyncStoreError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = "GoogleSyncStoreError";
  }
}

function storeConfig(): { url: string; key: string } | null {
  const rawUrl = process.env.SUPABASE_URL?.trim();
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!rawUrl || !key) return null;
  let url: URL;
  try {
    url = new URL(rawUrl);
  } catch {
    return null;
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return null;
  return { url: rawUrl.replace(/\/+$/, ""), key };
}

export function isGoogleSyncStoreConfigured(): boolean {
  return storeConfig() !== null;
}

type RestOptions = {
  method?: "GET" | "POST" | "DELETE";
  query?: Record<string, string | undefined>;
  body?: unknown;
  prefer?: string;
};

async function rest<T>(path: string, options: RestOptions = {}): Promise<T> {
  const config = storeConfig();
  if (!config) {
    throw new GoogleSyncStoreError(
      503,
      "google_sync_not_configured",
      "Google sync history storage is not configured on this deployment.",
    );
  }
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(options.query ?? {})) {
    if (value !== undefined) params.set(key, value);
  }
  const query = params.toString();
  const url = `${config.url}/rest/v1/${path}${query ? `?${query}` : ""}`;
  const headers: Record<string, string> = {
    apikey: config.key,
    Authorization: `Bearer ${config.key}`,
    Accept: "application/json",
  };
  if (options.body !== undefined) headers["Content-Type"] = "application/json";
  if (options.prefer) headers.Prefer = options.prefer;

  const controller = new AbortController();
  const timer = setTimeout(
    () => controller.abort(),
    GOOGLE_SYNC_STORE_TIMEOUT_MS,
  );
  let response: Response;
  try {
    response = await fetch(url, {
      method: options.method ?? "GET",
      headers,
      body:
        options.body === undefined ? undefined : JSON.stringify(options.body),
      cache: "no-store",
      signal: controller.signal,
    });
  } catch {
    throw new GoogleSyncStoreError(
      502,
      "google_sync_unreachable",
      "Google sync history storage could not be reached.",
    );
  } finally {
    clearTimeout(timer);
  }

  const text = await response.text().catch(() => "");
  if (!response.ok) {
    if (
      response.status === 404 ||
      /PGRST205|42P01|does not exist/i.test(text)
    ) {
      throw new GoogleSyncStoreError(
        503,
        "google_sync_store_not_ready",
        "Google sync history storage is not ready. Run the Google sync database migration.",
      );
    }
    throw new GoogleSyncStoreError(
      502,
      "google_sync_store_error",
      "Google sync history storage returned an error.",
    );
  }
  if (!text) return null as T;
  try {
    return JSON.parse(text) as T;
  } catch {
    throw new GoogleSyncStoreError(
      502,
      "google_sync_store_error",
      "Google sync history storage returned an unreadable answer.",
    );
  }
}

/** Stored sync history for an account, or null when none was saved yet. */
export async function loadGoogleSyncState(
  accountId: string,
): Promise<GoogleSyncState | null> {
  const rows = await rest<unknown[]>("mytempo_google_sync", {
    query: {
      select: "state",
      account_id: `eq.${accountId}`,
      limit: "1",
    },
  });
  const row = Array.isArray(rows) ? rows[0] : null;
  if (!row || typeof row !== "object") return null;
  return parseGoogleSyncState((row as { state?: unknown }).state);
}

/** Insert or replace the sync history row for an account. */
export async function saveGoogleSyncState(
  accountId: string,
  state: GoogleSyncState,
): Promise<void> {
  await rest("mytempo_google_sync", {
    method: "POST",
    query: { on_conflict: "account_id" },
    body: {
      account_id: accountId,
      state,
      updated_at: new Date().toISOString(),
    },
    prefer: "resolution=merge-duplicates,return=minimal",
  });
}

/** Remove the sync history row for an account (best effort on disconnect). */
export async function clearGoogleSyncState(accountId: string): Promise<void> {
  await rest("mytempo_google_sync", {
    method: "DELETE",
    query: { account_id: `eq.${accountId}` },
    prefer: "return=minimal",
  });
}
