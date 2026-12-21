"use client";

import { z } from "zod";
import { ApiClientError, apiJson } from "@/lib/api-client";
import type {
  AutomationResult,
  AutomationRule,
} from "@/lib/automation";
import {
  dateKeyFromLocalDate,
  dateKeyFromDateTime,
} from "@/lib/date-keys";
import type { UnitSystem } from "@/lib/units";
import {
  computeStravaSince,
  latestRepeatTime,
  recapPeriodFor,
  ruleHasWritableActions,
  stravaActivityToAutomationActivity,
  STRAVA_PROMPT_ACTIVITY_LIMIT,
  type StravaAutomationActivityResult,
  type StravaAutomationRunResponse,
} from "@/lib/strava/automation";
import type { StravaActivity } from "@/lib/strava/types";

export const STRAVA_AUTOMATION_STORAGE_KEY = "mytempo:strava-automation:v1";
export const STRAVA_AUTOMATION_EVENT = "mytempo:strava-automation-changed";

const AUTO_THROTTLE_MS = 10 * 60_000;
const RECAP_THROTTLE_MS = 5 * 60_000;
const MAX_PROCESSED_IDS = 300;
const MAX_STORED_RESULTS = 30;
const MAX_STORED_RECAPS = 20;
const MAX_RECAP_AGE_MS = 14 * 24 * 60 * 60 * 1_000;

export type StravaRecap = {
  id: string;
  ruleId: string;
  ruleName: string;
  periodStart: string;
  periodEnd: string;
  text: string;
  createdAt: string;
};

export type StravaAutomationState = {
  athleteId: string;
  /** Start of the first activity scan after Strava connected or the first rule saved. */
  activatedAt: number | null;
  /** Unix seconds for the last completed scan. */
  lastCheckedAt: number | null;
  /** Unix seconds when each rule became active, so new rules leave old activities alone. */
  ruleActivatedAt: Record<string, number>;
  /** Activity IDs already checked, so the 24 hour overlap never runs twice. */
  processedIds: string[];
  lastRunAt: string | null;
  lastAttemptAt: number;
  lastResults: StravaAutomationActivityResult[];
  /** Local time after which the next scheduled recap is due, per rule. */
  recapBaselines: Record<string, number>;
  recaps: StravaRecap[];
};

type StravaAutomationStore = {
  v: 1;
  athletes: Record<string, StravaAutomationState>;
};

export const EMPTY_STRAVA_AUTOMATION_STATE: StravaAutomationState = {
  athleteId: "",
  activatedAt: null,
  lastCheckedAt: null,
  ruleActivatedAt: {},
  processedIds: [],
  lastRunAt: null,
  lastAttemptAt: 0,
  lastResults: [],
  recapBaselines: {},
  recaps: [],
};

const appliedSchema = z
  .object({
    name: z.string().optional(),
    description: z.string().optional(),
    gearId: z.string().optional(),
    gearName: z.string().optional(),
    commute: z.boolean().optional(),
    trainer: z.boolean().optional(),
    sportType: z.string().optional(),
  })
  .strict();

const resultSchema = z
  .object({
    activityId: z.string().max(30),
    activityName: z.string().max(160),
    activityDate: z.string().max(20).nullable(),
    status: z.enum(["updated", "skipped", "failed"]),
    ruleNames: z.array(z.string().max(80)).max(50),
    applied: appliedSchema,
    messages: z.array(z.string().max(400)).max(20),
  })
  .strict();

const recapSchema = z
  .object({
    id: z.string().max(120),
    ruleId: z.string().max(64),
    ruleName: z.string().max(80),
    periodStart: z.string().max(20),
    periodEnd: z.string().max(20),
    text: z.string().max(900),
    createdAt: z.string().max(40),
  })
  .strict();

const stateSchema = z
  .object({
    athleteId: z.string().max(30),
    activatedAt: z.number().nullable(),
    lastCheckedAt: z.number().nullable(),
    ruleActivatedAt: z.record(z.string().max(64), z.number()).default({}),
    processedIds: z.array(z.string().max(30)).max(500),
    lastRunAt: z.string().max(40).nullable(),
    lastAttemptAt: z.number(),
    lastResults: z.array(resultSchema).max(100),
    recapBaselines: z.record(z.string().max(64), z.number()),
    recaps: z.array(recapSchema).max(100),
  })
  .strict();

const storeSchema = z
  .object({
    v: z.literal(1),
    athletes: z.record(z.string().max(30), stateSchema),
  })
  .strict();

const EMPTY_STORE: StravaAutomationStore = { v: 1, athletes: {} };

let cachedRaw: string | null | undefined;
let cachedStore: StravaAutomationStore = EMPTY_STORE;
let storageUnavailable = false;
const listeners = new Set<() => void>();

function notify(): void {
  for (const listener of [...listeners]) listener();
}

function parseStore(raw: string | null): StravaAutomationStore {
  if (!raw) return EMPTY_STORE;
  try {
    const parsed = storeSchema.safeParse(JSON.parse(raw) as unknown);
    if (!parsed.success) return EMPTY_STORE;
    const athletes: Record<string, StravaAutomationState> = {};
    for (const [athleteId, state] of Object.entries(parsed.data.athletes)) {
      athletes[athleteId] = {
        ...state,
        athleteId,
        processedIds: state.processedIds.slice(-MAX_PROCESSED_IDS),
        lastResults: state.lastResults.slice(0, MAX_STORED_RESULTS),
        recaps: state.recaps.slice(0, MAX_STORED_RECAPS),
      };
    }
    return { v: 1, athletes };
  } catch {
    return EMPTY_STORE;
  }
}

function readStore(): StravaAutomationStore {
  if (typeof window === "undefined" || storageUnavailable) return cachedStore;
  let raw: string | null;
  try {
    raw = window.localStorage.getItem(STRAVA_AUTOMATION_STORAGE_KEY);
  } catch {
    storageUnavailable = true;
    return cachedStore;
  }
  if (raw !== cachedRaw) {
    cachedRaw = raw;
    cachedStore = parseStore(raw);
  }
  return cachedStore;
}

function writeStore(next: StravaAutomationStore): void {
  cachedStore = next;
  cachedRaw = JSON.stringify(next);
  try {
    window.localStorage.setItem(STRAVA_AUTOMATION_STORAGE_KEY, cachedRaw);
    storageUnavailable = false;
  } catch {
    storageUnavailable = true;
  }
  window.dispatchEvent(new Event(STRAVA_AUTOMATION_EVENT));
  notify();
}

function updateAthleteState(
  athleteId: string,
  update: (current: StravaAutomationState) => StravaAutomationState,
): StravaAutomationState {
  const store = readStore();
  const current = store.athletes[athleteId] ?? {
    ...EMPTY_STRAVA_AUTOMATION_STATE,
    athleteId,
  };
  const next = update(current);
  writeStore({
    v: 1,
    athletes: { ...store.athletes, [athleteId]: next },
  });
  return next;
}

export function readStravaAutomationState(
  athleteId: string,
): StravaAutomationState {
  const state = readStore().athletes[athleteId];
  return state ?? { ...EMPTY_STRAVA_AUTOMATION_STATE, athleteId };
}

/** Snapshot for useSyncExternalStore. Returns null before hydration. */
export function getStravaAutomationStoreSnapshot(): StravaAutomationStore {
  return readStore();
}

export function getStravaAutomationServerSnapshot(): null {
  return null;
}

export function subscribeStravaAutomation(listener: () => void): () => void {
  listeners.add(listener);
  const onStorage = (event: StorageEvent) => {
    if (
      event.key !== null &&
      event.key !== STRAVA_AUTOMATION_STORAGE_KEY
    ) {
      return;
    }
    cachedRaw = undefined;
    notify();
  };
  const onLocalChange = () => notify();
  window.addEventListener("storage", onStorage);
  window.addEventListener(STRAVA_AUTOMATION_EVENT, onLocalChange);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
    window.removeEventListener(STRAVA_AUTOMATION_EVENT, onLocalChange);
  };
}

/**
 * Set the scan baseline the first time Strava has rules to run. Activities
 * that started before this time are never changed.
 */
export function ensureStravaCheckBaseline(
  athleteId: string,
  connectedAt: number | null = null,
  nowSeconds: number = Math.floor(Date.now() / 1_000),
): void {
  const current = readStravaAutomationState(athleteId);
  if (current.activatedAt !== null && current.lastCheckedAt !== null) return;
  const baseline = Math.max(nowSeconds, connectedAt ?? 0);
  updateAthleteState(athleteId, (state) => ({
    ...state,
    activatedAt: state.activatedAt ?? baseline,
    lastCheckedAt: state.lastCheckedAt ?? baseline,
  }));
}

/**
 * Record when each activity rule became active. A rule never changes an
 * activity that started before its activation time.
 */
export function ensureStravaRuleActivations(
  athleteId: string,
  ruleIds: readonly string[],
  nowSeconds: number = Math.floor(Date.now() / 1_000),
): void {
  if (ruleIds.length === 0) return;
  const current = readStravaAutomationState(athleteId);
  const missing = ruleIds.filter(
    (ruleId) => current.ruleActivatedAt[ruleId] === undefined,
  );
  if (missing.length === 0) return;
  updateAthleteState(athleteId, (state) => {
    const ruleActivatedAt = { ...state.ruleActivatedAt };
    for (const ruleId of missing) ruleActivatedAt[ruleId] = nowSeconds;
    return { ...state, ruleActivatedAt };
  });
}

/** Give a freshly saved repeat rule a baseline so it waits for its next slot. */
export function ensureRecapBaselines(
  athleteId: string,
  ruleIds: readonly string[],
  nowMs: number = Date.now(),
): void {
  if (ruleIds.length === 0) return;
  const current = readStravaAutomationState(athleteId);
  const missing = ruleIds.filter(
    (ruleId) => current.recapBaselines[ruleId] === undefined,
  );
  if (missing.length === 0) return;
  updateAthleteState(athleteId, (state) => {
    const recapBaselines = { ...state.recapBaselines };
    for (const ruleId of missing) recapBaselines[ruleId] = nowMs;
    return { ...state, recapBaselines };
  });
}

/* -------------------------------------------------------------------------- */
/* Activity rule runner                                                       */
/* -------------------------------------------------------------------------- */

export type StravaRunOutcome =
  | {
      ok: true;
      throttled: boolean;
      results: StravaAutomationActivityResult[];
      updatedCount: number;
      /** True when more matching activities wait for the next check. */
      hasMore: boolean;
    }
  | {
      ok: false;
      error: string;
      /** True when the stored Strava connection was removed or rejected. */
      reauthRequired: boolean;
    };

const inFlightRuns = new Map<string, Promise<StravaRunOutcome>>();

export type RunStravaAutomationsInput = {
  athleteId: string;
  connectedAt: number | null;
  rules: readonly AutomationRule[];
  units: UnitSystem;
  /** Manual checks skip the automatic throttle. */
  manual?: boolean;
};

/** Scan Strava for new activities and apply enabled rules. Safe to call often. */
export function runStravaAutomations(
  input: RunStravaAutomationsInput,
): Promise<StravaRunOutcome> {
  const existing = inFlightRuns.get(input.athleteId);
  if (existing) return existing;
  const promise: Promise<StravaRunOutcome> = executeStravaRun(input).finally(
    () => {
      if (inFlightRuns.get(input.athleteId) === promise) {
        inFlightRuns.delete(input.athleteId);
      }
    },
  );
  inFlightRuns.set(input.athleteId, promise);
  return promise;
}

async function executeStravaRun(
  input: RunStravaAutomationsInput,
): Promise<StravaRunOutcome> {
  const { athleteId, connectedAt, rules, units, manual = false } = input;
  const activeRules = rules.filter(
    (rule) =>
      rule.enabled &&
      rule.trigger.type === "activity" &&
      ruleHasWritableActions(rule.actions),
  );
  const nowMs = Date.now();
  const nowSeconds = Math.floor(nowMs / 1_000);
  let state = readStravaAutomationState(athleteId);

  if (!manual) {
    if (
      state.lastAttemptAt > 0 &&
      nowMs - state.lastAttemptAt < AUTO_THROTTLE_MS
    ) {
      return {
        ok: true,
        throttled: true,
        results: state.lastResults,
        updatedCount: 0,
        hasMore: false,
      };
    }
  }
  if (activeRules.length === 0) {
    return {
      ok: true,
      throttled: false,
      results: state.lastResults,
      updatedCount: 0,
      hasMore: false,
    };
  }

  ensureStravaCheckBaseline(athleteId, connectedAt, nowSeconds);
  state = readStravaAutomationState(athleteId);
  const since = computeStravaSince({
    lastCheckedAt: state.lastCheckedAt,
    activatedAt: state.activatedAt,
    connectedAt,
    nowSeconds,
  });

  const ruleSince: Record<string, number> = {};
  for (const rule of activeRules) {
    const activated = state.ruleActivatedAt[rule.id];
    if (activated !== undefined) ruleSince[rule.id] = activated;
  }
  const hasRuleSince = Object.keys(ruleSince).length > 0;

  state = updateAthleteState(athleteId, (current) => ({
    ...current,
    lastAttemptAt: nowMs,
  }));

  try {
    const data = await apiJson<StravaAutomationRunResponse>(
      "/api/strava/automations/run",
      {
        method: "POST",
        body: JSON.stringify({
          rules: activeRules,
          since,
          skipActivityIds: state.processedIds.slice(-MAX_PROCESSED_IDS),
          ...(hasRuleSince ? { ruleSince } : {}),
          units,
        }),
      },
    );
    const results = Array.isArray(data.results) ? data.results : [];
    const hasMore = data.hasMore === true;
    // Failed activities stay out of processedIds so the 24 hour overlap
    // retries them on the next check. Finished ones are never checked twice.
    const processed = new Set(state.processedIds);
    for (const result of results) {
      if (result.status !== "failed") processed.add(result.activityId);
    }
    const processedIds = [...processed].slice(-MAX_PROCESSED_IDS);
    const checkedAt =
      typeof data.checkedAt === "number" ? data.checkedAt : nowSeconds;
    const next = updateAthleteState(athleteId, (current) => ({
      ...current,
      processedIds,
      lastCheckedAt: hasMore ? current.lastCheckedAt : checkedAt,
      lastRunAt: new Date().toISOString(),
      lastResults: results.slice(0, MAX_STORED_RESULTS),
    }));
    return {
      ok: true,
      throttled: false,
      results: next.lastResults,
      updatedCount: results.filter((result) => result.status === "updated")
        .length,
      hasMore,
    };
  } catch (error) {
    const reauthRequired =
      error instanceof ApiClientError &&
      (error.code === "strava_reauth_required" ||
        error.code === "strava_not_connected");
    return {
      ok: false,
      error:
        error instanceof ApiClientError
          ? error.message
          : "Could not run Strava automations. Try again.",
      reauthRequired,
    };
  }
}

/* -------------------------------------------------------------------------- */
/* Repeat recap runner                                                        */
/* -------------------------------------------------------------------------- */

const recapAttempts = new Map<string, number>();

export type RunDueRecapsInput = {
  athleteId: string;
  rules: readonly AutomationRule[];
  activities: readonly StravaActivity[];
  units: UnitSystem;
};

/**
 * Generate recaps for repeat rules whose scheduled time has passed since the
 * last recap. Recaps are saved in this browser; nothing is posted to Strava.
 */
export async function runDueStravaRecaps(
  input: RunDueRecapsInput,
): Promise<{ generated: number; errors: string[] }> {
  const { athleteId, rules, activities, units } = input;
  const repeatRules = rules.filter(
    (rule) =>
      rule.enabled && rule.trigger.type === "repeat" && rule.actions.recap,
  );
  if (repeatRules.length === 0) return { generated: 0, errors: [] };

  const nowMs = Date.now();
  const lastAttempt = recapAttempts.get(athleteId) ?? 0;
  if (nowMs - lastAttempt < RECAP_THROTTLE_MS) {
    return { generated: 0, errors: [] };
  }
  recapAttempts.set(athleteId, nowMs);

  ensureRecapBaselines(
    athleteId,
    repeatRules.map((rule) => rule.id),
    nowMs,
  );

  let generated = 0;
  const errors: string[] = [];

  for (const rule of repeatRules) {
    if (rule.trigger.type !== "repeat") continue;
    const state = readStravaAutomationState(athleteId);
    const baseline = state.recapBaselines[rule.id];
    if (baseline === undefined) continue;
    const dueAt = latestRepeatTime(rule.trigger, nowMs);
    if (dueAt <= baseline) continue;

    if (nowMs - dueAt > MAX_RECAP_AGE_MS) {
      updateAthleteState(athleteId, (current) => ({
        ...current,
        recapBaselines: { ...current.recapBaselines, [rule.id]: nowMs },
      }));
      continue;
    }

    const period = recapPeriodFor(rule.trigger, dueAt);
    const periodActivities = activities
      .filter(
        (activity) =>
          activity.startEpoch !== null &&
          activity.startEpoch * 1_000 >= period.startMs &&
          activity.startEpoch * 1_000 < period.endMs,
      )
      .sort((a, b) => (b.startEpoch ?? 0) - (a.startEpoch ?? 0))
      .slice(0, STRAVA_PROMPT_ACTIVITY_LIMIT)
      .map(stravaActivityToAutomationActivity);

    if (periodActivities.length === 0) {
      updateAthleteState(athleteId, (current) => ({
        ...current,
        recapBaselines: { ...current.recapBaselines, [rule.id]: nowMs },
      }));
      continue;
    }

    const periodStart = dateKeyFromLocalDate(new Date(period.startMs));
    const periodEnd = dateKeyFromLocalDate(new Date(period.endMs - 1));

    try {
      const data = await apiJson<{ result: AutomationResult }>(
        "/api/ai/automation",
        {
          method: "POST",
          body: JSON.stringify({
            rule,
            activities: periodActivities,
            periodStart,
            periodEnd,
            units,
          }),
        },
      );
      const text = data.result.recap?.trim();
      if (!text) {
        errors.push(`No recap was written for “${rule.name}”.`);
        continue;
      }
      const recap: StravaRecap = {
        id: `${rule.id}-${dueAt}`,
        ruleId: rule.id,
        ruleName: rule.name,
        periodStart,
        periodEnd,
        text: text.slice(0, 900),
        createdAt: new Date(nowMs).toISOString(),
      };
      updateAthleteState(athleteId, (current) => ({
        ...current,
        recaps: [
          recap,
          ...current.recaps.filter((item) => item.id !== recap.id),
        ].slice(0, MAX_STORED_RECAPS),
        recapBaselines: { ...current.recapBaselines, [rule.id]: nowMs },
      }));
      generated += 1;
    } catch (error) {
      errors.push(
        error instanceof ApiClientError
          ? error.message
          : `The recap for “${rule.name}” failed.`,
      );
    }
  }

  return { generated, errors };
}

/* -------------------------------------------------------------------------- */
/* Client-side view helpers                                                   */
/* -------------------------------------------------------------------------- */

export function stravaActivityLocalDate(
  activity: StravaActivity,
): string | null {
  return (
    dateKeyFromDateTime(activity.startDateLocal) ??
    dateKeyFromDateTime(activity.startDate)
  );
}
