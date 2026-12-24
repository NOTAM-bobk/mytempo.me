import { NextResponse, type NextRequest } from "next/server";
import { persistConnectionKeys } from "@/lib/account/connections";
import { validateAiConnection } from "@/lib/ai/config";
import { forgetStoredAutomation } from "@/lib/automation-server";
import { aiConnectFailure } from "@/lib/ai/errors";
import { garminConnectFailure } from "@/lib/garmin/errors";
import { validateGarminConnection } from "@/lib/garmin/server";
import { garminMcpConnectFailure } from "@/lib/garmin-mcp/errors";
import { validateGarminMcpConnection } from "@/lib/garmin-mcp/validate";
import { addDays } from "@/lib/date-keys";
import { jsonError } from "@/lib/http";
import { dateKeyInTimeZone, googleOwnerKey } from "@/lib/google/calendar";
import { deleteOwnerTrainingCopies } from "@/lib/google/server";
import {
  ensureGoogleAccessToken,
  getGoogleCalendarId,
} from "@/lib/google/session";
import { normalizeGoogleTimeZone } from "@/lib/google/shared";
import { clearGoogleSyncState } from "@/lib/google/sync-store";
import { revokeGoogleToken } from "@/lib/google/tokens";
import { connectFailure } from "@/lib/intervals/errors";
import { validateAthleteConnection } from "@/lib/intervals/server";
import { providersFromSession } from "@/lib/providers";
import { todoistConnectFailure } from "@/lib/todoist/errors";
import { validateTodoistConnection } from "@/lib/todoist/server";
import { connectRateLimiter } from "@/lib/security/rate-limit";
import { isSameOriginRequest } from "@/lib/security/same-origin";
import { readSessionFromCookies } from "@/lib/session-server";
import {
  SESSION_COOKIE_NAME,
  clearSessionCookieOptions,
  createSessionToken,
  sessionCookieOptions,
  sessionCredentials,
  type SessionInput,
} from "@/lib/session";
import {
  addConnectionSchema,
  removeConnectionSchema,
} from "@/lib/validation";

const MAX_BODY_LENGTH = 4_096;

type BodyResult =
  | { ok: true; body: unknown }
  | { ok: false; response: NextResponse };

async function readJsonBody(request: NextRequest): Promise<BodyResult> {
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
  let rawBody: string;
  try {
    rawBody = await request.text();
  } catch {
    return {
      ok: false,
      response: jsonError(400, "validation_error", "Could not read the request."),
    };
  }
  if (rawBody.length > MAX_BODY_LENGTH) {
    return {
      ok: false,
      response: jsonError(413, "validation_error", "The request is too large."),
    };
  }
  try {
    return { ok: true, body: JSON.parse(rawBody) as unknown };
  } catch {
    return {
      ok: false,
      response: jsonError(400, "validation_error", "Send a valid JSON body."),
    };
  }
}

export async function POST(request: NextRequest) {
  if (!isSameOriginRequest(request)) {
    return jsonError(403, "forbidden", "This request came from another site.");
  }
  const parsedBody = await readJsonBody(request);
  if (!parsedBody.ok) return parsedBody.response;

  const parsed = addConnectionSchema.safeParse(parsedBody.body);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    const field = typeof issue?.path[0] === "string" ? issue.path[0] : undefined;
    return jsonError(
      400,
      "validation_error",
      issue?.message ?? "Check the form and try again.",
      field ? { field } : undefined,
    );
  }

  const session = await readSessionFromCookies();
  if (!session) {
    return jsonError(401, "reauth_required", "Connect an account to continue.");
  }
  if (session.demo || !session.account) {
    return jsonError(
      403,
      "account_required",
      "Create a zone2 account to connect a wearable.",
    );
  }

  const limit = connectRateLimiter.check(`add:${session.sid}`);
  if (!limit.allowed) {
    return jsonError(
      429,
      "rate_limited",
      "Too many connection attempts. Wait a few minutes, then try again.",
      { headers: { "Retry-After": String(limit.retryAfterSeconds) } },
    );
  }

  const nextCredentials: SessionInput = sessionCredentials(session);
  if (parsed.data.provider === "intervals") {
    try {
      await validateAthleteConnection(
        parsed.data.apiKey,
        parsed.data.athleteId,
      );
    } catch (error) {
      const failure = connectFailure(error);
      return jsonError(failure.status, failure.code, failure.message, {
        field: failure.field,
        headers:
          failure.code === "rate_limited" ? { "Retry-After": "60" } : undefined,
      });
    }
    nextCredentials.apiKey = parsed.data.apiKey;
    nextCredentials.athleteId = parsed.data.athleteId;
  } else if (parsed.data.provider === "garmin") {
    try {
      await validateGarminConnection(parsed.data.garminApiKey);
    } catch (error) {
      const failure = garminConnectFailure(error);
      return jsonError(failure.status, failure.code, failure.message, {
        field: failure.field,
        headers:
          failure.code === "rate_limited" ? { "Retry-After": "60" } : undefined,
      });
    }
    nextCredentials.garminApiKey = parsed.data.garminApiKey;
  } else if (parsed.data.provider === "garminMcp") {
    try {
      await validateGarminMcpConnection({
        url: parsed.data.url,
        token: parsed.data.token,
      });
    } catch (error) {
      const failure = garminMcpConnectFailure(error);
      return jsonError(failure.status, failure.code, failure.message, {
        field: failure.field,
        headers:
          failure.retryAfterSeconds !== undefined
            ? { "Retry-After": String(failure.retryAfterSeconds) }
            : undefined,
      });
    }
    nextCredentials.garminMcpUrl = parsed.data.url;
    if (parsed.data.token) nextCredentials.garminMcpToken = parsed.data.token;
    else delete nextCredentials.garminMcpToken;
  } else if (parsed.data.provider === "todoist") {
    try {
      await validateTodoistConnection(parsed.data.apiKey);
    } catch (error) {
      const failure = todoistConnectFailure(error);
      return jsonError(failure.status, failure.code, failure.message, {
        field: failure.field,
        headers:
          failure.retryAfterSeconds !== undefined
            ? { "Retry-After": String(failure.retryAfterSeconds) }
            : undefined,
      });
    }
    nextCredentials.todoistApiKey = parsed.data.apiKey;
  } else {
    let validated: { baseUrl: string; model: string };
    try {
      validated = await validateAiConnection({
        apiKey: parsed.data.apiKey,
        baseUrl: parsed.data.baseUrl,
        model: parsed.data.model,
      });
    } catch (error) {
      const failure = aiConnectFailure(error);
      return jsonError(failure.status, failure.code, failure.message, {
        field: failure.field,
        headers:
          failure.retryAfterSeconds !== undefined
            ? { "Retry-After": String(failure.retryAfterSeconds) }
            : undefined,
      });
    }
    nextCredentials.aiApiKey = parsed.data.apiKey;
    if (parsed.data.baseUrl) nextCredentials.aiBaseUrl = validated.baseUrl;
    else delete nextCredentials.aiBaseUrl;
    if (parsed.data.model) nextCredentials.aiModel = parsed.data.model;
    else delete nextCredentials.aiModel;
  }

  // Account storage is the default. A person who chose this-device-only
  // storage keeps new keys in the encrypted cookie only.
  const keyStorage = await persistConnectionKeys(session, nextCredentials);
  const providers = providersFromSession(nextCredentials);
  try {
    const token = await createSessionToken(nextCredentials);
    const response = NextResponse.json({ ok: true, providers, keyStorage });
    response.headers.set("Cache-Control", "no-store");
    response.cookies.set(SESSION_COOKIE_NAME, token, sessionCookieOptions());
    return response;
  } catch (error) {
    const failure = connectFailure(error);
    return jsonError(failure.status, failure.code, failure.message);
  }
}

export async function DELETE(request: NextRequest) {
  if (!isSameOriginRequest(request)) {
    return jsonError(403, "forbidden", "This request came from another site.");
  }
  const parsedBody = await readJsonBody(request);
  if (!parsedBody.ok) return parsedBody.response;

  const parsed = removeConnectionSchema.safeParse(parsedBody.body);
  if (!parsed.success) {
    return jsonError(400, "validation_error", "Choose an account to remove.");
  }

  const session = await readSessionFromCookies();
  if (!session) {
    return jsonError(401, "reauth_required", "Connect an account to continue.");
  }
  if (session.demo || !session.account) {
    return jsonError(
      403,
      "account_required",
      "Sign in to your zone2 account to manage connections.",
    );
  }

  // Google Calendar: optionally remove planned training copies this account
  // added before the Google grant is revoked.
  let googleCleanup: { deletedCopies: number; deleteFailed: boolean } | null =
    null;
  const googleRevokeToken =
    parsed.data.provider === "googleTasks"
      ? (session.googleTasksRefreshToken ?? null)
      : parsed.data.provider === "googleCalendar"
        ? (session.googleCalendarRefreshToken ?? null)
        : null;
  if (parsed.data.provider === "googleCalendar") {
    let deletedCopies = 0;
    let deleteFailed = false;
    if (parsed.data.deleteGoogleCopies === true) {
      try {
        const { accessToken } = await ensureGoogleAccessToken(
          session,
          "calendar",
        );
        const owner = await googleOwnerKey(session.account.id);
        const timeZone =
          normalizeGoogleTimeZone(session.googleTimeZone) ?? "UTC";
        const today = dateKeyInTimeZone(Date.now(), timeZone);
        const cleanup = await deleteOwnerTrainingCopies(accessToken, {
          calendarId: getGoogleCalendarId(session),
          owner,
          range: { from: addDays(today, -7), to: addDays(today, 180) },
        });
        deletedCopies = cleanup.deleted;
        deleteFailed = cleanup.failed || cleanup.remaining > 0;
      } catch {
        deleteFailed = true;
      }
    }
    googleCleanup = { deletedCopies, deleteFailed };
  }

  // Removing a provider stops its background automations too.
  if (parsed.data.provider === "strava") {
    await forgetStoredAutomation({ stravaAthleteId: session.stravaAthleteId });
  } else if (parsed.data.provider === "intervals") {
    await forgetStoredAutomation({ intervalsAthleteId: session.athleteId });
  }

  const nextCredentials: SessionInput = sessionCredentials(session);
  if (parsed.data.provider === "intervals") {
    delete nextCredentials.apiKey;
    delete nextCredentials.athleteId;
  } else if (parsed.data.provider === "garmin") {
    delete nextCredentials.garminApiKey;
  } else if (parsed.data.provider === "strava") {
    delete nextCredentials.stravaAccessToken;
    delete nextCredentials.stravaRefreshToken;
    delete nextCredentials.stravaExpiresAt;
    delete nextCredentials.stravaAthleteId;
    delete nextCredentials.stravaAthleteName;
    delete nextCredentials.stravaConnectedAt;
    delete nextCredentials.stravaScope;
  } else if (parsed.data.provider === "garminMcp") {
    delete nextCredentials.garminMcpUrl;
    delete nextCredentials.garminMcpToken;
  } else if (parsed.data.provider === "todoist") {
    delete nextCredentials.todoistApiKey;
  } else if (parsed.data.provider === "googleTasks") {
    delete nextCredentials.googleTasksAccessToken;
    delete nextCredentials.googleTasksRefreshToken;
    delete nextCredentials.googleTasksExpiresAt;
    delete nextCredentials.googleTasksConnectedAt;
    delete nextCredentials.googleTaskListId;
  } else if (parsed.data.provider === "googleCalendar") {
    delete nextCredentials.googleCalendarAccessToken;
    delete nextCredentials.googleCalendarRefreshToken;
    delete nextCredentials.googleCalendarExpiresAt;
    delete nextCredentials.googleCalendarConnectedAt;
    delete nextCredentials.googleCalendarId;
    delete nextCredentials.googleTimeZone;
  } else {
    delete nextCredentials.aiApiKey;
    delete nextCredentials.aiBaseUrl;
    delete nextCredentials.aiModel;
  }
  // Keep the account's saved keys in step with the removal.
  const keyStorage = await persistConnectionKeys(session, nextCredentials);
  const providers = providersFromSession(nextCredentials);

  if (parsed.data.provider === "googleCalendar") {
    await clearGoogleSyncState(session.account.id).catch(() => undefined);
  }
  if (googleRevokeToken) {
    // Best effort: Google may already have revoked the grant.
    await revokeGoogleToken(googleRevokeToken).catch(() => false);
  }

  if (
    !providers.intervals &&
    !providers.garmin &&
    !providers.strava &&
    !providers.todoist &&
    !providers.googleTasks &&
    !providers.googleCalendar &&
    !session.account
  ) {
    const response = NextResponse.json({
      ok: true,
      providers,
      ...(googleCleanup ? { googleCleanup } : {}),
    });
    response.headers.set("Cache-Control", "no-store");
    response.cookies.set(SESSION_COOKIE_NAME, "", clearSessionCookieOptions());
    return response;
  }

  try {
    // Account sessions stay signed in after their last wearable is removed.
    const token = await createSessionToken(nextCredentials);
    const response = NextResponse.json({
      ok: true,
      providers,
      keyStorage,
      ...(googleCleanup ? { googleCleanup } : {}),
    });
    response.headers.set("Cache-Control", "no-store");
    response.cookies.set(SESSION_COOKIE_NAME, token, sessionCookieOptions());
    return response;
  } catch (error) {
    const failure = connectFailure(error);
    return jsonError(failure.status, failure.code, failure.message);
  }
}
