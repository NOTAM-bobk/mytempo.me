import { saveAccountEvent } from "@/lib/account/supabase";
import { runAiAutomation } from "@/lib/ai/automation";
import { resolveAiConfig, type AiConfig } from "@/lib/ai/config";
import { aiChatFailure } from "@/lib/ai/errors";
import {
  hasAiActions,
  type AutomationActivity,
  type AutomationRule,
} from "@/lib/automation";
import {
  PLANNED_CATCH_UP_MS,
  buildPlannedEvent,
  isMatchingPlannedEvent,
  isPlannedRule,
  plannedActivityDay,
  type PlannedActivityRecord,
  type PlannedRule,
} from "@/lib/automation-planned";
import {
  dateKeyFromLocalDate,
  dateKeyFromDateTime,
  type DateKey,
} from "@/lib/date-keys";
import {
  IntervalsRequestError,
  intervalsGet,
  intervalsWrite,
} from "@/lib/intervals/server";
import { toPublicEvent, toPublicEvents } from "@/lib/intervals/sanitize";
import type { SessionPayload } from "@/lib/session";
import { toUpstreamEventPayload } from "@/lib/planning";
import { getSportGroup } from "@/lib/sports";
import {
  appendHashtags,
  composeStravaUpdate,
  computeStravaSince,
  latestRepeatTime,
  mergeActivityRuleOutputs,
  recapPeriodFor,
  ruleHasIntervalsActions,
  ruleHasWritableActions,
  ruleMatchesStravaActivity,
  stravaActivityDate,
  stravaActivityToAutomationActivity,
  STRAVA_MAX_AI_CALLS_PER_RUN,
  STRAVA_MAX_ACTIVITIES_PER_RUN,
  STRAVA_MAX_LOOKBACK_SECONDS,
  type RepeatTrigger,
  type StravaAutomationApplied,
  type StravaRuleOutput,
} from "@/lib/strava/automation";
import { stravaFailure } from "@/lib/strava/errors";
import {
  fetchStravaActivities,
  fetchStravaActivity,
  StravaRequestError,
  updateStravaActivity,
} from "@/lib/strava/server";
import {
  ensureStravaAccessToken,
  hasStravaAccount,
} from "@/lib/strava/session";
import type { StravaActivity } from "@/lib/strava/types";
import type { UnitSystem } from "@/lib/units";
import type {
  AutomationActivityResult,
  AutomationRecap,
  AutomationServerState,
} from "@/lib/automation-store";

/**
 * Background automation engine. Shared by the Strava webhook, the Vercel
 * cron job, and the inline run after an activity upload.
 *
 * Rules come from the browser (or the server copy), the session holds the
 * provider keys, and processed activity IDs stop the same activity from being
 * touched twice. All AI prompts and Strava calls use the same helpers as the
 * on-page runner, so results are the same with or without the page open.
 */

const MAX_PROCESSED_IDS = 300;
const MAX_STORED_RESULTS = 30;
const MAX_STORED_RECAPS = 20;
const MAX_STORED_PLANNED = 20;
const MAX_RECAP_ACTIVITIES = 25;
const RECAP_CATCH_UP_MS = 14 * 86_400_000;
const INTERVALS_ACTIVITY_ID_PATTERN = /^[A-Za-z0-9_-]{1,64}$/;

export function hasIntervalsAccount(
  session: SessionPayload | null | undefined,
): session is SessionPayload & { apiKey: string; athleteId: string } {
  return Boolean(session && !session.demo && session.apiKey && session.athleteId);
}

function todayKey(nowMs: number): DateKey {
  return new Date(nowMs).toISOString().slice(0, 10);
}

function aiConfigFor(session: SessionPayload): AiConfig | null {
  try {
    return resolveAiConfig(session);
  } catch {
    return null;
  }
}

type EnsuredStrava =
  | { ok: true; session: SessionPayload; accessToken: string }
  | { ok: false; session: SessionPayload };

async function ensureStravaSession(
  session: SessionPayload,
): Promise<EnsuredStrava> {
  if (!hasStravaAccount(session)) return { ok: false, session };
  const { accessToken, refreshed } = await ensureStravaAccessToken(session);
  if (!refreshed) return { ok: true, session, accessToken };
  return {
    ok: true,
    accessToken: refreshed.accessToken,
    session: {
      ...session,
      stravaAccessToken: refreshed.accessToken,
      stravaRefreshToken: refreshed.refreshToken,
      stravaExpiresAt: refreshed.expiresAt,
    },
  };
}

/* -------------------------------------------------------------------------- */
/* Strava activity rules                                                      */
/* -------------------------------------------------------------------------- */

export type ProcessStravaInput = {
  session: SessionPayload;
  rules: AutomationRule[];
  units: UnitSystem;
  state: AutomationServerState;
  activities: StravaActivity[];
  /** True for an activity that was just uploaded (skip activation check). */
  force?: boolean;
  nowMs?: number;
  signal?: AbortSignal;
};

export type ProcessAutomationResult = {
  results: AutomationActivityResult[];
  state: AutomationServerState;
  session: SessionPayload;
};

function stravaActiveRules(rules: AutomationRule[]): AutomationRule[] {
  return rules.filter(
    (rule) =>
      rule.enabled &&
      rule.trigger.type === "activity" &&
      ruleHasWritableActions(rule.actions),
  );
}

/**
 * Run all matching Strava rules on the given activities. Activities that fail
 * only because of AI (with no non-AI action) stay unprocessed so a later run
 * can retry them. A rejected token throws `unauthorized`; the caller then
 * removes the stored connection.
 */
export async function processStravaActivities(
  input: ProcessStravaInput,
): Promise<ProcessAutomationResult> {
  const nowMs = input.nowMs ?? Date.now();
  const today = todayKey(nowMs);
  const rules = stravaActiveRules(input.rules);
  let state = input.state;
  let session = input.session;
  if (rules.length === 0 || input.activities.length === 0) {
    return { results: [], state, session };
  }

  const ensured = await ensureStravaSession(session);
  if (!ensured.ok) return { results: [], state, session };
  session = ensured.session;
  const accessToken = ensured.accessToken;
  const aiConfig = aiConfigFor(session);

  const processed = new Set<string>(state.stravaProcessedIds);
  const results: AutomationActivityResult[] = [];
  let aiCalls = 0;

  const relevant = input.activities
    .filter((activity) => activity.startEpoch !== null)
    .filter((activity) =>
      rules.some((rule) => ruleMatchesStravaActivity(rule, activity)),
    )
    .sort((a, b) => (a.startEpoch ?? 0) - (b.startEpoch ?? 0));

  for (const activity of relevant.slice(0, STRAVA_MAX_ACTIVITIES_PER_RUN)) {
    if (processed.has(activity.id)) continue;
    const startEpoch = activity.startEpoch ?? 0;

    const matching = rules.filter((rule) => {
      if (!ruleMatchesStravaActivity(rule, activity)) return false;
      if (input.force) return true;
      const activated = state.ruleActivatedAt[rule.id];
      return activated === undefined || startEpoch >= activated;
    });
    if (matching.length === 0) {
      processed.add(activity.id);
      continue;
    }

    const outputs: StravaRuleOutput[] = [];
    for (const rule of matching) {
      if (!hasAiActions(rule.actions)) {
        outputs.push({ rule, result: null });
        continue;
      }
      if (!aiConfig) {
        outputs.push({
          rule,
          result: null,
          error: "Add an AI key in Settings to use AI actions.",
        });
        continue;
      }
      if (aiCalls >= STRAVA_MAX_AI_CALLS_PER_RUN) {
        outputs.push({
          rule,
          result: null,
          error:
            "AI call limit reached for this check. This activity will retry on the next check.",
        });
        continue;
      }
      aiCalls += 1;
      try {
        const result = await runAiAutomation({
          rule,
          activity: stravaActivityToAutomationActivity(activity),
          units: input.units,
          today,
          session,
          signal: input.signal,
        });
        outputs.push({ rule, result });
      } catch (error) {
        outputs.push({
          rule,
          result: null,
          error: aiChatFailure(error).message,
        });
      }
    }

    const merged = mergeActivityRuleOutputs(outputs);
    const base = {
      target: "strava" as const,
      activityId: activity.id,
      activityName: activity.name,
      activityDate: stravaActivityDate(activity),
      ruleNames: merged.ruleNames,
    };
    const hasNonAi = Boolean(
      merged.patch.gearId ||
        merged.patch.commute ||
        merged.patch.trainer ||
        merged.patch.sportType,
    );
    const allRulesFailed = outputs.every((output) => output.error);
    if (allRulesFailed && !hasNonAi) {
      // Leave the activity unprocessed so the next run can retry.
      results.push({
        ...base,
        status: "failed",
        applied: {},
        messages: merged.messages,
      });
      continue;
    }

    try {
      let existingDescription: string | undefined;
      if (merged.patch.description === undefined) {
        // Keep the current description and add the zone2.fyi credit line.
        const detail = await fetchStravaActivity(accessToken, activity.id, {
          signal: input.signal,
        });
        existingDescription = detail.description ?? "";
      }
      const update = composeStravaUpdate({
        name: merged.patch.name,
        description: merged.patch.description,
        tags: merged.patch.tags,
        gearId: merged.patch.gearId,
        existingDescription,
        commute: merged.patch.commute,
        trainer: merged.patch.trainer,
        sportType: merged.patch.sportType,
      });
      const hasChange = Object.keys(update).length > 0;
      if (!hasChange) {
        processed.add(activity.id);
        results.push({
          ...base,
          status: outputs.some((output) => output.error)
            ? "failed"
            : "skipped",
          applied: {},
          messages:
            merged.messages.length > 0
              ? merged.messages
              : ["No changes needed."],
        });
        continue;
      }

      await updateStravaActivity(accessToken, activity.id, update, {
        signal: input.signal,
      });
      processed.add(activity.id);
      const applied: StravaAutomationApplied = {
        ...(update.name ? { name: update.name } : {}),
        ...(update.description !== undefined
          ? { description: update.description }
          : {}),
        ...(update.gearId
          ? {
              gearId: update.gearId,
              ...(merged.patch.gearName
                ? { gearName: merged.patch.gearName }
                : {}),
            }
          : {}),
        ...(update.commute ? { commute: true } : {}),
        ...(update.trainer ? { trainer: true } : {}),
        ...(update.sportType ? { sportType: update.sportType } : {}),
      };
      results.push({
        ...base,
        status: "updated",
        applied,
        messages: merged.messages,
      });
    } catch (error) {
      if (error instanceof StravaRequestError && error.kind === "unauthorized") {
        throw error;
      }
      results.push({
        ...base,
        status: "failed",
        applied: {},
        messages: [...merged.messages, stravaFailure(error).message],
      });
    }
  }

  if (results.length > 0) {
    state = {
      ...state,
      stravaProcessedIds: [...processed].slice(-MAX_PROCESSED_IDS),
      lastRunAt: new Date(nowMs).toISOString(),
      lastResults: [...results, ...state.lastResults].slice(
        0,
        MAX_STORED_RESULTS,
      ),
    };
  }
  return { results, state, session };
}

/**
 * Scheduled Strava scan for one stored account. Looks back to the last check
 * (with a 24 hour overlap) and never further than 14 days.
 */
export async function runStravaCatchUp(input: {
  session: SessionPayload;
  rules: AutomationRule[];
  units: UnitSystem;
  state: AutomationServerState;
  nowMs?: number;
  signal?: AbortSignal;
}): Promise<ProcessAutomationResult> {
  const nowMs = input.nowMs ?? Date.now();
  const nowSeconds = Math.floor(nowMs / 1_000);
  const rules = stravaActiveRules(input.rules);
  if (rules.length === 0 || !hasStravaAccount(input.session)) {
    return { results: [], state: input.state, session: input.session };
  }
  const ensured = await ensureStravaSession(input.session);
  if (!ensured.ok) {
    return { results: [], state: input.state, session: input.session };
  }
  const since = computeStravaSince({
    lastCheckedAt: input.state.stravaLastCheckedAt,
    activatedAt: null,
    connectedAt: ensured.session.stravaConnectedAt ?? null,
    nowSeconds,
  });
  const activities = await fetchStravaActivities(
    ensured.accessToken,
    { after: since, perPage: 60, page: 1 },
    { signal: input.signal },
  );
  const outcome = await processStravaActivities({
    session: ensured.session,
    rules: input.rules,
    units: input.units,
    state: input.state,
    activities,
    nowMs,
    signal: input.signal,
  });
  return {
    ...outcome,
    state: { ...outcome.state, stravaLastCheckedAt: nowSeconds },
  };
}

/* -------------------------------------------------------------------------- */
/* intervals.icu activity rules                                               */
/* -------------------------------------------------------------------------- */

export type IntervalsAutomationActivity = {
  id: string;
  name: string;
  type: string | null;
  date: string | null;
  startEpoch: number | null;
  description: string;
  source: string | null;
  commute: boolean;
  trainer: boolean;
  distanceMeters: number | null;
  movingTimeSeconds: number | null;
  averageSpeedMps: number | null;
  averageHeartRate: number | null;
  trainingLoad: number | null;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function finiteNumber(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

/** Parse one raw intervals.icu activity. Works for list rows and details. */
export function toIntervalsAutomationActivity(
  raw: unknown,
): IntervalsAutomationActivity | null {
  if (!isRecord(raw)) return null;
  const rawId = raw.id;
  const id =
    typeof rawId === "string"
      ? rawId.trim()
      : typeof rawId === "number" && Number.isFinite(rawId)
        ? String(rawId)
        : "";
  if (!INTERVALS_ACTIVITY_ID_PATTERN.test(id)) return null;
  const startLocal =
    typeof raw.start_date_local === "string" ? raw.start_date_local : null;
  const startUtc = typeof raw.start_date === "string" ? raw.start_date : null;
  const date =
    dateKeyFromDateTime(startLocal) ?? dateKeyFromDateTime(startUtc);
  let startEpoch: number | null = null;
  if (startUtc) {
    const parsed = Date.parse(startUtc);
    if (Number.isFinite(parsed)) startEpoch = Math.floor(parsed / 1_000);
  }
  if (startEpoch === null && startLocal) {
    const parsed = Date.parse(`${startLocal}Z`);
    if (Number.isFinite(parsed)) startEpoch = Math.floor(parsed / 1_000);
  }
  return {
    id,
    name: typeof raw.name === "string" ? raw.name : "Activity",
    type: typeof raw.type === "string" ? raw.type : null,
    date,
    startEpoch,
    description: typeof raw.description === "string" ? raw.description : "",
    source: typeof raw.source === "string" ? raw.source : null,
    commute: raw.commute === true,
    trainer: raw.trainer === true,
    distanceMeters: finiteNumber(raw.distance),
    movingTimeSeconds: finiteNumber(raw.moving_time),
    averageSpeedMps: finiteNumber(raw.average_speed),
    averageHeartRate: finiteNumber(raw.average_heartrate),
    trainingLoad: finiteNumber(raw.icu_training_load),
  };
}

function intervalsActivityToAutomationActivity(
  activity: IntervalsAutomationActivity,
): AutomationActivity {
  return {
    id: activity.id,
    name: activity.name,
    type: activity.type,
    date: activity.date ?? "",
    startedAt: activity.date,
    distanceMeters: activity.distanceMeters,
    movingTimeSeconds: activity.movingTimeSeconds,
    averageSpeedMps: activity.averageSpeedMps,
    averageHeartRate: activity.averageHeartRate,
    trainingLoad: activity.trainingLoad,
  };
}

function intervalsFailureMessage(error: unknown): string {
  if (error instanceof IntervalsRequestError) {
    switch (error.kind) {
      case "unauthorized":
      case "forbidden":
        return "intervals.icu did not accept this API key. Connect intervals.icu again.";
      case "not_found":
        return "That activity was not found in intervals.icu.";
      case "rate_limited":
        return "intervals.icu is getting too many requests. It will retry later.";
      case "network":
        return "Could not reach intervals.icu. It will retry later.";
      default:
        return "intervals.icu returned an error. It will retry later.";
    }
  }
  return "Could not update this activity in intervals.icu.";
}

function ruleMatchesIntervalsActivity(
  rule: AutomationRule,
  activity: IntervalsAutomationActivity,
): boolean {
  if (!rule.enabled || rule.trigger.type !== "activity") return false;
  if (!ruleHasIntervalsActions(rule.actions)) return false;
  if (rule.sports.length === 0) return true;
  return (rule.sports as readonly string[]).includes(
    getSportGroup(activity.type),
  );
}

/** Fetch intervals.icu activities between two date keys (inclusive). */
export async function fetchIntervalsActivitiesForAutomation(
  session: SessionPayload,
  oldest: DateKey,
  newest: DateKey,
  options: { signal?: AbortSignal } = {},
): Promise<IntervalsAutomationActivity[]> {
  if (!hasIntervalsAccount(session)) return [];
  const raw = await intervalsGet(
    `/athlete/${encodeURIComponent(session.athleteId)}/activities`,
    session.apiKey,
    { query: { oldest, newest }, signal: options.signal },
  );
  if (!Array.isArray(raw)) return [];
  return raw
    .map((item) => toIntervalsAutomationActivity(item))
    .filter((item): item is IntervalsAutomationActivity => item !== null);
}

export type ProcessIntervalsInput = {
  session: SessionPayload;
  rules: AutomationRule[];
  units: UnitSystem;
  state: AutomationServerState;
  activities: IntervalsAutomationActivity[];
  /** True for an activity that was just uploaded (skip activation check). */
  force?: boolean;
  nowMs?: number;
  signal?: AbortSignal;
};

/**
 * Run all matching intervals.icu rules on the given activities. Activities
 * that came from Strava cannot be edited through the intervals.icu API, so
 * they are skipped with a clear message.
 */
export async function processIntervalsActivities(
  input: ProcessIntervalsInput,
): Promise<ProcessAutomationResult> {
  const nowMs = input.nowMs ?? Date.now();
  const today = todayKey(nowMs);
  const rules = input.rules.filter(
    (rule) =>
      rule.enabled &&
      rule.trigger.type === "activity" &&
      ruleHasIntervalsActions(rule.actions),
  );
  let state = input.state;
  const session = input.session;
  if (rules.length === 0 || input.activities.length === 0) {
    return { results: [], state, session };
  }
  if (!hasIntervalsAccount(session)) {
    return { results: [], state, session };
  }
  const aiConfig = aiConfigFor(session);
  const processed = new Set<string>(state.intervalsProcessedIds);
  const results: AutomationActivityResult[] = [];
  let aiCalls = 0;

  const relevant = input.activities
    .filter((activity) =>
      rules.some((rule) => ruleMatchesIntervalsActivity(rule, activity)),
    )
    .sort((a, b) => (a.startEpoch ?? 0) - (b.startEpoch ?? 0));

  for (const activity of relevant.slice(0, STRAVA_MAX_ACTIVITIES_PER_RUN)) {
    if (processed.has(activity.id)) continue;
    const startEpoch = activity.startEpoch ?? 0;
    const matching = rules.filter((rule) => {
      if (!ruleMatchesIntervalsActivity(rule, activity)) return false;
      if (input.force) return true;
      const activated = state.ruleActivatedAt[rule.id];
      return activated === undefined || startEpoch >= activated;
    });
    if (matching.length === 0) {
      processed.add(activity.id);
      continue;
    }

    const base = {
      target: "intervals" as const,
      activityId: activity.id,
      activityName: activity.name,
      activityDate: activity.date,
      ruleNames: matching.map((rule) => rule.name),
    };
    if ((activity.source ?? "").toUpperCase() === "STRAVA") {
      processed.add(activity.id);
      results.push({
        ...base,
        status: "skipped",
        applied: {},
        messages: [
          "intervals.icu cannot change activities that come from Strava. Edit this activity in Strava instead.",
        ],
      });
      continue;
    }

    let detail: IntervalsAutomationActivity | null = null;
    try {
      const rawDetail = await intervalsGet(
        `/activity/${encodeURIComponent(activity.id)}`,
        session.apiKey,
        { signal: input.signal },
      );
      detail = toIntervalsAutomationActivity(rawDetail);
    } catch (error) {
      if (
        error instanceof IntervalsRequestError &&
        (error.kind === "unauthorized" || error.kind === "forbidden")
      ) {
        throw error;
      }
      results.push({
        ...base,
        status: "failed",
        applied: {},
        messages: [intervalsFailureMessage(error)],
      });
      continue;
    }
    if (!detail) {
      results.push({
        ...base,
        status: "failed",
        applied: {},
        messages: ["intervals.icu returned an unreadable activity. It will retry later."],
      });
      continue;
    }
    if ((detail.source ?? "").toUpperCase() === "STRAVA") {
      processed.add(activity.id);
      results.push({
        ...base,
        status: "skipped",
        applied: {},
        messages: [
          "intervals.icu cannot change activities that come from Strava. Edit this activity in Strava instead.",
        ],
      });
      continue;
    }

    const outputs: StravaRuleOutput[] = [];
    for (const rule of matching) {
      if (!hasAiActions(rule.actions)) {
        outputs.push({ rule, result: null });
        continue;
      }
      if (!aiConfig) {
        outputs.push({
          rule,
          result: null,
          error: "Add an AI key in Settings to use AI actions.",
        });
        continue;
      }
      if (aiCalls >= STRAVA_MAX_AI_CALLS_PER_RUN) {
        outputs.push({
          rule,
          result: null,
          error:
            "AI call limit reached for this check. This activity will retry on the next check.",
        });
        continue;
      }
      aiCalls += 1;
      try {
        const result = await runAiAutomation({
          rule,
          activity: intervalsActivityToAutomationActivity(detail),
          units: input.units,
          today,
          session,
          signal: input.signal,
        });
        outputs.push({ rule, result });
      } catch (error) {
        outputs.push({
          rule,
          result: null,
          error: aiChatFailure(error).message,
        });
      }
    }

    const merged = mergeActivityRuleOutputs(outputs);
    const allRulesFailed = outputs.every((output) => output.error);
    const hasNonAi = Boolean(
      merged.patch.commute || merged.patch.trainer || merged.patch.sportType,
    );
    if (allRulesFailed && !hasNonAi) {
      results.push({
        ...base,
        status: "failed",
        applied: {},
        messages: merged.messages,
      });
      continue;
    }

    try {
      const update: {
        name?: string;
        description?: string;
        type?: string;
        commute?: boolean;
        trainer?: boolean;
      } = {};
      const nextName = merged.patch.name?.trim().slice(0, 120);
      if (nextName && nextName !== detail.name) update.name = nextName;

      if (merged.patch.description !== undefined) {
        const nextDescription = appendHashtags(
          merged.patch.description,
          merged.patch.tags,
        );
        if (nextDescription && nextDescription !== detail.description) {
          update.description = nextDescription;
        }
      } else if (merged.patch.tags.length > 0) {
        const nextDescription = appendHashtags(
          detail.description,
          merged.patch.tags,
        );
        if (
          nextDescription !== null &&
          nextDescription !== detail.description
        ) {
          update.description = nextDescription;
        }
      }

      if (merged.patch.sportType && merged.patch.sportType !== detail.type) {
        update.type = merged.patch.sportType;
      }
      if (merged.patch.commute && !detail.commute) update.commute = true;
      if (merged.patch.trainer && !detail.trainer) update.trainer = true;

      const hasChange = Object.keys(update).length > 0;
      if (!hasChange) {
        processed.add(activity.id);
        results.push({
          ...base,
          status: outputs.some((output) => output.error)
            ? "failed"
            : "skipped",
          applied: {},
          messages:
            merged.messages.length > 0
              ? merged.messages
              : ["No changes needed."],
        });
        continue;
      }

      await intervalsWrite(
        "PUT",
        `/activity/${encodeURIComponent(activity.id)}`,
        session.apiKey,
        { body: update, signal: input.signal },
      );
      processed.add(activity.id);
      const applied: StravaAutomationApplied = {
        ...(update.name ? { name: update.name } : {}),
        ...(update.description !== undefined
          ? { description: update.description }
          : {}),
        ...(update.type ? { sportType: update.type } : {}),
        ...(update.commute ? { commute: true } : {}),
        ...(update.trainer ? { trainer: true } : {}),
      };
      results.push({
        ...base,
        status: "updated",
        applied,
        messages: merged.messages,
      });
    } catch (error) {
      if (
        error instanceof IntervalsRequestError &&
        (error.kind === "unauthorized" || error.kind === "forbidden")
      ) {
        throw error;
      }
      results.push({
        ...base,
        status: "failed",
        applied: {},
        messages: [...merged.messages, intervalsFailureMessage(error)],
      });
    }
  }

  if (results.length > 0) {
    state = {
      ...state,
      intervalsProcessedIds: [...processed].slice(-MAX_PROCESSED_IDS),
      lastRunAt: new Date(nowMs).toISOString(),
      lastResults: [...results, ...state.lastResults].slice(
        0,
        MAX_STORED_RESULTS,
      ),
    };
  }
  return { results, state, session };
}

/**
 * Scheduled intervals.icu scan for one stored account. First run looks back
 * two weeks; later runs look back to the last check with a 24 hour overlap.
 */
export async function runIntervalsCatchUp(input: {
  session: SessionPayload;
  rules: AutomationRule[];
  units: UnitSystem;
  state: AutomationServerState;
  nowMs?: number;
  signal?: AbortSignal;
}): Promise<ProcessAutomationResult> {
  const nowMs = input.nowMs ?? Date.now();
  const nowSeconds = Math.floor(nowMs / 1_000);
  const rules = input.rules.filter(
    (rule) =>
      rule.enabled &&
      rule.trigger.type === "activity" &&
      ruleHasIntervalsActions(rule.actions),
  );
  if (rules.length === 0 || !hasIntervalsAccount(input.session)) {
    return { results: [], state: input.state, session: input.session };
  }
  const floorSeconds = nowSeconds - STRAVA_MAX_LOOKBACK_SECONDS;
  const startSeconds = Math.max(
    floorSeconds,
    input.state.intervalsLastCheckedAt !== null
      ? input.state.intervalsLastCheckedAt - 86_400
      : floorSeconds,
  );
  const oldest = dateKeyFromLocalDate(new Date(startSeconds * 1_000));
  const newest = dateKeyFromLocalDate(new Date(nowMs));
  const activities = await fetchIntervalsActivitiesForAutomation(
    input.session,
    oldest,
    newest,
    { signal: input.signal },
  );
  // The API date filter is loose; keep only activities in the scan window.
  const inWindow = activities.filter(
    (activity) =>
      activity.startEpoch === null || activity.startEpoch >= startSeconds,
  );
  const outcome = await processIntervalsActivities({
    session: input.session,
    rules: input.rules,
    units: input.units,
    state: input.state,
    activities: inWindow,
    nowMs,
    signal: input.signal,
  });
  return {
    ...outcome,
    state: { ...outcome.state, intervalsLastCheckedAt: nowSeconds },
  };
}

/* -------------------------------------------------------------------------- */
/* Repeat recap rules                                                         */
/* -------------------------------------------------------------------------- */

/**
 * Generate recap rules whose weekly or monthly slot passed since the last
 * run. A newly saved repeat rule waits for its next slot.
 */
export async function runDueAutomationRecaps(input: {
  session: SessionPayload;
  rules: AutomationRule[];
  units: UnitSystem;
  state: AutomationServerState;
  nowMs?: number;
  signal?: AbortSignal;
}): Promise<{
  state: AutomationServerState;
  generated: number;
  errors: string[];
}> {
  const nowMs = input.nowMs ?? Date.now();
  const today = todayKey(nowMs);
  let state = input.state;
  const errors: string[] = [];
  const recapRules = input.rules.filter(
    (rule): rule is AutomationRule & { trigger: RepeatTrigger } =>
      rule.enabled &&
      rule.trigger.type === "repeat" &&
      rule.actions.recap &&
      ruleHasRecapActions(rule),
  );
  if (recapRules.length === 0) return { state, generated: 0, errors };

  const aiConfig = aiConfigFor(input.session);
  let generated = 0;
  const baselines: Record<string, number> = { ...state.recapBaselines };

  for (const rule of recapRules) {
    const baseline = baselines[rule.id];
    if (baseline === undefined) {
      baselines[rule.id] = nowMs;
      continue;
    }
    const dueAt = latestRepeatTime(rule.trigger, nowMs);
    if (dueAt <= baseline) continue;
    if (nowMs - dueAt > RECAP_CATCH_UP_MS) {
      // Do not send a stale recap after a long gap. Wait for the next slot.
      baselines[rule.id] = nowMs;
      continue;
    }
    if (!aiConfig) {
      errors.push(`${rule.name}: add an AI key in Settings to use recaps.`);
      continue;
    }
    const period = recapPeriodFor(rule.trigger, dueAt);
    const periodStart = dateKeyFromLocalDate(new Date(period.startMs));
    const periodEnd = dateKeyFromLocalDate(new Date(period.endMs - 1));

    try {
      let activities: AutomationActivity[] = [];
      if (hasStravaAccount(input.session)) {
        const ensured = await ensureStravaSession(input.session);
        if (ensured.ok) {
          const raw = await fetchStravaActivities(
            ensured.accessToken,
            {
              after: Math.floor(period.startMs / 1_000) - 86_400,
              before: Math.ceil(period.endMs / 1_000) + 86_400,
              perPage: 100,
              page: 1,
            },
            { signal: input.signal },
          );
          activities = raw
            .filter((activity) => {
              const epoch = activity.startEpoch;
              return (
                epoch !== null &&
                epoch >= period.startMs / 1_000 &&
                epoch < period.endMs / 1_000
              );
            })
            .sort((a, b) => (b.startEpoch ?? 0) - (a.startEpoch ?? 0))
            .slice(0, MAX_RECAP_ACTIVITIES)
            .map(stravaActivityToAutomationActivity);
        }
      } else if (hasIntervalsAccount(input.session)) {
        const raw = await fetchIntervalsActivitiesForAutomation(
          input.session,
          periodStart,
          periodEnd,
          { signal: input.signal },
        );
        activities = raw
          .filter((activity) => {
            if (activity.startEpoch !== null) {
              return (
                activity.startEpoch >= period.startMs / 1_000 &&
                activity.startEpoch < period.endMs / 1_000
              );
            }
            return (
              activity.date !== null &&
              activity.date >= periodStart &&
              activity.date <= periodEnd
            );
          })
          .sort((a, b) => (b.startEpoch ?? 0) - (a.startEpoch ?? 0))
          .slice(0, MAX_RECAP_ACTIVITIES)
          .map(intervalsActivityToAutomationActivity);
      }

      if (activities.length === 0) {
        baselines[rule.id] = nowMs;
        continue;
      }

      const result = await runAiAutomation({
        rule,
        activities,
        periodStart,
        periodEnd,
        units: input.units,
        today,
        session: input.session,
        signal: input.signal,
      });
      const text = result.recap?.trim();
      if (!text) {
        errors.push(`${rule.name}: the AI did not return a recap.`);
        continue;
      }
      const recap: AutomationRecap = {
        id: `${rule.id}-${dueAt}`,
        ruleId: rule.id,
        ruleName: rule.name,
        periodStart,
        periodEnd,
        text: text.slice(0, 900),
        createdAt: new Date(nowMs).toISOString(),
      };
      state = {
        ...state,
        recaps: [recap, ...state.recaps.filter((item) => item.id !== recap.id)].slice(
          0,
          MAX_STORED_RECAPS,
        ),
        lastRunAt: recap.createdAt,
      };
      baselines[rule.id] = nowMs;
      generated += 1;
    } catch (error) {
      errors.push(`${rule.name}: ${aiChatFailure(error).message}`);
      if (
        error instanceof IntervalsRequestError &&
        (error.kind === "unauthorized" || error.kind === "forbidden")
      ) {
        throw error;
      }
    }
  }

  state = { ...state, recapBaselines: baselines };
  return { state, generated, errors };
}

function ruleHasRecapActions(rule: AutomationRule): boolean {
  // Recap rules always need the AI. A non-AI action alone cannot write a recap.
  return rule.actions.recap === true;
}

/* -------------------------------------------------------------------------- */
/* Planned-activity repeat rules                                              */
/* -------------------------------------------------------------------------- */

function plannedFailureMessage(error: unknown): string {
  if (error instanceof IntervalsRequestError) {
    switch (error.kind) {
      case "rate_limited":
        return "intervals.icu is getting too many requests. It will retry later.";
      case "network":
        return "Could not reach intervals.icu. It will retry later.";
      default:
        return "intervals.icu returned an error. It will retry later.";
    }
  }
  return "Could not add the planned activity. It will retry later.";
}

/**
 * Add planned workouts for repeat rules whose weekly or monthly slot passed
 * since the last run. Existing events with the same name on the target day
 * are left alone, so the browser runner and the server never duplicate a
 * workout. A newly saved rule waits for its next slot.
 */
export async function runDuePlannedActivities(input: {
  session: SessionPayload;
  rules: AutomationRule[];
  state: AutomationServerState;
  nowMs?: number;
  signal?: AbortSignal;
}): Promise<{
  state: AutomationServerState;
  created: PlannedActivityRecord[];
  errors: string[];
  /** True when intervals.icu rejected the stored key. */
  providerRejected: boolean;
}> {
  const nowMs = input.nowMs ?? Date.now();
  const plannedRules = input.rules.filter(
    (rule): rule is PlannedRule => rule.enabled && isPlannedRule(rule),
  );
  if (plannedRules.length === 0 || !hasIntervalsAccount(input.session)) {
    return {
      state: input.state,
      created: [],
      errors: [],
      providerRejected: false,
    };
  }

  const session = input.session;
  let state = input.state;
  const created: PlannedActivityRecord[] = [];
  const errors: string[] = [];
  const baselines: Record<string, number> = { ...state.plannedBaselines };
  const athleteBase = `/athlete/${encodeURIComponent(session.athleteId)}/events`;
  let providerRejected = false;

  for (const rule of plannedRules) {
    const baseline = baselines[rule.id];
    if (baseline === undefined) {
      baselines[rule.id] = nowMs;
      continue;
    }
    const dueAt = latestRepeatTime(rule.trigger, nowMs);
    if (dueAt <= baseline) continue;
    if (nowMs - dueAt > PLANNED_CATCH_UP_MS) {
      // Do not backfill a stale slot after a long gap. Wait for the next one.
      baselines[rule.id] = nowMs;
      continue;
    }

    const day = plannedActivityDay(rule, dueAt);
    const built = buildPlannedEvent(rule, day);
    if (!built.ok) {
      errors.push(`${rule.name}: ${built.error}`);
      baselines[rule.id] = nowMs;
      continue;
    }

    try {
      const rawEvents = await intervalsGet(athleteBase, session.apiKey, {
        query: { oldest: day, newest: day },
        signal: input.signal,
      });
      const existing = toPublicEvents(rawEvents);
      if (!existing) throw new IntervalsRequestError("invalid_response");
      if (existing.some((event) => isMatchingPlannedEvent(event, built.input))) {
        baselines[rule.id] = nowMs;
        continue;
      }

      const rawCreated = await intervalsWrite(
        "POST",
        athleteBase,
        session.apiKey,
        {
          query: { upsertOnUid: "false" },
          body: toUpstreamEventPayload(built.input, "create"),
          signal: input.signal,
        },
      );
      const event = toPublicEvent(rawCreated);
      if (!event) throw new IntervalsRequestError("invalid_response");
      if (session.account) {
        await saveAccountEvent(session.account.id, event).catch(
          () => undefined,
        );
      }

      const record: PlannedActivityRecord = {
        id: `${rule.id}-${dueAt}`,
        ruleId: rule.id,
        ruleName: rule.name,
        name: built.input.name,
        sport: built.input.type ?? rule.actions.planSport,
        day,
        startDateLocal: built.input.startDateLocal,
        createdAt: new Date(nowMs).toISOString(),
        source: "server",
      };
      created.push(record);
      state = {
        ...state,
        plannedActivities: [
          record,
          ...state.plannedActivities.filter((item) => item.id !== record.id),
        ].slice(0, MAX_STORED_PLANNED),
        lastRunAt: record.createdAt,
      };
      baselines[rule.id] = nowMs;
    } catch (error) {
      if (
        error instanceof IntervalsRequestError &&
        (error.kind === "unauthorized" || error.kind === "forbidden")
      ) {
        providerRejected = true;
        break;
      }
      errors.push(`${rule.name}: ${plannedFailureMessage(error)}`);
    }
  }

  state = { ...state, plannedBaselines: baselines };
  return { state, created, errors, providerRejected };
}

/**
 * Run every background job for one stored account: Strava catch-up, intervals
 * catch-up, then due recaps. Provider errors are collected, not thrown, so one
 * bad connection does not stop the other provider.
 */
export async function runScheduledAutomations(input: {
  session: SessionPayload;
  rules: AutomationRule[];
  units: UnitSystem;
  state: AutomationServerState;
  nowMs?: number;
  signal?: AbortSignal;
}): Promise<{
  state: AutomationServerState;
  session: SessionPayload;
  results: AutomationActivityResult[];
  generatedRecaps: number;
  createdPlanned: PlannedActivityRecord[];
  errors: string[];
  /** Providers whose stored key was rejected and must be removed. */
  dropProviders: ("strava" | "intervals")[];
}> {
  const nowMs = input.nowMs ?? Date.now();
  let state = input.state;
  let session = input.session;
  const results: AutomationActivityResult[] = [];
  const errors: string[] = [];
  const dropProviders: ("strava" | "intervals")[] = [];
  let generatedRecaps = 0;
  let createdPlanned: PlannedActivityRecord[] = [];

  try {
    const stravaOutcome = await runStravaCatchUp({
      session,
      rules: input.rules,
      units: input.units,
      state,
      nowMs,
      signal: input.signal,
    });
    state = stravaOutcome.state;
    session = stravaOutcome.session;
    results.push(...stravaOutcome.results);
  } catch (error) {
    errors.push(`Strava: ${stravaFailure(error).message}`);
    if (error instanceof StravaRequestError && error.kind === "unauthorized") {
      dropProviders.push("strava");
    }
  }

  try {
    const intervalsOutcome = await runIntervalsCatchUp({
      session,
      rules: input.rules,
      units: input.units,
      state,
      nowMs,
      signal: input.signal,
    });
    state = intervalsOutcome.state;
    session = intervalsOutcome.session;
    results.push(...intervalsOutcome.results);
  } catch (error) {
    errors.push(`intervals.icu: ${intervalsFailureMessage(error)}`);
    if (
      error instanceof IntervalsRequestError &&
      (error.kind === "unauthorized" || error.kind === "forbidden")
    ) {
      dropProviders.push("intervals");
    }
  }

  if (!dropProviders.includes("strava") && !dropProviders.includes("intervals")) {
    try {
      const recaps = await runDueAutomationRecaps({
        session,
        rules: input.rules,
        units: input.units,
        state,
        nowMs,
        signal: input.signal,
      });
      state = recaps.state;
      generatedRecaps = recaps.generated;
      errors.push(...recaps.errors);
    } catch (error) {
      errors.push(`Recaps: ${aiChatFailure(error).message}`);
    }
  }

  if (!dropProviders.includes("intervals")) {
    try {
      const planned = await runDuePlannedActivities({
        session,
        rules: input.rules,
        state,
        nowMs,
        signal: input.signal,
      });
      state = planned.state;
      createdPlanned = planned.created;
      errors.push(...planned.errors);
      if (planned.providerRejected) dropProviders.push("intervals");
    } catch (error) {
      errors.push(`Planned activities: ${intervalsFailureMessage(error)}`);
    }
  }

  return {
    state,
    session,
    results,
    generatedRecaps,
    createdPlanned,
    errors,
    dropProviders,
  };
}
