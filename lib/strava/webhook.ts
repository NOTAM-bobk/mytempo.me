import { getStravaConfig } from "@/lib/strava/config";
import { resolveStravaRedirectUri } from "@/lib/strava/config";
import {
  fetchStravaActivity,
  StravaRequestError,
} from "@/lib/strava/server";
import {
  ensureStravaAccessToken,
  hasStravaAccount,
} from "@/lib/strava/session";
import { readSessionToken } from "@/lib/session";
import { findAutomationAccount } from "@/lib/automation-store";
import { processStravaActivities } from "@/lib/automation-engine";
import {
  forgetStoredAutomation,
  persistRunOutcome,
} from "@/lib/automation-server";

/**
 * Strava push subscriptions (webhooks). A subscription is app-wide, so one
 * subscription sends every connected athlete's activity events to this app.
 * Creating it needs a public HTTPS callback URL and a verify token; Strava
 * calls GET /api/strava/webhook during creation to check the token.
 */

const PUSH_SUBSCRIPTIONS_URL = "https://www.strava.com/api/v3/push_subscriptions";
const WEBHOOK_PATH = "/api/strava/webhook";
const PUSH_TIMEOUT_MS = 10_000;

export function stravaWebhookVerifyToken(): string | null {
  const token = process.env.STRAVA_WEBHOOK_VERIFY_TOKEN?.trim() ?? "";
  return token.length >= 8 ? token : null;
}

/** Public HTTPS URL Strava should call, derived from the OAuth callback host. */
export function resolveStravaWebhookUrl(request: Request): string | null {
  const config = getStravaConfig();
  if (!config) return null;
  const redirectUri = resolveStravaRedirectUri(request, config);
  if (!redirectUri) return null;
  let url: URL;
  try {
    url = new URL(redirectUri);
  } catch {
    return null;
  }
  if (url.protocol !== "https:") return null;
  url.pathname = WEBHOOK_PATH;
  url.search = "";
  url.hash = "";
  return url.toString();
}

async function stravaPushRequest(
  url: string,
  init: RequestInit,
): Promise<{ ok: boolean; status: number; body: unknown }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), PUSH_TIMEOUT_MS);
  try {
    const response = await fetch(url, {
      ...init,
      cache: "no-store",
      redirect: "manual",
      signal: controller.signal,
    });
    const text = await response.text().catch(() => "");
    let body: unknown = null;
    if (text) {
      try {
        body = JSON.parse(text);
      } catch {
        body = null;
      }
    }
    return {
      ok: response.ok && response.status < 300,
      status: response.status,
      body,
    };
  } catch {
    return { ok: false, status: 0, body: null };
  } finally {
    clearTimeout(timer);
  }
}

export type WebhookSetupResult =
  | { ok: true; status: "created" | "exists" }
  | { ok: false; reason: string };

/** Status shown in the app for upload-triggered Strava automation. */
export type StravaWebhookStatus = {
  active: boolean;
  reason: string | null;
};

export function stravaWebhookStatusFromSetup(
  result: WebhookSetupResult,
): StravaWebhookStatus {
  return result.ok
    ? { active: true, reason: null }
    : { active: false, reason: result.reason };
}

type StravaPushSubscription = { id?: unknown; callback_url?: unknown };

async function listStravaPushSubscriptions(config: {
  clientId: string;
  clientSecret: string;
}): Promise<
  | { ok: true; existing: StravaPushSubscription[] }
  | { ok: false; reason: string }
> {
  const listUrl = new URL(PUSH_SUBSCRIPTIONS_URL);
  listUrl.searchParams.set("client_id", config.clientId);
  listUrl.searchParams.set("client_secret", config.clientSecret);
  const list = await stravaPushRequest(listUrl.toString(), { method: "GET" });
  if (!list.ok) return { ok: false, reason: "list_failed" };
  const existing = Array.isArray(list.body)
    ? (list.body as StravaPushSubscription[])
    : [];
  return { ok: true, existing };
}

function hasSubscriptionForUrl(
  existing: readonly StravaPushSubscription[],
  callbackUrl: string,
): boolean {
  return existing.some(
    (item) =>
      typeof item?.callback_url === "string" &&
      item.callback_url.replace(/\/+$/, "") === callbackUrl,
  );
}

/**
 * Read-only check for the push subscription that points at this host. Strava
 * allows one subscription per API application, so this also reports when
 * another host holds it. It never creates a subscription.
 */
export async function checkStravaWebhookSubscription(
  request: Request,
): Promise<WebhookSetupResult> {
  const config = getStravaConfig();
  if (!config) return { ok: false, reason: "strava_not_configured" };
  const verifyToken = stravaWebhookVerifyToken();
  if (!verifyToken) return { ok: false, reason: "no_verify_token" };
  const callbackUrl = resolveStravaWebhookUrl(request);
  if (!callbackUrl) return { ok: false, reason: "no_https_callback" };
  const list = await listStravaPushSubscriptions(config);
  if (!list.ok) return list;
  if (hasSubscriptionForUrl(list.existing, callbackUrl)) {
    return { ok: true, status: "exists" };
  }
  if (list.existing.length > 0) {
    return { ok: false, reason: "other_subscription" };
  }
  return { ok: false, reason: "not_subscribed" };
}

/**
 * Make sure this deployment has a Strava push subscription. Safe to call
 * after every rule save: it does nothing when the subscription already points
 * at this host. A subscription that points at another host is left alone,
 * because Strava allows only one per API application.
 */
export async function ensureStravaWebhookSubscription(
  request: Request,
): Promise<WebhookSetupResult> {
  const config = getStravaConfig();
  if (!config) return { ok: false, reason: "strava_not_configured" };
  const verifyToken = stravaWebhookVerifyToken();
  if (!verifyToken) return { ok: false, reason: "no_verify_token" };
  const callbackUrl = resolveStravaWebhookUrl(request);
  if (!callbackUrl) return { ok: false, reason: "no_https_callback" };

  const list = await listStravaPushSubscriptions(config);
  if (!list.ok) return list;
  if (hasSubscriptionForUrl(list.existing, callbackUrl)) {
    return { ok: true, status: "exists" };
  }
  if (list.existing.length > 0) {
    return { ok: false, reason: "other_subscription" };
  }

  const form = new URLSearchParams();
  form.set("client_id", config.clientId);
  form.set("client_secret", config.clientSecret);
  form.set("callback_url", callbackUrl);
  form.set("verify_token", verifyToken);
  const created = await stravaPushRequest(PUSH_SUBSCRIPTIONS_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
      Accept: "application/json",
    },
    body: form.toString(),
  });
  if (created.ok) return { ok: true, status: "created" };
  // 409/422 means another instance created or verified it at the same time.
  if (created.status === 409 || created.status === 422) {
    return { ok: true, status: "exists" };
  }
  return { ok: false, reason: "create_failed" };
}

export type StravaWebhookEvent = {
  objectType: "activity";
  aspectType: "create" | "update";
  objectId: string;
  ownerId: string;
};

export function parseStravaWebhookEvent(
  raw: unknown,
): StravaWebhookEvent | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const record = raw as Record<string, unknown>;
  if (record.object_type !== "activity") return null;
  if (record.aspect_type !== "create" && record.aspect_type !== "update") {
    return null;
  }
  const objectId =
    typeof record.object_id === "number" && Number.isSafeInteger(record.object_id)
      ? String(record.object_id)
      : typeof record.object_id === "string"
        ? record.object_id.trim()
        : "";
  const ownerId =
    typeof record.owner_id === "number" && Number.isSafeInteger(record.owner_id)
      ? String(record.owner_id)
      : typeof record.owner_id === "string"
        ? record.owner_id.trim()
        : "";
  if (!/^\d{1,20}$/.test(objectId) || !/^\d{1,20}$/.test(ownerId)) return null;
  return {
    objectType: "activity",
    aspectType: record.aspect_type,
    objectId,
    ownerId,
  };
}

/**
 * Run the stored athlete's rules for one Strava webhook event. A new upload
 * runs matching rules right away (`force` skips the rule activation check,
 * because the upload time is after the rule was saved). Edit events only
 * touch activities that started after the rule was saved.
 */
export async function processStravaWebhookEvent(
  event: StravaWebhookEvent,
): Promise<{ ran: boolean; updated: number }> {
  const account = await findAutomationAccount({
    stravaAthleteId: event.ownerId,
  });
  if (!account) return { ran: false, updated: 0 };

  const session = await readSessionToken(account.sessionToken);
  if (
    !session ||
    !hasStravaAccount(session) ||
    session.stravaAthleteId !== event.ownerId
  ) {
    await forgetStoredAutomation({ stravaAthleteId: event.ownerId });
    return { ran: false, updated: 0 };
  }

  try {
    const { accessToken, refreshed } = await ensureStravaAccessToken(session);
    const activeSession = refreshed
      ? {
          ...session,
          stravaAccessToken: refreshed.accessToken,
          stravaRefreshToken: refreshed.refreshToken,
          stravaExpiresAt: refreshed.expiresAt,
        }
      : session;
    const activity = await fetchStravaActivity(accessToken, event.objectId);
    const outcome = await processStravaActivities({
      session: activeSession,
      rules: account.rules,
      units: account.units,
      state: account.state,
      activities: [activity],
      force: event.aspectType === "create",
    });
    await persistRunOutcome(account, outcome.session, { state: outcome.state });
    return {
      ran: true,
      updated: outcome.results.filter((item) => item.status === "updated").length,
    };
  } catch (error) {
    if (error instanceof StravaRequestError) {
      if (error.kind === "unauthorized") {
        await persistRunOutcome(account, session, {
          dropProviders: ["strava"],
        }).catch(() => undefined);
      }
      return { ran: false, updated: 0 };
    }
    return { ran: false, updated: 0 };
  }
}
