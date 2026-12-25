import {
  parseCustomMetricList,
  parseCustomMetricOutcome,
  type CustomMetric,
  type CustomMetricOutcome,
  type StoredCustomMetricOutcome,
} from "@/lib/activity-files/custom-metrics";
import { getAccountData } from "@/lib/account/supabase";

/**
 * Server-only storage for custom metric outcomes (table
 * mytempo_activity_metrics). Rows are only reached through the PostgREST API
 * with the service role key; Row Level Security is on with no public
 * policies. See supabase/migrations/20261231000000_activity_metrics.sql.
 */

const REQUEST_TIMEOUT_MS = 10_000;

export class ActivityMetricsStoreError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = "ActivityMetricsStoreError";
  }
}

const NOT_CONFIGURED_MESSAGE =
  "Custom metric results need Supabase storage on this deployment. Add SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY, then redeploy.";
const NOT_READY_MESSAGE =
  "Custom metric results are not saved yet. Run supabase/migrations/20261231000000_activity_metrics.sql in the Supabase SQL editor, then try again.";

type StoreConfig = { url: string; key: string };

function storeConfig(): StoreConfig | null {
  const rawUrl = process.env.SUPABASE_URL?.trim();
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!rawUrl || !key) return null;
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return null;
  } catch {
    return null;
  }
  return { url: rawUrl.replace(/\/+$/, ""), key };
}

export function isActivityMetricsStoreConfigured(): boolean {
  return storeConfig() !== null;
}

type RestOptions = {
  method?: "GET" | "POST" | "PATCH" | "DELETE";
  query?: Record<string, string | undefined>;
  body?: unknown;
  prefer?: string;
};

async function rest<T>(path: string, options: RestOptions = {}): Promise<T> {
  const config = storeConfig();
  if (!config) {
    throw new ActivityMetricsStoreError(
      503,
      "storage_not_configured",
      NOT_CONFIGURED_MESSAGE,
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
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  let response: Response;
  try {
    response = await fetch(url, {
      method: options.method ?? "GET",
      headers,
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
      cache: "no-store",
      signal: controller.signal,
    });
  } catch {
    throw new ActivityMetricsStoreError(
      502,
      "metrics_store_unreachable",
      "Custom metric storage could not be reached. Try again.",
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
      throw new ActivityMetricsStoreError(
        503,
        "metrics_store_not_ready",
        NOT_READY_MESSAGE,
      );
    }
    if (response.status === 401 || response.status === 403) {
      throw new ActivityMetricsStoreError(
        503,
        "metrics_store_not_ready",
        "Custom metric storage rejected the server key. Check the database settings.",
      );
    }
    throw new ActivityMetricsStoreError(
      502,
      "metrics_store_error",
      "Custom metric storage returned an error. Try again.",
    );
  }
  if (!text) return null as T;
  try {
    return JSON.parse(text) as T;
  } catch {
    throw new ActivityMetricsStoreError(
      502,
      "metrics_store_error",
      "Custom metric storage returned an unreadable answer. Try again.",
    );
  }
}

export type MetricSourceKind = "activity" | "file";

export type MetricOutcomeInput = {
  metricId: string;
  metricUpdatedAt: string;
  outcome: CustomMetricOutcome;
};

type MetricResultRow = {
  metric_id?: unknown;
  metric_updated_at?: unknown;
  result?: unknown;
};

/** Saved outcomes for one activity or file, oldest metric first is not required. */
export async function listStoredMetricOutcomes(
  accountId: string,
  sourceKind: MetricSourceKind,
  sourceId: string,
): Promise<StoredCustomMetricOutcome[]> {
  const rows = await rest<MetricResultRow[]>("mytempo_activity_metrics", {
    query: {
      select: "metric_id,metric_updated_at,result",
      account_id: `eq.${accountId}`,
      source_kind: `eq.${sourceKind}`,
      source_id: `eq.${sourceId}`,
      limit: "60",
    },
  });
  if (!Array.isArray(rows)) return [];
  const outcomes: StoredCustomMetricOutcome[] = [];
  for (const row of rows) {
    const metricId = typeof row.metric_id === "string" ? row.metric_id : null;
    const metricUpdatedAt =
      typeof row.metric_updated_at === "string" ? row.metric_updated_at : null;
    const outcome = parseCustomMetricOutcome(row.result);
    if (metricId && metricUpdatedAt && outcome) {
      outcomes.push({ metricId, metricUpdatedAt, outcome });
    }
  }
  return outcomes;
}

/** Insert or replace the outcomes for one source. */
export async function saveMetricOutcomes(
  accountId: string,
  sourceKind: MetricSourceKind,
  sourceId: string,
  entries: readonly MetricOutcomeInput[],
): Promise<void> {
  if (entries.length === 0) return;
  const computedAt = new Date().toISOString();
  await rest<null>("mytempo_activity_metrics", {
    method: "POST",
    query: {
      on_conflict: "account_id,source_kind,source_id,metric_id",
    },
    prefer: "resolution=merge-duplicates,return=minimal",
    body: entries.map((entry) => ({
      account_id: accountId,
      source_kind: sourceKind,
      source_id: sourceId,
      metric_id: entry.metricId,
      metric_updated_at: entry.metricUpdatedAt,
      result: entry.outcome,
      computed_at: computedAt,
    })),
  });
}

/**
 * The account's saved metric formulas, read from the synced account data row.
 * Used by background jobs that apply metrics to newly processed files.
 */
export async function loadAccountCustomMetrics(
  accountId: string,
): Promise<CustomMetric[]> {
  const row = await getAccountData(accountId);
  if (!row || row.customMetrics === null || row.customMetrics === undefined) {
    return [];
  }
  return parseCustomMetricList(row.customMetrics) ?? [];
}
