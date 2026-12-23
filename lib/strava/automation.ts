import { z } from "zod";
import {
  automationRuleSchema,
  hasAiActions,
  isAutomationActivityType,
  type AutomationActions,
  type AutomationActivity,
  type AutomationResult,
  type AutomationRule,
  type AutomationTrigger,
} from "@/lib/automation";
import { getSportGroup } from "@/lib/sports";
import type { StravaActivity } from "./types";

export const STRAVA_GEAR_ID_PATTERN = /^[A-Za-z0-9_-]{1,40}$/;
export const STRAVA_MAX_RULES_PER_RUN = 50;
export const STRAVA_MAX_LOOKBACK_SECONDS = 14 * 24 * 60 * 60;
export const STRAVA_MAX_ACTIVITIES_PER_RUN = 8;
export const STRAVA_MAX_AI_CALLS_PER_RUN = 12;
export const STRAVA_PROMPT_ACTIVITY_LIMIT = 25;
export const STRAVA_DESCRIPTION_MAX_LENGTH = 1000;
/** Credit line added to every Strava activity that automation edits. */
export const STRAVA_AUTOMATION_CREDIT = "edited by zone2.fyi";
const CREDIT_SUFFIX = `\n\n${STRAVA_AUTOMATION_CREDIT}`;

/* -------------------------------------------------------------------------- */
/* Request schema                                                             */
/* -------------------------------------------------------------------------- */

export const stravaAutomationRunRequestSchema = z
  .object({
    rules: z.array(automationRuleSchema).max(STRAVA_MAX_RULES_PER_RUN),
    /** Unix time in seconds. Activities that started before this time are skipped. */
    since: z.number().int().nonnegative(),
    skipActivityIds: z
      .array(z.string().regex(/^\d{1,20}$/))
      .max(300)
      .optional(),
    /** Per-rule activation time in Unix seconds. A rule never acts on older activities. */
    ruleSince: z
      .record(z.string().min(1).max(64), z.number().int().nonnegative())
      .optional(),
    units: z.enum(["metric", "imperial"]),
  })
  .strict();

export type StravaAutomationRunRequest = z.infer<
  typeof stravaAutomationRunRequestSchema
>;

/* -------------------------------------------------------------------------- */
/* Run results                                                                */
/* -------------------------------------------------------------------------- */

export type StravaAutomationResultStatus = "updated" | "skipped" | "failed";

export type StravaAutomationApplied = {
  name?: string;
  description?: string;
  gearId?: string;
  gearName?: string;
  commute?: boolean;
  trainer?: boolean;
  sportType?: string;
};

export type StravaAutomationActivityResult = {
  activityId: string;
  activityName: string;
  activityDate: string | null;
  status: StravaAutomationResultStatus;
  ruleNames: string[];
  applied: StravaAutomationApplied;
  messages: string[];
};

export type StravaAutomationRunResponse = {
  checkedAt: number;
  scanned: number;
  hasMore: boolean;
  results: StravaAutomationActivityResult[];
};

/* -------------------------------------------------------------------------- */
/* Matching                                                                   */
/* -------------------------------------------------------------------------- */

export function stravaActivityDate(activity: StravaActivity): string | null {
  const local = activity.startDateLocal ?? activity.startDate;
  if (!local) return null;
  const match = /^(\d{4}-\d{2}-\d{2})/.exec(local);
  return match?.[1] ?? null;
}

export function stravaActivitySport(activity: StravaActivity): string | null {
  return activity.sportType ?? activity.type;
}

/** Convert a Strava activity into the compact facts used by automation AI. */
export function stravaActivityToAutomationActivity(
  activity: StravaActivity,
): AutomationActivity {
  return {
    id: activity.id,
    name: activity.name,
    type: stravaActivitySport(activity),
    date: stravaActivityDate(activity) ?? "",
    startedAt: activity.startDateLocal,
    distanceMeters: activity.distanceMeters,
    movingTimeSeconds: activity.movingTimeSeconds,
    averageSpeedMps: activity.averageSpeedMps,
    averageHeartRate: activity.averageHeartRate,
    trainingLoad: activity.trainingLoad,
  };
}

export function ruleMatchesStravaActivity(
  rule: AutomationRule,
  activity: StravaActivity,
): boolean {
  if (!rule.enabled || rule.trigger.type !== "activity") return false;
  if (!ruleHasWritableActions(rule.actions)) return false;
  if (rule.sports.length === 0) return true;
  const group = getSportGroup(stravaActivitySport(activity));
  return (rule.sports as readonly string[]).includes(group);
}

/** True when the rule can change a Strava activity, with or without AI. */
export function ruleHasWritableActions(actions: AutomationActions): boolean {
  return (
    hasAiActions(actions) ||
    actions.markCommute ||
    actions.markTrainer ||
    (actions.changeType && isAutomationActivityType(actions.sportType)) ||
    (actions.autoShoe && STRAVA_GEAR_ID_PATTERN.test(actions.shoeId))
  );
}

/** True when the rule can change an intervals.icu activity. Gear is Strava only. */
export function ruleHasIntervalsActions(actions: AutomationActions): boolean {
  return (
    hasAiActions(actions) ||
    actions.markCommute ||
    actions.markTrainer ||
    (actions.changeType && isAutomationActivityType(actions.sportType))
  );
}

/* -------------------------------------------------------------------------- */
/* Text helpers                                                               */
/* -------------------------------------------------------------------------- */

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Turn a rule tag into one #hashtag made of letters, numbers, _ and -. */
export function normalizeHashtag(tag: string): string | null {
  const cleaned = tag
    .trim()
    .replace(/^#+/, "")
    .replace(/[^A-Za-z0-9_-]+/g, "")
    .slice(0, 40);
  return cleaned ? `#${cleaned}` : null;
}

/** Append tags that are not already in the description. */
export function appendHashtags(
  description: string | null | undefined,
  tags: readonly string[],
  maxLength: number = STRAVA_DESCRIPTION_MAX_LENGTH,
): string | null {
  let text = (description ?? "").trim();
  for (const raw of tags) {
    const tag = normalizeHashtag(raw);
    if (!tag) continue;
    const present = new RegExp(`(^|\\s)${escapeRegExp(tag)}(?=\\s|$)`, "i");
    if (present.test(text)) continue;
    text = text.length > 0 ? `${text}\n\n${tag}` : tag;
  }
  return text.length > 0 ? text.slice(0, maxLength) : null;
}

const CREDIT_LINE_PATTERN = new RegExp(
  `^[ \\t]*${escapeRegExp(STRAVA_AUTOMATION_CREDIT)}[ \\t]*$`,
  "gim",
);

/** Remove the zone2.fyi credit line from a Strava description. */
export function stripAutomationCredit(
  description: string | null | undefined,
): string {
  return (description ?? "")
    .replace(CREDIT_LINE_PATTERN, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/**
 * Put the zone2.fyi credit at the end of a Strava description, once. A long
 * description is shortened so the credit is never cut off by Strava's 1,000
 * character limit.
 */
export function withAutomationCredit(
  description: string | null | undefined,
): string {
  const body = stripAutomationCredit(description);
  const room = Math.max(
    0,
    STRAVA_DESCRIPTION_MAX_LENGTH - CREDIT_SUFFIX.length,
  );
  const clipped = body.length > room ? body.slice(0, room).trimEnd() : body;
  return clipped.length > 0
    ? `${clipped}${CREDIT_SUFFIX}`
    : STRAVA_AUTOMATION_CREDIT;
}

/* -------------------------------------------------------------------------- */
/* Rule output merge                                                          */
/* -------------------------------------------------------------------------- */

export type StravaRuleOutput = {
  rule: Pick<AutomationRule, "name" | "actions">;
  /** AI result. Null or undefined for shoe-only rules or failed AI calls. */
  result?: AutomationResult | null;
  error?: string;
};

export type MergedRuleOutput = {
  patch: {
    name?: string;
    description?: string;
    tags: string[];
    gearId?: string;
    gearName?: string;
    commute?: boolean;
    trainer?: boolean;
    sportType?: string;
  };
  ruleNames: string[];
  messages: string[];
};

/**
 * Merge the outputs of every rule that matched one activity. The first rule
 * that sets a name or description wins; tags from every rule are combined and
 * the first gear choice wins.
 */
export function mergeActivityRuleOutputs(
  outputs: readonly StravaRuleOutput[],
): MergedRuleOutput {
  let name: string | undefined;
  let description: string | undefined;
  let gearId: string | undefined;
  let gearName: string | undefined;
  let sportType: string | undefined;
  let commute = false;
  let trainer = false;
  const tags: string[] = [];
  const ruleNames: string[] = [];
  const messages: string[] = [];

  for (const output of outputs) {
    const { rule, result } = output;
    ruleNames.push(rule.name);
    if (output.error) messages.push(`${rule.name}: ${output.error}`);

    if (
      rule.actions.autoShoe &&
      STRAVA_GEAR_ID_PATTERN.test(rule.actions.shoeId) &&
      !gearId
    ) {
      gearId = rule.actions.shoeId;
      gearName = rule.actions.shoeName || rule.actions.shoeId;
    }

    if (rule.actions.markCommute) commute = true;
    if (rule.actions.markTrainer) trainer = true;
    if (
      rule.actions.changeType &&
      isAutomationActivityType(rule.actions.sportType) &&
      !sportType
    ) {
      sportType = rule.actions.sportType;
    }

    if (!result) continue;
    if (rule.actions.autoName && result.name && !name) {
      name = result.name.trim().slice(0, 80);
    }
    if (rule.actions.autoDescription && result.description && !description) {
      description = result.description
        .trim()
        .slice(0, STRAVA_DESCRIPTION_MAX_LENGTH);
    }
    if (rule.actions.addTag) {
      const tag = rule.actions.tag.trim() || result.tag?.trim() || "";
      if (tag) tags.push(tag);
    }
  }

  return {
    patch: {
      ...(name ? { name } : {}),
      ...(description ? { description } : {}),
      tags,
      ...(gearId ? { gearId, gearName } : {}),
      ...(commute ? { commute: true } : {}),
      ...(trainer ? { trainer: true } : {}),
      ...(sportType ? { sportType } : {}),
    },
    ruleNames,
    messages,
  };
}

/**
 * Build the smallest Strava update for one activity. The existing description
 * is kept and hashtags are appended. Every update adds the zone2.fyi credit
 * line at the end of the description, once.
 */
export function composeStravaUpdate(input: {
  name?: string;
  /** AI-written description for this activity. */
  description?: string;
  tags: readonly string[];
  gearId?: string;
  /** Required when only tags change: the activity's current description. */
  /** Required when the description is not written by AI, so it can be kept. */
  existingDescription?: string | null;
  commute?: boolean;
  trainer?: boolean;
  sportType?: string;
}): {
  name?: string;
  description?: string;
  gearId?: string;
  commute?: boolean;
  trainer?: boolean;
  sportType?: string;
} {
  const update: {
    name?: string;
    description?: string;
    gearId?: string;
    commute?: boolean;
    trainer?: boolean;
    sportType?: string;
  } = {};

  const name = input.name?.trim().slice(0, 80);
  if (name) update.name = name;

  if (input.gearId && STRAVA_GEAR_ID_PATTERN.test(input.gearId)) {
    update.gearId = input.gearId;
  }
  if (input.commute) update.commute = true;
  if (input.trainer) update.trainer = true;
  if (input.sportType && isAutomationActivityType(input.sportType)) {
    update.sportType = input.sportType;
  }

  // Leave room for the credit line so it is never cut off.
  const descriptionLimit =
    STRAVA_DESCRIPTION_MAX_LENGTH - CREDIT_SUFFIX.length;
  const hasTags = input.tags.some((tag) => normalizeHashtag(tag) !== null);
  const hasOtherChange = Object.keys(update).length > 0;
  let nextDescription: string | null = null;
  if (input.description !== undefined) {
    const body = stripAutomationCredit(input.description);
    nextDescription = withAutomationCredit(
      appendHashtags(body, input.tags, descriptionLimit) ?? "",
    );
  } else if (hasTags && input.existingDescription !== undefined) {
    const body = stripAutomationCredit(input.existingDescription);
    nextDescription = withAutomationCredit(
      appendHashtags(body, input.tags, descriptionLimit) ?? "",
    );
  } else if (hasOtherChange && input.existingDescription !== undefined) {
    nextDescription = withAutomationCredit(input.existingDescription);
  }
  if (
    nextDescription !== null &&
    nextDescription !== (input.existingDescription ?? null)
  ) {
    update.description = nextDescription;
  }
  return update;
}

/* -------------------------------------------------------------------------- */
/* Run window helpers                                                         */
/* -------------------------------------------------------------------------- */

/**
 * Earliest start time a rule may act on. A rule saved after the last scan
 * only touches activities that started after the rule was saved.
 */
export function ruleActivitySince(
  ruleId: string | undefined,
  since: number,
  nowSeconds: number,
  ruleSince?: Record<string, number>,
): number {
  const own = ruleId ? ruleSince?.[ruleId] : undefined;
  if (own === undefined) return since;
  return Math.min(nowSeconds, Math.max(since, own));
}

/**
 * Start time (Unix seconds) for the next activity scan. The 24 hour overlap
 * catches activities that upload late; processed IDs stop duplicates. The
 * window never reaches before the automation baseline or 14 days back.
 */
export function computeStravaSince(input: {
  lastCheckedAt: number | null;
  activatedAt: number | null;
  connectedAt: number | null;
  nowSeconds: number;
}): number {
  const now = Math.max(0, Math.floor(input.nowSeconds));
  const floor = Math.max(0, now - STRAVA_MAX_LOOKBACK_SECONDS);
  const baseline = input.activatedAt ?? input.connectedAt;
  if (input.lastCheckedAt === null) {
    // First check: never look further back than the connection or baseline.
    if (baseline === null || baseline < floor) return now;
    return Math.min(baseline, now);
  }
  const overlap = input.lastCheckedAt - 24 * 60 * 60;
  return Math.min(now, Math.max(floor, baseline ?? 0, overlap));
}

/* -------------------------------------------------------------------------- */
/* Repeat recap schedule                                                      */
/* -------------------------------------------------------------------------- */

export type RepeatTrigger = Extract<AutomationTrigger, { type: "repeat" }>;

/**
 * The latest scheduled occurrence at or before `nowMs`, in local time.
 * Monthly rules use day 1–28, so every month has that day.
 */
export function latestRepeatTime(
  trigger: RepeatTrigger,
  nowMs: number,
): number {
  const now = new Date(nowMs);
  const [hour = 7, minute = 0] = trigger.time.split(":").map(Number);
  if (trigger.frequency === "weekly") {
    const candidate = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate(),
      hour,
      minute,
      0,
      0,
    );
    const diff = (candidate.getDay() - trigger.weekday + 7) % 7;
    candidate.setDate(candidate.getDate() - diff);
    if (candidate.getTime() > nowMs) candidate.setDate(candidate.getDate() - 7);
    return candidate.getTime();
  }
  const day = Math.min(Math.max(trigger.dayOfMonth, 1), 28);
  const candidate = new Date(
    now.getFullYear(),
    now.getMonth(),
    day,
    hour,
    minute,
    0,
    0,
  );
  if (candidate.getTime() > nowMs) candidate.setMonth(candidate.getMonth() - 1);
  return candidate.getTime();
}

const DAY_MS = 86_400_000;

export type RecapPeriod = {
  startMs: number;
  endMs: number;
  days: number;
};

/** The period a scheduled recap covers: the week or 30 days before it runs. */
export function recapPeriodFor(
  trigger: RepeatTrigger,
  dueAtMs: number,
): RecapPeriod {
  const days = trigger.frequency === "monthly" ? 30 : 7;
  return { startMs: dueAtMs - days * DAY_MS, endMs: dueAtMs, days };
}
