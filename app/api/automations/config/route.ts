import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { jsonError } from "@/lib/http";
import { isSameOriginRequest } from "@/lib/security/same-origin";
import { readSessionFromCookies } from "@/lib/session-server";
import { noStoreJson } from "@/lib/strava/session";
import { hasStravaAccount } from "@/lib/strava/session";
import { hasIntervalsAccount } from "@/lib/automation-engine";
import {
  AutomationStoreError,
  emptyAutomationState,
  findAutomationAccount,
  isAutomationStoreConfigured,
  saveAutomationAccount,
  type AutomationServerState,
  type StoredAutomationAccount,
} from "@/lib/automation-store";
import {
  MAX_SERVER_RULES,
  forgetStoredAutomation,
  issueStoredSessionToken,
  parseRuleList,
} from "@/lib/automation-server";
import {
  checkStravaWebhookSubscription,
  ensureStravaWebhookSubscription,
  stravaWebhookStatusFromSetup,
  type StravaWebhookStatus,
} from "@/lib/strava/webhook";
import type { AutomationRule } from "@/lib/automation";
import type { SessionPayload } from "@/lib/session";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

const configBodySchema = z
  .object({
    rules: z.array(z.unknown()).max(MAX_SERVER_RULES),
    units: z.enum(["metric", "imperial"]),
  })
  .strict();

function identityFor(session: SessionPayload) {
  return {
    stravaAthleteId: hasStravaAccount(session) ? session.stravaAthleteId : null,
    intervalsAthleteId: hasIntervalsAccount(session) ? session.athleteId : null,
  };
}

function storeFailure(error: unknown): NextResponse {
  if (error instanceof AutomationStoreError) {
    return jsonError(error.status, error.code, error.message);
  }
  return jsonError(
    500,
    "internal_error",
    "Something went wrong on the server. Try again.",
  );
}

function inactive(
  configured: boolean,
): {
  ok: true;
  configured: boolean;
  active: false;
  state: AutomationServerState;
  updatedAt: string | null;
  webhook: null;
} {
  return {
    ok: true,
    configured,
    active: false,
    state: emptyAutomationState(),
    updatedAt: null,
    webhook: null,
  };
}

/** True when the rules ask for activity edits, so a Strava push is useful. */
function hasEnabledActivityRule(rules: readonly AutomationRule[]): boolean {
  return rules.some(
    (rule) => rule.enabled && rule.trigger.type === "activity",
  );
}

/**
 * Status of the Strava push subscription for this host. Strava sends a
 * webhook as soon as an activity is uploaded, so rules run with the site
 * closed. Read-only: POST creates the subscription when rules are saved.
 */
async function readWebhookStatus(
  request: Request,
  stravaAthleteId: string | null,
  rules: readonly AutomationRule[],
): Promise<StravaWebhookStatus | null> {
  if (!stravaAthleteId || !hasEnabledActivityRule(rules)) return null;
  const result = await checkStravaWebhookSubscription(request).catch(
    () => null,
  );
  return result
    ? stravaWebhookStatusFromSetup(result)
    : { active: false, reason: "list_failed" };
}

/** Current background automation status for the signed-in session. */
export async function GET(request: NextRequest) {
  const session = await readSessionFromCookies();
  if (!session) {
    return jsonError(401, "reauth_required", "Connect an account to continue.");
  }
  const configured = isAutomationStoreConfigured();
  if (!configured || session.demo) return noStoreJson(inactive(configured));

  const identity = identityFor(session);
  if (!identity.stravaAthleteId && !identity.intervalsAthleteId) {
    return noStoreJson(inactive(configured));
  }
  try {
    const account = await findAutomationAccount(identity);
    if (!account) return noStoreJson(inactive(configured));
    const webhook = await readWebhookStatus(
      request,
      identity.stravaAthleteId,
      account.rules,
    );
    return noStoreJson({
      ok: true,
      configured: true,
      active: account.rules.length > 0,
      state: account.state,
      updatedAt: account.updatedAt,
      webhook,
    });
  } catch (error) {
    return storeFailure(error);
  }
}

/**
 * Save the browser's rules (and the encrypted session token) for background
 * runs. New activity rules only act on activities that start after this save.
 * Without Supabase configured this is a no-op: the page runner still works.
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
  const identity = identityFor(session);
  if (!identity.stravaAthleteId && !identity.intervalsAthleteId) {
    return jsonError(
      409,
      "strava_not_connected",
      "Connect Strava or intervals.icu to run automations.",
    );
  }

  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return jsonError(400, "validation_error", "Send a valid JSON body.");
  }
  const parsed = configBodySchema.safeParse(raw);
  if (!parsed.success) {
    return jsonError(
      400,
      "validation_error",
      parsed.error.issues[0]?.message ?? "Check the automation rules and try again.",
    );
  }
  const units = parsed.data.units;
  const rules = parseRuleList(parsed.data.rules);
  const configured = isAutomationStoreConfigured();
  if (!configured) return noStoreJson(inactive(false));

  try {
    if (rules.length === 0) {
      await forgetStoredAutomation(identity);
      return noStoreJson(inactive(true));
    }

    const existing: StoredAutomationAccount | null =
      await findAutomationAccount(identity);
    const nowMs = Date.now();
    const nowSeconds = Math.floor(nowMs / 1_000);
    const baseState = existing?.state ?? emptyAutomationState();

    const ruleActivatedAt: Record<string, number> = {};
    const recapBaselines: Record<string, number> = {};
    const plannedBaselines: Record<string, number> = {};
    for (const rule of rules) {
      if (rule.trigger.type === "activity") {
        if (!rule.enabled) continue;
        ruleActivatedAt[rule.id] =
          baseState.ruleActivatedAt[rule.id] ?? nowSeconds;
      } else {
        if (rule.actions.recap) {
          recapBaselines[rule.id] =
            baseState.recapBaselines[rule.id] ?? nowMs;
        }
        if (rule.actions.addPlanned) {
          plannedBaselines[rule.id] =
            baseState.plannedBaselines[rule.id] ?? nowMs;
        }
      }
    }

    const state: AutomationServerState = {
      ...baseState,
      ruleActivatedAt,
      recapBaselines,
      plannedBaselines,
    };
    const sessionToken = await issueStoredSessionToken(session);
    const saved = await saveAutomationAccount({
      stravaAthleteId: identity.stravaAthleteId,
      intervalsAthleteId: identity.intervalsAthleteId,
      sessionToken,
      rules,
      units,
      state,
    });

    // Push events give instant Strava runs as soon as an activity is uploaded.
    // Best effort: without a public HTTPS callback or verify token, the
    // scheduled check still covers Strava.
    let webhook: StravaWebhookStatus | null = null;
    if (identity.stravaAthleteId && hasEnabledActivityRule(rules)) {
      const setup = await ensureStravaWebhookSubscription(request).catch(
        () => null,
      );
      webhook = setup
        ? stravaWebhookStatusFromSetup(setup)
        : { active: false, reason: "create_failed" };
    }

    return noStoreJson({
      ok: true,
      configured: true,
      active: true,
      state: saved.state,
      updatedAt: saved.updatedAt,
      webhook,
    });
  } catch (error) {
    return storeFailure(error);
  }
}

/** Stop background automation for this athlete and delete the stored row. */
export async function DELETE(request: NextRequest) {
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
  const identity = identityFor(session);
  if (isAutomationStoreConfigured()) {
    await forgetStoredAutomation(identity);
  }
  return noStoreJson(inactive(isAutomationStoreConfigured()));
}
