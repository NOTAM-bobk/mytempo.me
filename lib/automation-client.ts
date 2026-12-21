"use client";

import { z } from "zod";
import { ApiClientError, apiJson } from "@/lib/api-client";
import {
  PLANNED_CATCH_UP_MS,
  buildPlannedEvent,
  isMatchingPlannedEvent,
  isPlannedRule,
  plannedActivityDay,
  type PlannedActivityRecord,
  type PlannedRule,
} from "@/lib/automation-planned";
import type { AutomationRule } from "@/lib/automation";
import type { CalendarEventSummary } from "@/lib/intervals/types";
import { latestRepeatTime } from "@/lib/strava/automation";

/**
 * Browser runner for planned-activity repeat rules. It works when the open
 * page is the only runner (no Supabase or cron). The background engine uses
 * the same helpers, and both sides check the target day for an existing
 * workout with the same name before they add one.
 */

export const PLANNED_AUTOMATION_STORAGE_KEY = "mytempo:planned-automation:v1";
export const PLANNED_AUTOMATION_EVENT = "mytempo:planned-automation-changed";

const AUTO_THROTTLE_MS = 5 * 60_000;
const MAX_STORED_PLANNED = 20;

export type PlannedAutomationState = {
  /** Unix milliseconds of the last planned-activity slot per repeat rule. */
  plannedBaselines: Record<string, number>;
  /** Planned workouts added from this browser, newest first. */
  plannedActivities: PlannedActivityRecord[];
  lastAttemptAt: number;
};

export const EMPTY_PLANNED_AUTOMATION_STATE: PlannedAutomationState = {
  plannedBaselines: {},
  plannedActivities: [],
  lastAttemptAt: 0,
};

const plannedActivitySchema = z
  .object({
    id: z.string().max(120),
    ruleId: z.string().max(64),
    ruleName: z.string().max(80),
    name: z.string().max(160),
    sport: z.string().max(40),
    day: z.string().max(10),
    startDateLocal: z.string().max(30),
    createdAt: z.string().max(40),
    source: z.enum(["server", "browser"]),
  })
  .strict();

const stateSchema = z
  .object({
    v: z.literal(1),
    plannedBaselines: z.record(z.string().max(64), z.number()),
    plannedActivities: z.array(plannedActivitySchema).max(100),
    lastAttemptAt: z.number(),
  })
  .strict();

let cachedRaw: string | null | undefined;
let cachedState: PlannedAutomationState = EMPTY_PLANNED_AUTOMATION_STATE;
let storageUnavailable = false;
const listeners = new Set<() => void>();

function notify(): void {
  for (const listener of [...listeners]) listener();
}

function parseState(raw: string | null): PlannedAutomationState {
  if (!raw) return EMPTY_PLANNED_AUTOMATION_STATE;
  try {
    const parsed = stateSchema.safeParse(JSON.parse(raw) as unknown);
    if (!parsed.success) return EMPTY_PLANNED_AUTOMATION_STATE;
    return {
      plannedBaselines: parsed.data.plannedBaselines,
      plannedActivities: parsed.data.plannedActivities.slice(
        0,
        MAX_STORED_PLANNED,
      ),
      lastAttemptAt: parsed.data.lastAttemptAt,
    };
  } catch {
    return EMPTY_PLANNED_AUTOMATION_STATE;
  }
}

function readState(): PlannedAutomationState {
  if (typeof window === "undefined" || storageUnavailable) return cachedState;
  let raw: string | null;
  try {
    raw = window.localStorage.getItem(PLANNED_AUTOMATION_STORAGE_KEY);
  } catch {
    storageUnavailable = true;
    return cachedState;
  }
  if (raw !== cachedRaw) {
    cachedRaw = raw;
    cachedState = parseState(raw);
  }
  return cachedState;
}

function writeState(next: PlannedAutomationState): void {
  cachedState = next;
  cachedRaw = JSON.stringify({ v: 1, ...next });
  try {
    window.localStorage.setItem(PLANNED_AUTOMATION_STORAGE_KEY, cachedRaw);
    storageUnavailable = false;
  } catch {
    storageUnavailable = true;
  }
  window.dispatchEvent(new Event(PLANNED_AUTOMATION_EVENT));
  notify();
}

function updateState(
  update: (current: PlannedAutomationState) => PlannedAutomationState,
): PlannedAutomationState {
  const next = update(readState());
  writeState(next);
  return next;
}

export function readPlannedAutomationState(): PlannedAutomationState {
  return readState();
}

export function getPlannedAutomationSnapshot(): PlannedAutomationState {
  return readState();
}

export function getPlannedAutomationServerSnapshot(): PlannedAutomationState {
  return EMPTY_PLANNED_AUTOMATION_STATE;
}

export function subscribePlannedAutomation(
  listener: () => void,
): () => void {
  listeners.add(listener);
  const onStorage = (event: StorageEvent) => {
    if (
      event.key !== null &&
      event.key !== PLANNED_AUTOMATION_STORAGE_KEY
    ) {
      return;
    }
    cachedRaw = undefined;
    notify();
  };
  const onLocalChange = () => notify();
  window.addEventListener("storage", onStorage);
  window.addEventListener(PLANNED_AUTOMATION_EVENT, onLocalChange);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
    window.removeEventListener(PLANNED_AUTOMATION_EVENT, onLocalChange);
  };
}

/** Give a freshly saved planned rule a baseline so it waits for its next slot. */
export function ensurePlannedBaselines(
  ruleIds: readonly string[],
  nowMs: number = Date.now(),
): void {
  if (ruleIds.length === 0) return;
  const current = readState();
  const missing = ruleIds.filter(
    (ruleId) => current.plannedBaselines[ruleId] === undefined,
  );
  if (missing.length === 0) return;
  updateState((state) => {
    const plannedBaselines = { ...state.plannedBaselines };
    for (const ruleId of missing) plannedBaselines[ruleId] = nowMs;
    return { ...state, plannedBaselines };
  });
}

export type PlannedRunOutcome = {
  throttled: boolean;
  created: PlannedActivityRecord[];
  errors: string[];
};

let inFlightRun: Promise<PlannedRunOutcome> | null = null;

export type RunPlannedAutomationsInput = {
  rules: readonly AutomationRule[];
  /** Manual runs skip the automatic throttle. */
  manual?: boolean;
};

/** Add planned workouts for due repeat rules. Safe to call often. */
export function runBrowserPlannedAutomations(
  input: RunPlannedAutomationsInput,
): Promise<PlannedRunOutcome> {
  if (inFlightRun) return inFlightRun;
  const promise = executePlannedRun(input).finally(() => {
    if (inFlightRun === promise) inFlightRun = null;
  });
  inFlightRun = promise;
  return promise;
}

function stopForConnectionError(error: unknown): boolean {
  return (
    error instanceof ApiClientError &&
    (error.code === "reauth_required" ||
      error.code === "intervals_not_connected" ||
      error.code === "demo_read_only" ||
      error.status === 401 ||
      error.status === 409)
  );
}

async function executePlannedRun(
  input: RunPlannedAutomationsInput,
): Promise<PlannedRunOutcome> {
  const plannedRules = input.rules.filter(
    (rule): rule is PlannedRule => rule.enabled && isPlannedRule(rule),
  );
  if (plannedRules.length === 0) {
    return { throttled: false, created: [], errors: [] };
  }

  const nowMs = Date.now();
  const state = readState();
  if (
    !input.manual &&
    state.lastAttemptAt > 0 &&
    nowMs - state.lastAttemptAt < AUTO_THROTTLE_MS
  ) {
    return { throttled: true, created: [], errors: [] };
  }

  ensurePlannedBaselines(
    plannedRules.map((rule) => rule.id),
    nowMs,
  );
  updateState((current) => ({ ...current, lastAttemptAt: nowMs }));

  const created: PlannedActivityRecord[] = [];
  const errors: string[] = [];

  for (const rule of plannedRules) {
    const baseline = readState().plannedBaselines[rule.id];
    if (baseline === undefined) continue;
    const dueAt = latestRepeatTime(rule.trigger, nowMs);
    if (dueAt <= baseline) continue;

    if (nowMs - dueAt > PLANNED_CATCH_UP_MS) {
      // Do not backfill a stale slot after a long gap. Wait for the next one.
      updateState((current) => ({
        ...current,
        plannedBaselines: { ...current.plannedBaselines, [rule.id]: nowMs },
      }));
      continue;
    }

    const day = plannedActivityDay(rule, dueAt);
    const built = buildPlannedEvent(rule, day);
    if (!built.ok) {
      errors.push(`${rule.name}: ${built.error}`);
      updateState((current) => ({
        ...current,
        plannedBaselines: { ...current.plannedBaselines, [rule.id]: nowMs },
      }));
      continue;
    }

    try {
      const eventsResponse = await apiJson<{ events: CalendarEventSummary[] }>(
        `/api/intervals/athlete/0/events?oldest=${encodeURIComponent(day)}&newest=${encodeURIComponent(day)}`,
        { headers: { "X-Skip-Cache": "1" } },
      );
      const existing = Array.isArray(eventsResponse.events)
        ? eventsResponse.events
        : [];
      if (existing.some((event) => isMatchingPlannedEvent(event, built.input))) {
        // The workout is already on the calendar. Mark the slot done so it is
        // not added a second time.
        updateState((current) => ({
          ...current,
          plannedBaselines: { ...current.plannedBaselines, [rule.id]: nowMs },
        }));
        continue;
      }

      await apiJson<{ event: CalendarEventSummary }>(
        "/api/intervals/athlete/0/events",
        {
          method: "POST",
          body: JSON.stringify(built.input),
        },
      );

      const record: PlannedActivityRecord = {
        id: `${rule.id}-${dueAt}`,
        ruleId: rule.id,
        ruleName: rule.name,
        name: built.input.name,
        sport: built.input.type ?? rule.actions.planSport,
        day,
        startDateLocal: built.input.startDateLocal,
        createdAt: new Date(nowMs).toISOString(),
        source: "browser",
      };
      created.push(record);
      updateState((current) => ({
        ...current,
        plannedBaselines: { ...current.plannedBaselines, [rule.id]: nowMs },
        plannedActivities: [
          record,
          ...current.plannedActivities.filter((item) => item.id !== record.id),
        ].slice(0, MAX_STORED_PLANNED),
      }));
    } catch (error) {
      errors.push(
        `${rule.name}: ${
          error instanceof ApiClientError
            ? error.message
            : "Could not add the planned activity. It will retry later."
        }`,
      );
      if (stopForConnectionError(error)) break;
      if (
        error instanceof ApiClientError &&
        (error.code === "rate_limited" || error.status === 429)
      ) {
        break;
      }
    }
  }

  return { throttled: false, created, errors };
}
