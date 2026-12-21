import {
  automationRuleSchema,
  type AutomationRule,
} from "@/lib/automation";
import type { PlannedActivityRecord } from "@/lib/automation-planned";
import type { UnitSystem } from "@/lib/units";
import type {
  StravaAutomationActivityResult,
  StravaAutomationApplied,
} from "@/lib/strava/automation";

/**
 * Server-only storage adapter for background automations.
 *
 * Background jobs (Strava webhook, cron, upload follow-up) need the rules,
 * provider credentials, and run state without a browser open. When Supabase
 * is configured, one small row per athlete keeps them server-side. The
 * session token is stored in the same AES-256-GCM format as the cookie, so
 * no plaintext key ever lives in the table. Without Supabase the app still
 * works: automations run from the open page and right after uploads.
 */

export const AUTOMATION_STORE_TIMEOUT_MS = 10_000;

export class AutomationStoreError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = "AutomationStoreError";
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

export function isAutomationStoreConfigured(): boolean {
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
    throw new AutomationStoreError(
      503,
      "automation_store_not_configured",
      "Background automation storage is not configured on this deployment.",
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
    AUTOMATION_STORE_TIMEOUT_MS,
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
    throw new AutomationStoreError(
      502,
      "automation_store_unreachable",
      "Background automation storage could not be reached.",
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
      throw new AutomationStoreError(
        503,
        "automation_store_not_ready",
        "Background automation storage is not ready. Run the automation database migration.",
      );
    }
    throw new AutomationStoreError(
      502,
      "automation_store_error",
      "Background automation storage returned an error.",
    );
  }
  if (!text) return null as T;
  try {
    return JSON.parse(text) as T;
  } catch {
    throw new AutomationStoreError(
      502,
      "automation_store_error",
      "Background automation storage returned an unreadable answer.",
    );
  }
}

/* -------------------------------------------------------------------------- */
/* Stored state                                                               */
/* -------------------------------------------------------------------------- */

export type AutomationActivityResult = StravaAutomationActivityResult & {
  target: "strava" | "intervals";
};

export type AutomationRecap = {
  id: string;
  ruleId: string;
  ruleName: string;
  periodStart: string;
  periodEnd: string;
  text: string;
  createdAt: string;
};

export type AutomationServerState = {
  stravaLastCheckedAt: number | null;
  stravaProcessedIds: string[];
  intervalsLastCheckedAt: number | null;
  intervalsProcessedIds: string[];
  /** Unix seconds when each activity rule was saved on the server. */
  ruleActivatedAt: Record<string, number>;
  /** Unix milliseconds of the last scheduled recap slot per repeat rule. */
  recapBaselines: Record<string, number>;
  /** Unix milliseconds of the last planned-activity slot per repeat rule. */
  plannedBaselines: Record<string, number>;
  lastRunAt: string | null;
  lastResults: AutomationActivityResult[];
  recaps: AutomationRecap[];
  /** Planned workouts added by repeat rules, newest first. */
  plannedActivities: PlannedActivityRecord[];
};

const MAX_PROCESSED_IDS = 300;
const MAX_STORED_RESULTS = 30;
const MAX_STORED_RECAPS = 20;
const MAX_STORED_PLANNED = 20;

export function emptyAutomationState(): AutomationServerState {
  return {
    stravaLastCheckedAt: null,
    stravaProcessedIds: [],
    intervalsLastCheckedAt: null,
    intervalsProcessedIds: [],
    ruleActivatedAt: {},
    recapBaselines: {},
    plannedBaselines: {},
    lastRunAt: null,
    lastResults: [],
    recaps: [],
    plannedActivities: [],
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function stringArray(value: unknown, maxItems: number): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((item): item is string => typeof item === "string" && item.length > 0)
    .slice(-maxItems);
}

function numberRecord(value: unknown): Record<string, number> {
  if (!isRecord(value)) return {};
  const result: Record<string, number> = {};
  for (const [key, entry] of Object.entries(value)) {
    if (typeof entry === "number" && Number.isFinite(entry)) result[key] = entry;
  }
  return result;
}

function parseApplied(value: unknown): StravaAutomationApplied {
  if (!isRecord(value)) return {};
  const applied: StravaAutomationApplied = {};
  if (typeof value.name === "string") applied.name = value.name;
  if (typeof value.description === "string") applied.description = value.description;
  if (typeof value.gearId === "string") applied.gearId = value.gearId;
  if (typeof value.gearName === "string") applied.gearName = value.gearName;
  if (value.commute === true) applied.commute = true;
  if (value.trainer === true) applied.trainer = true;
  if (typeof value.sportType === "string") applied.sportType = value.sportType;
  return applied;
}

function parseResults(value: unknown): AutomationActivityResult[] {
  if (!Array.isArray(value)) return [];
  const results: AutomationActivityResult[] = [];
  for (const item of value.slice(0, MAX_STORED_RESULTS)) {
    if (!isRecord(item)) continue;
    const status = item.status;
    if (status !== "updated" && status !== "skipped" && status !== "failed") {
      continue;
    }
    if (typeof item.activityId !== "string" || typeof item.activityName !== "string") {
      continue;
    }
    results.push({
      target: item.target === "intervals" ? "intervals" : "strava",
      activityId: item.activityId.slice(0, 40),
      activityName: item.activityName.slice(0, 160),
      activityDate: typeof item.activityDate === "string" ? item.activityDate : null,
      status,
      ruleNames: stringArray(item.ruleNames, 50).map((name) => name.slice(0, 80)),
      applied: parseApplied(item.applied),
      messages: stringArray(item.messages, 20).map((message) => message.slice(0, 400)),
    });
  }
  return results;
}

function parseRecaps(value: unknown): AutomationRecap[] {
  if (!Array.isArray(value)) return [];
  const recaps: AutomationRecap[] = [];
  for (const item of value.slice(0, MAX_STORED_RECAPS)) {
    if (!isRecord(item)) continue;
    if (
      typeof item.id !== "string" ||
      typeof item.ruleId !== "string" ||
      typeof item.ruleName !== "string" ||
      typeof item.periodStart !== "string" ||
      typeof item.periodEnd !== "string" ||
      typeof item.text !== "string" ||
      typeof item.createdAt !== "string"
    ) {
      continue;
    }
    recaps.push({
      id: item.id.slice(0, 120),
      ruleId: item.ruleId.slice(0, 64),
      ruleName: item.ruleName.slice(0, 80),
      periodStart: item.periodStart.slice(0, 20),
      periodEnd: item.periodEnd.slice(0, 20),
      text: item.text.slice(0, 900),
      createdAt: item.createdAt.slice(0, 40),
    });
  }
  return recaps;
}

function parsePlannedActivities(value: unknown): PlannedActivityRecord[] {
  if (!Array.isArray(value)) return [];
  const records: PlannedActivityRecord[] = [];
  for (const item of value.slice(0, MAX_STORED_PLANNED)) {
    if (!isRecord(item)) continue;
    if (
      typeof item.id !== "string" ||
      typeof item.ruleId !== "string" ||
      typeof item.ruleName !== "string" ||
      typeof item.name !== "string" ||
      typeof item.sport !== "string" ||
      typeof item.day !== "string" ||
      typeof item.startDateLocal !== "string" ||
      typeof item.createdAt !== "string"
    ) {
      continue;
    }
    records.push({
      id: item.id.slice(0, 120),
      ruleId: item.ruleId.slice(0, 64),
      ruleName: item.ruleName.slice(0, 80),
      name: item.name.slice(0, 160),
      sport: item.sport.slice(0, 40),
      day: item.day.slice(0, 10),
      startDateLocal: item.startDateLocal.slice(0, 30),
      createdAt: item.createdAt.slice(0, 40),
      source: item.source === "browser" ? "browser" : "server",
    });
  }
  return records;
}

export function parseAutomationState(value: unknown): AutomationServerState {
  const base = emptyAutomationState();
  if (!isRecord(value)) return base;
  return {
    stravaLastCheckedAt:
      typeof value.stravaLastCheckedAt === "number"
        ? value.stravaLastCheckedAt
        : null,
    stravaProcessedIds: stringArray(value.stravaProcessedIds, MAX_PROCESSED_IDS),
    intervalsLastCheckedAt:
      typeof value.intervalsLastCheckedAt === "number"
        ? value.intervalsLastCheckedAt
        : null,
    intervalsProcessedIds: stringArray(
      value.intervalsProcessedIds,
      MAX_PROCESSED_IDS,
    ),
    ruleActivatedAt: numberRecord(value.ruleActivatedAt),
    recapBaselines: numberRecord(value.recapBaselines),
    plannedBaselines: numberRecord(value.plannedBaselines),
    lastRunAt: typeof value.lastRunAt === "string" ? value.lastRunAt : null,
    lastResults: parseResults(value.lastResults),
    recaps: parseRecaps(value.recaps),
    plannedActivities: parsePlannedActivities(value.plannedActivities),
  };
}

export type StoredAutomationAccount = {
  id: string;
  stravaAthleteId: string | null;
  intervalsAthleteId: string | null;
  sessionToken: string;
  rules: AutomationRule[];
  units: UnitSystem;
  state: AutomationServerState;
  updatedAt: string;
};

type AccountRow = {
  id?: unknown;
  strava_athlete_id?: unknown;
  intervals_athlete_id?: unknown;
  session_token?: unknown;
  rules?: unknown;
  units?: unknown;
  state?: unknown;
  updated_at?: unknown;
};

const COLUMNS =
  "id,strava_athlete_id,intervals_athlete_id,session_token,rules,units,state,updated_at";

function toAccount(row: AccountRow | null | undefined): StoredAutomationAccount | null {
  if (!row || typeof row.id !== "string" || typeof row.session_token !== "string") {
    return null;
  }
  const rules: AutomationRule[] = [];
  if (Array.isArray(row.rules)) {
    for (const item of row.rules.slice(0, 50)) {
      const parsed = automationRuleSchema.safeParse(item);
      if (parsed.success && parsed.data.id) {
        rules.push(parsed.data as AutomationRule);
      }
    }
  }
  return {
    id: row.id,
    stravaAthleteId:
      typeof row.strava_athlete_id === "string" ? row.strava_athlete_id : null,
    intervalsAthleteId:
      typeof row.intervals_athlete_id === "string"
        ? row.intervals_athlete_id
        : null,
    sessionToken: row.session_token,
    rules,
    units: row.units === "imperial" ? "imperial" : "metric",
    state: parseAutomationState(row.state),
    updatedAt: typeof row.updated_at === "string" ? row.updated_at : "",
  };
}

export type AutomationIdentity = {
  stravaAthleteId?: string | null;
  intervalsAthleteId?: string | null;
};

function orFilter(identity: AutomationIdentity): string | null {
  const parts: string[] = [];
  if (identity.stravaAthleteId) {
    parts.push(`strava_athlete_id.eq.${identity.stravaAthleteId}`);
  }
  if (identity.intervalsAthleteId) {
    parts.push(`intervals_athlete_id.eq.${identity.intervalsAthleteId}`);
  }
  return parts.length > 0 ? `(${parts.join(",")})` : null;
}

/** Find the stored automation row for a Strava or intervals.icu athlete. */
export async function findAutomationAccount(
  identity: AutomationIdentity,
): Promise<StoredAutomationAccount | null> {
  const or = orFilter(identity);
  if (!or) return null;
  const rows = await rest<AccountRow[]>("mytempo_automation_accounts", {
    query: { select: COLUMNS, or, limit: "1" },
  });
  const row = Array.isArray(rows) ? rows[0] : null;
  return toAccount(row);
}

/** All stored rows, oldest first. Used by the cron runner. */
export async function listAutomationAccounts(
  limit = 100,
): Promise<StoredAutomationAccount[]> {
  const rows = await rest<AccountRow[]>("mytempo_automation_accounts", {
    query: {
      select: COLUMNS,
      order: "updated_at.asc",
      limit: String(Math.min(Math.max(limit, 1), 200)),
    },
  });
  return (Array.isArray(rows) ? rows : [])
    .map((row) => toAccount(row))
    .filter((account): account is StoredAutomationAccount => account !== null);
}

export type SaveAutomationAccountInput = AutomationIdentity & {
  sessionToken: string;
  rules: AutomationRule[];
  units: UnitSystem;
  state: AutomationServerState;
};

/** Create or update the row that matches the connected athlete IDs. */
export async function saveAutomationAccount(
  input: SaveAutomationAccountInput,
): Promise<StoredAutomationAccount> {
  const existing = await findAutomationAccount(input);
  const now = new Date().toISOString();
  const body = {
    ...(input.stravaAthleteId !== undefined
      ? { strava_athlete_id: input.stravaAthleteId }
      : {}),
    ...(input.intervalsAthleteId !== undefined
      ? { intervals_athlete_id: input.intervalsAthleteId }
      : {}),
    session_token: input.sessionToken,
    rules: input.rules,
    units: input.units,
    state: input.state,
    updated_at: now,
  };

  if (existing) {
    const rows = await rest<AccountRow[]>("mytempo_automation_accounts", {
      method: "PATCH",
      query: { id: `eq.${existing.id}`, select: COLUMNS },
      prefer: "return=representation",
      body,
    });
    const saved = toAccount(Array.isArray(rows) ? rows[0] : null);
    if (!saved) {
      throw new AutomationStoreError(
        502,
        "automation_store_error",
        "Background automation storage did not save the rule settings.",
      );
    }
    return saved;
  }

  const rows = await rest<AccountRow[]>("mytempo_automation_accounts", {
    method: "POST",
    query: { select: COLUMNS },
    prefer: "return=representation",
    body,
  });
  const saved = toAccount(Array.isArray(rows) ? rows[0] : null);
  if (!saved) {
    throw new AutomationStoreError(
      502,
      "automation_store_error",
      "Background automation storage did not save the rule settings.",
    );
  }
  return saved;
}

/** Patch only the fields that changed (state, token, rules). */
export async function updateAutomationAccount(
  id: string,
  patch: Partial<{
    sessionToken: string;
    rules: AutomationRule[];
    units: UnitSystem;
    state: AutomationServerState;
    stravaAthleteId: string | null;
    intervalsAthleteId: string | null;
  }>,
): Promise<StoredAutomationAccount | null> {
  const body: Record<string, unknown> = {
    updated_at: new Date().toISOString(),
  };
  if (patch.sessionToken !== undefined) body.session_token = patch.sessionToken;
  if (patch.rules !== undefined) body.rules = patch.rules;
  if (patch.units !== undefined) body.units = patch.units;
  if (patch.state !== undefined) body.state = patch.state;
  if (patch.stravaAthleteId !== undefined) {
    body.strava_athlete_id = patch.stravaAthleteId;
  }
  if (patch.intervalsAthleteId !== undefined) {
    body.intervals_athlete_id = patch.intervalsAthleteId;
  }
  const rows = await rest<AccountRow[]>("mytempo_automation_accounts", {
    method: "PATCH",
    query: { id: `eq.${id}`, select: COLUMNS },
    prefer: "return=representation",
    body,
  });
  return toAccount(Array.isArray(rows) ? rows[0] : null);
}

/** Remove stored background automation for an athlete. Safe to call often. */
export async function deleteAutomationAccount(
  identity: AutomationIdentity,
): Promise<void> {
  const or = orFilter(identity);
  if (!or) return;
  await rest<null>("mytempo_automation_accounts", {
    method: "DELETE",
    query: { or },
    prefer: "return=minimal",
  });
}
