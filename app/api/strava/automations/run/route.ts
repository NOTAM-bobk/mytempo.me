import { NextResponse, type NextRequest } from "next/server";
import { runAiAutomation } from "@/lib/ai/automation";
import { resolveAiConfig } from "@/lib/ai/config";
import { aiChatFailure } from "@/lib/ai/errors";
import { hasAiActions, type AutomationRule } from "@/lib/automation";
import { jsonError } from "@/lib/http";
import { stravaAutomationRateLimiter } from "@/lib/security/rate-limit";
import { isSameOriginRequest } from "@/lib/security/same-origin";
import { readSessionFromCookies } from "@/lib/session-server";
import {
  composeStravaUpdate,
  mergeActivityRuleOutputs,
  ruleActivitySince,
  ruleHasWritableActions,
  ruleMatchesStravaActivity,
  stravaActivityDate,
  stravaActivityToAutomationActivity,
  stravaAutomationRunRequestSchema,
  STRAVA_MAX_ACTIVITIES_PER_RUN,
  STRAVA_MAX_AI_CALLS_PER_RUN,
  type StravaAutomationActivityResult,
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
  noStoreJson,
  setRefreshedStravaSession,
  stravaErrorResponse,
} from "@/lib/strava/session";

export const maxDuration = 60;

const MAX_BODY_LENGTH = 131_072;

function rateLimitResponse(retryAfterSeconds: number): NextResponse {
  return jsonError(
    429,
    "rate_limited",
    "Too many automation checks. Wait a minute, then try again.",
    { headers: { "Retry-After": String(retryAfterSeconds) } },
  );
}

async function readJsonBody(
  request: NextRequest,
): Promise<{ ok: true; body: unknown } | { ok: false; response: NextResponse }> {
  const contentType = request.headers.get("content-type")?.toLowerCase() ?? "";
  if (!contentType.startsWith("application/json")) {
    return {
      ok: false,
      response: jsonError(415, "validation_error", "Send this request as JSON."),
    };
  }
  const declaredLength = Number(request.headers.get("content-length") ?? "0");
  if (Number.isFinite(declaredLength) && declaredLength > MAX_BODY_LENGTH) {
    return {
      ok: false,
      response: jsonError(413, "validation_error", "The request is too large."),
    };
  }
  let raw: string;
  try {
    raw = await request.text();
  } catch {
    return {
      ok: false,
      response: jsonError(400, "validation_error", "Could not read the request."),
    };
  }
  if (raw.length > MAX_BODY_LENGTH) {
    return {
      ok: false,
      response: jsonError(413, "validation_error", "The request is too large."),
    };
  }
  try {
    return { ok: true, body: JSON.parse(raw) as unknown };
  } catch {
    return {
      ok: false,
      response: jsonError(400, "validation_error", "Send a valid JSON body."),
    };
  }
}

function activeActivityRules(
  rules: readonly Omit<AutomationRule, "id">[] &
    readonly { id?: string }[],
): AutomationRule[] {
  return rules.filter(
    (rule): rule is AutomationRule =>
      rule.enabled &&
      rule.trigger.type === "activity" &&
      ruleHasWritableActions(rule.actions),
  );
}

/**
 * Check recent Strava activities against the browser's enabled automation
 * rules and write the matching names, descriptions, tags, and gear to Strava.
 */
export async function POST(request: NextRequest) {
  if (!isSameOriginRequest(request)) {
    return jsonError(403, "forbidden", "This request came from another site.");
  }

  const session = await readSessionFromCookies();
  if (!session) {
    return jsonError(401, "reauth_required", "Connect an account to continue.");
  }
  if (session.demo) {
    return jsonError(
      403,
      "demo_read_only",
      "Demo mode is read-only. Connect your account to run automations.",
    );
  }
  if (!hasStravaAccount(session)) {
    return jsonError(
      409,
      "strava_not_connected",
      "Connect Strava to apply automation rules.",
    );
  }

  const parsedBody = await readJsonBody(request);
  if (!parsedBody.ok) return parsedBody.response;

  const parsed = stravaAutomationRunRequestSchema.safeParse(parsedBody.body);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    const field =
      typeof issue?.path[0] === "string" ? issue.path[0] : undefined;
    return jsonError(
      400,
      "validation_error",
      issue?.message ?? "Check the automation rules and try again.",
      field ? { field } : undefined,
    );
  }

  const limit = stravaAutomationRateLimiter.check(session.sid);
  if (!limit.allowed) return rateLimitResponse(limit.retryAfterSeconds);

  const now = Math.floor(Date.now() / 1_000);
  const today = new Date().toISOString().slice(0, 10);
  const rules = activeActivityRules(parsed.data.rules);
  if (rules.length === 0) {
    return noStoreJson({ checkedAt: now, scanned: 0, hasMore: false, results: [] });
  }

  let aiConfig = null;
  try {
    aiConfig = resolveAiConfig(session);
  } catch (error) {
    const failure = aiChatFailure(error);
    return jsonError(failure.status, failure.code, failure.message);
  }
  const anyAiRule = rules.some((rule) => hasAiActions(rule.actions));
  if (anyAiRule && !aiConfig) {
    return jsonError(
      409,
      "ai_not_configured",
      "Add an AI key in Settings to run your AI automation rules. Shoe-only rules work without AI.",
    );
  }

  const since = Math.min(
    now,
    Math.max(parsed.data.since, now - 14 * 24 * 60 * 60),
  );
  const skipIds = new Set(parsed.data.skipActivityIds ?? []);
  const ruleSince = parsed.data.ruleSince;
  const sinceForRule = (rule: AutomationRule) =>
    ruleActivitySince(rule.id, since, now, ruleSince);

  try {
    const { accessToken, refreshed } = await ensureStravaAccessToken(session);
    const activities = await fetchStravaActivities(accessToken, {
      after: since,
      perPage: 60,
      page: 1,
    });

    const relevant = activities
      .filter((activity) => {
        const startEpoch = activity.startEpoch;
        if (skipIds.has(activity.id) || startEpoch === null) return false;
        if (startEpoch < since) return false;
        return rules.some(
          (rule) =>
            startEpoch >= sinceForRule(rule) &&
            ruleMatchesStravaActivity(rule, activity),
        );
      })
      .sort((a, b) => (a.startEpoch ?? 0) - (b.startEpoch ?? 0));

    const hasMore = relevant.length > STRAVA_MAX_ACTIVITIES_PER_RUN;
    let aiCalls = 0;
    const results: StravaAutomationActivityResult[] = [];

    for (const activity of relevant.slice(0, STRAVA_MAX_ACTIVITIES_PER_RUN)) {
      const activityStart = activity.startEpoch ?? 0;
      const matching = rules.filter(
        (rule) =>
          activityStart >= sinceForRule(rule) &&
          ruleMatchesStravaActivity(rule, activity),
      );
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
            units: parsed.data.units,
            today,
            session,
            signal: request.signal,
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
      const hasGear = Boolean(merged.patch.gearId);
      const baseResult = {
        activityId: activity.id,
        activityName: activity.name,
        activityDate: stravaActivityDate(activity),
        ruleNames: merged.ruleNames,
      };

      if (allRulesFailed && !hasGear) {
        results.push({
          ...baseResult,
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
          const detail = await fetchStravaActivity(accessToken, activity.id);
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
        const changed =
          update.name !== undefined ||
          update.description !== undefined ||
          update.gearId !== undefined ||
          update.commute !== undefined ||
          update.trainer !== undefined ||
          update.sportType !== undefined;

        if (!changed) {
          results.push({
            ...baseResult,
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

        await updateStravaActivity(accessToken, activity.id, update);
        results.push({
          ...baseResult,
          status: "updated",
          applied: {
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
          },
          messages: merged.messages,
        });
      } catch (error) {
        if (error instanceof StravaRequestError && error.kind === "unauthorized") {
          throw error;
        }
        results.push({
          ...baseResult,
          status: "failed",
          applied: {},
          messages: [...merged.messages, stravaFailure(error).message],
        });
      }
    }

    const response = noStoreJson({
      checkedAt: now,
      scanned: relevant.length,
      hasMore,
      results,
    });
    if (refreshed) {
      await setRefreshedStravaSession(response, session, refreshed);
    }
    return response;
  } catch (error) {
    return stravaErrorResponse(error, session);
  }
}
