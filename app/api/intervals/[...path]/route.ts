import { NextResponse, type NextRequest } from "next/server";
import type { ZodError } from "zod";
import {
  deleteAccountEvent,
  getActivityMeta,
  listAccountEvents,
  saveAccountEvent,
  saveActivityMeta,
} from "@/lib/account/supabase";
import { buildActivityFileCurves } from "@/lib/activity-files/curves";
import { ActivityStoreError } from "@/lib/activity-files/db";
import { ActivityStorageError } from "@/lib/activity-files/object-storage";
import { isValidActivityId } from "@/lib/activity-id";
import {
  activityEditSchema,
  normalizeActivityDescription,
} from "@/lib/activity-notes";
import { combineCurveSets } from "@/lib/curves";
import { buildDemoProxyPayload, demoTodayKey } from "@/lib/demo/data";
import { garminProxyFailure } from "@/lib/garmin/errors";
import { buildGarminProxyPayload } from "@/lib/garmin/proxy";
import { jsonError } from "@/lib/http";
import type {
  AthleteCurve,
  CalendarEventSummary,
} from "@/lib/intervals/types";
import { proxyFailure } from "@/lib/intervals/errors";
import {
  clearIntervalsSessionCache,
  intervalsCacheKey,
  intervalsCacheTtlMs,
  intervalsResponseCache,
  isServerCacheEnabled,
  wantsFreshData,
} from "@/lib/intervals/cache";
import {
  resolveEventMutationTarget,
  resolveProxyTarget,
  type ProxyTarget,
} from "@/lib/intervals/proxy-policy";
import {
  toPublicActivities,
  toPublicActivityDetail,
  toPublicActivityStreams,
  toPublicActivityZoneSummaries,
  toPublicAthlete,
  toPublicAthleteCurves,
  toPublicEvent,
  toPublicEvents,
  toPublicIntervals,
  toPublicSportSettings,
  toPublicWellness,
  toPublicWellnessList,
} from "@/lib/intervals/sanitize";
import {
  ACTIVITY_UPLOAD_MAX_BYTES,
  ACTIVITY_UPLOAD_MAX_LABEL,
  manualActivityWriteSchema,
  toUpstreamManualActivityPayload,
  validateActivityUploadFile,
} from "@/lib/activity-upload";
import {
  IntervalsRequestError,
  intervalsGet,
  intervalsUpload,
  intervalsWrite,
} from "@/lib/intervals/server";
import {
  eventRescheduleSchema,
  eventWriteSchema,
  toUpstreamEventPayload,
  toUpstreamReschedulePayload,
  type EventRescheduleInput,
  type EventWriteInput,
} from "@/lib/planning";
import {
  eventWriteRateLimiter,
  proxyRateLimiter,
} from "@/lib/security/rate-limit";
import { isSameOriginRequest } from "@/lib/security/same-origin";
import {
  SESSION_COOKIE_NAME,
  clearSessionCookieOptions,
  readSessionToken,
  type SessionPayload,
} from "@/lib/session";

/** Garmin-only reads pace requests about one second apart, so curves can need several seconds. */
export const maxDuration = 60;

type RouteContext = {
  params: Promise<{ path: string[] }>;
};

type RouteSession = SessionPayload & {
  apiKey: string;
  athleteId: string;
  /**
   * Set when intervals.icu is not connected but Garmin is. Reads are then
   * answered from Garmin and calendar events are kept in the account.
   */
  garminOnly?: boolean;
  /**
   * Set when neither intervals.icu nor Garmin is connected. Only curves built
   * from the account's uploaded activity files are answered.
   */
  filesOnly?: boolean;
};

type AuthResult =
  | { ok: true; session: RouteSession }
  | { ok: false; response: NextResponse };

const MAX_WRITE_BODY_LENGTH = 16_384;
/** Multipart overhead on top of the largest accepted activity file. */
const MAX_UPLOAD_BODY_LENGTH = ACTIVITY_UPLOAD_MAX_BYTES + 64 * 1024;

async function authenticate(request: NextRequest): Promise<AuthResult> {
  let session: SessionPayload | null;

  try {
    const token = request.cookies.get(SESSION_COOKIE_NAME)?.value;
    session = await readSessionToken(token);
  } catch (error) {
    const failure = proxyFailure(error);
    return {
      ok: false,
      response: jsonError(failure.status, failure.code, failure.message),
    };
  }

  if (!session) {
    return {
      ok: false,
      response: jsonError(
        401,
        "reauth_required",
        "Connect your intervals.icu account to continue.",
      ),
    };
  }

  // Demo sessions never reach upstream. The placeholder credentials only keep
  // the route types simple; every handler checks `session.demo` first.
  if (session.demo) {
    return {
      ok: true,
      session: { ...session, apiKey: "demo-mode", athleteId: "i0" },
    };
  }

  if ((!session.apiKey || !session.athleteId) && session.garminApiKey) {
    return {
      ok: true,
      session: {
        ...session,
        apiKey: "",
        athleteId: "garmin",
        garminOnly: true,
      },
    };
  }

  // Signed-in accounts without a data connection can still build curves from
  // their uploaded activity files.
  if ((!session.apiKey || !session.athleteId) && session.account) {
    return {
      ok: true,
      session: {
        ...session,
        apiKey: "",
        athleteId: "files",
        filesOnly: true,
      },
    };
  }

  if (!session.apiKey || !session.athleteId) {
    return {
      ok: false,
      response: jsonError(
        409,
        "intervals_not_connected",
        "Connect intervals.icu to use this page.",
      ),
    };
  }

  return { ok: true, session: session as RouteSession };
}

function proxyErrorResponse(error: unknown): NextResponse {
  const failure = proxyFailure(error);
  const response = jsonError(failure.status, failure.code, failure.message, {
    headers:
      failure.code === "rate_limited" ? { "Retry-After": "60" } : undefined,
  });
  if (failure.clearSession) {
    response.cookies.set(
      SESSION_COOKIE_NAME,
      "",
      clearSessionCookieOptions(),
    );
  }
  return response;
}

function rateLimitResponse(retryAfterSeconds: number): NextResponse {
  return jsonError(
    429,
    "rate_limited",
    "Too many requests. Wait a few seconds, then try again.",
    { headers: { "Retry-After": String(retryAfterSeconds) } },
  );
}

function demoReadOnlyResponse(): NextResponse {
  return jsonError(
    403,
    "demo_read_only",
    "Demo mode is read-only. Connect your account to make changes.",
  );
}

function garminUploadResponse(): NextResponse {
  return jsonError(
    409,
    "intervals_not_connected",
    "Garmin adds activities from your watch automatically. Connect intervals.icu to upload or add activities by hand.",
  );
}

function validationFailure(error: ZodError): NextResponse {
  const issue = error.issues[0];
  const field = typeof issue?.path[0] === "string" ? issue.path[0] : undefined;
  return jsonError(
    400,
    "validation_error",
    issue?.message ?? "Check the event details and try again.",
    field ? { field } : undefined,
  );
}

type JsonBodyResult =
  | { ok: true; body: unknown }
  | { ok: false; response: NextResponse };

async function readJsonBody(request: NextRequest): Promise<JsonBodyResult> {
  const contentType = request.headers.get("content-type")?.toLowerCase() ?? "";
  if (!contentType.startsWith("application/json")) {
    return {
      ok: false,
      response: jsonError(415, "validation_error", "Send this request as JSON."),
    };
  }

  const declaredLength = Number(request.headers.get("content-length") ?? "0");
  if (
    Number.isFinite(declaredLength) &&
    declaredLength > MAX_WRITE_BODY_LENGTH
  ) {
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
  if (rawBody.length > MAX_WRITE_BODY_LENGTH) {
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
      response: jsonError(
        400,
        "validation_error",
        "Send a valid JSON body.",
      ),
    };
  }
}

function noStoreJson(payload: unknown): NextResponse {
  const response = NextResponse.json(payload);
  response.headers.set("Cache-Control", "no-store");
  response.headers.set("Vary", "Cookie");
  return response;
}

type CurveRequest = { kind: "power" | "pace"; specs: string[] };

function curveRequest(target: ProxyTarget): CurveRequest | null {
  if (target.resource !== "athleteCurves") return null;
  const kind = target.curveKind;
  const specs = (target.query?.curves ?? "").split(",").filter(Boolean);
  if ((kind !== "power" && kind !== "pace") || specs.length === 0) {
    return null;
  }
  return { kind, specs };
}

/** Curves from the account's uploaded activity files, if the account has any. */
async function uploadedFileCurves(
  accountId: string | undefined,
  curve: CurveRequest | null,
  signal?: AbortSignal,
): Promise<AthleteCurve[]> {
  if (!accountId || !curve) return [];
  return buildActivityFileCurves({
    accountId,
    kind: curve.kind,
    specs: curve.specs,
    signal,
  });
}

function garminErrorResponse(error: unknown): NextResponse {
  const failure = garminProxyFailure(error);
  return jsonError(failure.status, failure.code, failure.message, {
    headers: failure.retryAfterSeconds
      ? { "Retry-After": String(failure.retryAfterSeconds) }
      : undefined,
  });
}

async function garminRead(
  request: NextRequest,
  session: RouteSession,
  target: NonNullable<ReturnType<typeof resolveProxyTarget>>,
  path: string[],
): Promise<NextResponse> {
  const garminApiKey = session.garminApiKey;
  if (!garminApiKey) {
    return jsonError(409, "intervals_not_connected", "Connect a data source to use this page.");
  }
  const account = session.account;
  const load = () =>
    buildGarminProxyPayload(
      target,
      path,
      {
        apiKey: garminApiKey,
        accountName: account?.displayName ?? null,
        loadAccountEvents: account
          ? () => listAccountEvents(account.id, 1_000)
          : undefined,
      },
      { signal: request.signal },
    );
  try {
    // Saved account events change on every edit, so they are never cached.
    const cacheable = isServerCacheEnabled() && target.resource !== "events";
    const payload = (cacheable
      ? await intervalsResponseCache.getOrLoad(
          intervalsCacheKey(session.sid, `garmin:${path.join("/")}`, target.query),
          intervalsCacheTtlMs(target.resource),
          load,
          { bypass: wantsFreshData(request) },
        )
      : await load()) as Record<string, unknown> | null;
    if (!payload) {
      return jsonError(404, "not_found", "Garmin has no data for this item.");
    }
    // Name and description edits on Garmin activities live in the account.
    if (target.resource === "activityDetail" && session.account) {
      const meta = await getActivityMeta(
        session.account.id,
        path[1] ?? "",
      ).catch(() => null);
      const activity = (
        payload as { activity?: Record<string, unknown> }
      ).activity;
      if (meta && activity) {
        if (meta.title !== null) activity.name = meta.title;
        if (meta.description !== null) {
          activity.description = meta.description;
        }
      }
    }
    // Uploaded activity files add their best efforts to the Garmin curve.
    // Merge after the cache read so a new upload shows up at once and the
    // cached Garmin payload is never changed in place.
    let responsePayload: Record<string, unknown> = payload;
    const curve = curveRequest(target);
    if (curve && session.account) {
      try {
        const fileCurves = await uploadedFileCurves(
          session.account.id,
          curve,
          request.signal,
        );
        if (fileCurves.length > 0) {
          const existing = Array.isArray(payload.curves)
            ? (payload.curves as AthleteCurve[])
            : [];
          responsePayload = {
            ...payload,
            curves: combineCurveSets(curve.kind, existing, fileCurves),
          };
        }
      } catch {
        // Uploaded file curves are optional; the Garmin curve still returns.
      }
    }
    const response = NextResponse.json(responsePayload);
    response.headers.set(
      "Cache-Control",
      target.resource === "events"
        ? "no-store"
        : "private, max-age=60, stale-while-revalidate=300",
    );
    response.headers.set("Vary", "Cookie");
    return response;
  } catch (error) {
    return garminErrorResponse(error);
  }
}

/** Calendar events for Garmin-only sessions live in the signed-in account. */
async function handleAccountEventMutation(
  session: RouteSession,
  target: NonNullable<ReturnType<typeof resolveEventMutationTarget>>,
  input:
    | { kind: "full"; data: EventWriteInput }
    | { kind: "reschedule"; data: EventRescheduleInput }
    | null,
): Promise<NextResponse> {
  const account = session.account;
  if (!account) {
    return jsonError(
      409,
      "intervals_not_connected",
      "Sign in to a zone2 account to save calendar events, or connect intervals.icu.",
    );
  }
  try {
    if (target.method === "DELETE") {
      if (target.eventId) await deleteAccountEvent(account.id, target.eventId);
      return noStoreJson({ ok: true });
    }
    if (!input) throw new IntervalsRequestError("invalid_response");

    let existing: CalendarEventSummary | null = null;
    if (target.eventId) {
      const events = await listAccountEvents(account.id, 1_000);
      existing = events.find((event) => event.id === target.eventId) ?? null;
      if (!existing) {
        return jsonError(404, "not_found", "This event no longer exists.");
      }
    }
    const id =
      target.eventId ??
      String(Date.now() * 100 + Math.floor(Math.random() * 100));
    const upstream =
      input.kind === "full"
        ? toUpstreamEventPayload(input.data, existing ? "update" : "create")
        : toUpstreamReschedulePayload(input.data);
    const base: Record<string, unknown> = existing
      ? {
          start_date_local: existing.startDateLocal,
          end_date_local: existing.endDateLocal,
          category: existing.category,
          type: existing.type,
          name: existing.name,
          description: existing.description,
          moving_time: existing.plannedTimeSeconds,
          distance: existing.plannedDistanceMeters,
          icu_training_load: existing.plannedLoad,
        }
      : {};
    const event = toPublicEvent({ ...base, ...upstream, id });
    if (!event) throw new IntervalsRequestError("invalid_response");
    await saveAccountEvent(account.id, event);
    return noStoreJson({ event });
  } catch (error) {
    return proxyErrorResponse(error);
  }
}

export async function GET(request: NextRequest, context: RouteContext) {
  const auth = await authenticate(request);
  if (!auth.ok) return auth.response;
  const { session } = auth;

  const limit = proxyRateLimiter.check(session.sid);
  if (!limit.allowed) return rateLimitResponse(limit.retryAfterSeconds);

  const { path } = await context.params;
  const target = resolveProxyTarget(
    request.method,
    path,
    session,
    request.nextUrl.searchParams,
  );
  if (!target) {
    return jsonError(404, "not_found", "This endpoint is not available.");
  }

  if (session.demo) {
    const payload = buildDemoProxyPayload(
      target,
      session.demoDate ?? demoTodayKey(),
    );
    if (!payload) {
      return jsonError(404, "not_found", "This endpoint is not available.");
    }
    return noStoreJson(payload);
  }

  if (session.filesOnly) {
    const curve = curveRequest(target);
    if (!curve || !session.account) {
      return jsonError(
        409,
        "intervals_not_connected",
        "Connect intervals.icu or Garmin to use this page.",
      );
    }
    try {
      const curves = await uploadedFileCurves(
        session.account.id,
        curve,
        request.signal,
      );
      const response = NextResponse.json({ curves });
      response.headers.set(
        "Cache-Control",
        "private, max-age=60, stale-while-revalidate=300",
      );
      response.headers.set("Vary", "Cookie");
      return response;
    } catch (error) {
      if (
        error instanceof ActivityStoreError ||
        error instanceof ActivityStorageError
      ) {
        return jsonError(error.status, error.code, error.message);
      }
      return jsonError(
        502,
        "storage_error",
        "Your uploaded activity files could not be read. Try again.",
      );
    }
  }

  if (session.garminOnly) {
    return garminRead(request, session, target, path);
  }

  try {
    const loadUpstream = () =>
      intervalsGet(target.upstreamPath, session.apiKey, {
        query: target.query,
      });
    let upstreamError: unknown = null;
    let raw: unknown = null;
    try {
      raw = isServerCacheEnabled()
        ? await intervalsResponseCache.getOrLoad(
            intervalsCacheKey(session.sid, target.upstreamPath, target.query),
            intervalsCacheTtlMs(target.resource),
            loadUpstream,
            { bypass: wantsFreshData(request) },
          )
        : await loadUpstream();
    } catch (error) {
      // Curves can also come from Garmin streams or uploaded activity files,
      // so an intervals.icu failure does not fail the request when either
      // source is available.
      if (
        target.resource !== "athleteCurves" ||
        (!session.garminApiKey && !session.account)
      ) {
        throw error;
      }
      upstreamError = error;
    }

    let payload: Record<string, unknown>;
    switch (target.resource) {
      case "athlete": {
        const athlete = toPublicAthlete(raw);
        if (!athlete) throw new IntervalsRequestError("invalid_response");
        payload = { athlete };
        break;
      }
      case "activities": {
        const activities = toPublicActivities(raw);
        if (!activities) throw new IntervalsRequestError("invalid_response");
        payload = { activities };
        break;
      }
      case "events": {
        const events = toPublicEvents(raw);
        if (!events) throw new IntervalsRequestError("invalid_response");
        payload = { events };
        break;
      }
      case "wellness": {
        const wellness = toPublicWellness(raw);
        if (raw !== null && !wellness) {
          throw new IntervalsRequestError("invalid_response");
        }
        payload = { wellness };
        break;
      }
      case "wellnessRange": {
        const wellness = toPublicWellnessList(raw);
        if (!wellness) throw new IntervalsRequestError("invalid_response");
        payload = { wellness };
        break;
      }
      case "activityZones": {
        const activities = toPublicActivityZoneSummaries(raw);
        if (!activities) throw new IntervalsRequestError("invalid_response");
        payload = { activities };
        break;
      }
      case "sportSettings": {
        const sportSettings = toPublicSportSettings(raw);
        if (!sportSettings) throw new IntervalsRequestError("invalid_response");
        payload = { sportSettings };
        break;
      }
      case "athleteCurves": {
        const curve = curveRequest(target);
        if (!curve) throw new IntervalsRequestError("invalid_response");
        const curveKind = curve.kind;
        let curves = upstreamError
          ? []
          : toPublicAthleteCurves(raw, curveKind);
        if (!curves) throw new IntervalsRequestError("invalid_response");
        // Garmin can compute the curve from its own streams. Use it when
        // intervals.icu has no curve for the period or cannot be reached.
        if (curves.length === 0 && session.garminApiKey) {
          try {
            const garmin = await buildGarminProxyPayload(
              target,
              path,
              { apiKey: session.garminApiKey },
              { signal: request.signal },
            );
            const computed = garmin?.curves;
            if (Array.isArray(computed) && computed.length > 0) {
              curves = computed as AthleteCurve[];
            }
          } catch {
            // Fall through to the intervals.icu result or error.
          }
        }
        // Uploaded activity files add their best efforts to the curve.
        if (session.account) {
          try {
            const fileCurves = await uploadedFileCurves(
              session.account.id,
              curve,
              request.signal,
            );
            curves = combineCurveSets(curveKind, curves, fileCurves);
          } catch {
            // Keep whatever intervals.icu or Garmin returned.
          }
        }
        if (curves.length === 0 && upstreamError) throw upstreamError;
        payload = { curves };
        break;
      }
      case "activitiesAround": {
        const activities = toPublicActivities(raw);
        if (!activities) throw new IntervalsRequestError("invalid_response");
        payload = { activities };
        break;
      }
      case "activityDetail": {
        // The route id was already validated by the proxy policy.
        const activity = toPublicActivityDetail(raw, path[1]);
        if (!activity) throw new IntervalsRequestError("invalid_response");
        payload = { activity };
        break;
      }
      case "activityIntervals": {
        const intervals = toPublicIntervals(raw);
        if (!intervals) throw new IntervalsRequestError("invalid_response");
        payload = { intervals };
        break;
      }
      case "activityStreams": {
        const streams = toPublicActivityStreams(raw);
        if (!streams) throw new IntervalsRequestError("invalid_response");
        payload = { streams };
        break;
      }
    }

    const response = NextResponse.json(payload);
    response.headers.set(
      "Cache-Control",
      "private, max-age=60, stale-while-revalidate=300",
    );
    response.headers.set("Vary", "Cookie");
    return response;
  } catch (error) {
    return proxyErrorResponse(error);
  }
}

async function handleEventMutation(
  request: NextRequest,
  context: RouteContext,
): Promise<NextResponse> {
  if (!isSameOriginRequest(request)) {
    return jsonError(403, "forbidden", "This request came from another site.");
  }

  const auth = await authenticate(request);
  if (!auth.ok) return auth.response;
  const { session } = auth;
  if (session.demo) return demoReadOnlyResponse();

  const readLimit = proxyRateLimiter.check(session.sid);
  if (!readLimit.allowed) return rateLimitResponse(readLimit.retryAfterSeconds);
  const writeLimit = eventWriteRateLimiter.check(session.sid);
  if (!writeLimit.allowed) {
    return rateLimitResponse(writeLimit.retryAfterSeconds);
  }

  const { path } = await context.params;
  const target = resolveEventMutationTarget(
    request.method,
    path,
    session,
    request.nextUrl.searchParams,
  );
  if (!target) {
    return jsonError(404, "not_found", "This endpoint is not available.");
  }

  let input:
    | { kind: "full"; data: EventWriteInput }
    | { kind: "reschedule"; data: EventRescheduleInput }
    | null = null;

  if (target.method === "POST" || target.method === "PUT") {
    const parsedBody = await readJsonBody(request);
    if (!parsedBody.ok) return parsedBody.response;
    const body = parsedBody.body;

    if (target.method === "POST") {
      const parsed = eventWriteSchema.safeParse(body);
      if (!parsed.success) return validationFailure(parsed.error);
      input = { kind: "full", data: parsed.data };
    } else {
      const isRecord =
        body !== null && typeof body === "object" && !Array.isArray(body);
      const rescheduleShape =
        isRecord &&
        Object.keys(body).every(
          (key) => key === "startDateLocal" || key === "endDateLocal",
        );
      if (rescheduleShape) {
        const parsed = eventRescheduleSchema.safeParse(body);
        if (!parsed.success) return validationFailure(parsed.error);
        input = { kind: "reschedule", data: parsed.data };
      } else {
        const parsed = eventWriteSchema.safeParse(body);
        if (!parsed.success) return validationFailure(parsed.error);
        input = { kind: "full", data: parsed.data };
      }
    }
  }

  if (session.garminOnly) {
    return handleAccountEventMutation(session, target, input);
  }

  try {
    if (target.method === "DELETE") {
      await intervalsWrite("DELETE", target.upstreamPath, session.apiKey, {
        signal: request.signal,
      });
      if (isServerCacheEnabled()) clearIntervalsSessionCache(session.sid);
      // Mirror the deletion to the account's saved calendar events.
      const eventId = path[3];
      if (session.account && eventId) {
        await deleteAccountEvent(session.account.id, eventId).catch(
          () => undefined,
        );
      }
      return noStoreJson({ ok: true });
    }

    if (!input) throw new IntervalsRequestError("invalid_response");
    const payload =
      input.kind === "full"
        ? toUpstreamEventPayload(
            input.data,
            target.method === "POST" ? "create" : "update",
          )
        : toUpstreamReschedulePayload(input.data);

    const raw = await intervalsWrite(
      target.method,
      target.upstreamPath,
      session.apiKey,
      {
        signal: request.signal,
        query: target.query,
        body: payload,
      },
    );
    const event = toPublicEvent(raw);
    if (!event) throw new IntervalsRequestError("invalid_response");
    if (isServerCacheEnabled()) clearIntervalsSessionCache(session.sid);
    // Keep a copy of every added or edited event in the signed-in account.
    if (session.account) {
      await saveAccountEvent(session.account.id, event).catch(() => undefined);
    }
    return noStoreJson({ event });
  } catch (error) {
    return proxyErrorResponse(error);
  }
}

type ActivityAuth = { session: RouteSession } | { response: NextResponse };

async function authorizeActivityWrite(
  request: NextRequest,
): Promise<ActivityAuth> {
  if (!isSameOriginRequest(request)) {
    return {
      response: jsonError(403, "forbidden", "This request came from another site."),
    };
  }

  const auth = await authenticate(request);
  if (!auth.ok) return { response: auth.response };
  const { session } = auth;

  const readLimit = proxyRateLimiter.check(session.sid);
  if (!readLimit.allowed) {
    return { response: rateLimitResponse(readLimit.retryAfterSeconds) };
  }
  const writeLimit = eventWriteRateLimiter.check(session.sid);
  if (!writeLimit.allowed) {
    return { response: rateLimitResponse(writeLimit.retryAfterSeconds) };
  }
  return { session };
}

function isUploadedFile(value: FormDataEntryValue | null): value is File {
  return (
    typeof value === "object" &&
    value !== null &&
    typeof (value as File).name === "string" &&
    typeof (value as File).size === "number" &&
    typeof (value as File).arrayBuffer === "function"
  );
}

function cleanUploadText(
  value: FormDataEntryValue | null,
  maxLength: number,
  label: string,
): { ok: true; value: string | null } | { ok: false; message: string } {
  if (value === null) return { ok: true, value: null };
  if (typeof value !== "string") {
    return { ok: false, message: `The ${label} field must be text.` };
  }
  const trimmed = value.trim();
  if (trimmed.length > maxLength) {
    return {
      ok: false,
      message: `Keep the ${label} to ${maxLength.toLocaleString("en-US")} characters or fewer.`,
    };
  }
  return { ok: true, value: trimmed.length > 0 ? trimmed : null };
}

/**
 * Read a multipart body with a hard byte cap, even when the request has no
 * Content-Length header. Returns null when the body is too large or invalid.
 */
async function readLimitedFormData(
  request: NextRequest,
  maxBytes: number,
): Promise<{ form: FormData } | { tooLarge: true } | null> {
  const contentType = request.headers.get("content-type");
  const body = request.body;
  if (!contentType || !body) return null;

  const reader = body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value) continue;
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel().catch(() => undefined);
        return { tooLarge: true };
      }
      chunks.push(value);
    }
  } catch {
    return null;
  }

  const merged = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  }

  try {
    const form = await new Response(merged, {
      headers: { "content-type": contentType },
    }).formData();
    return { form };
  } catch {
    return null;
  }
}

/** Rename an activity or change its description. */
async function handleActivityUpdate(
  request: NextRequest,
  activityId: string,
): Promise<NextResponse> {
  if ([...request.nextUrl.searchParams.keys()].length > 0) {
    return jsonError(404, "not_found", "This endpoint is not available.");
  }
  const authorized = await authorizeActivityWrite(request);
  if ("response" in authorized) return authorized.response;
  const { session } = authorized;
  if (session.demo) return demoReadOnlyResponse();

  const parsedBody = await readJsonBody(request);
  if (!parsedBody.ok) return parsedBody.response;
  const parsed = activityEditSchema.safeParse(parsedBody.body);
  if (!parsed.success) return validationFailure(parsed.error);

  const name = parsed.data.name;
  const description = normalizeActivityDescription(parsed.data.description);

  if (session.garminOnly) {
    if (!session.account) {
      return jsonError(
        409,
        "account_required",
        "Sign in to your zone2 account to edit Garmin activities.",
      );
    }
    try {
      await saveActivityMeta({
        accountId: session.account.id,
        activityId,
        title: name,
        description,
      });
      return noStoreJson({ ok: true, name, description });
    } catch (error) {
      return proxyErrorResponse(error);
    }
  }

  try {
    const raw = await intervalsWrite(
      "PUT",
      `/activity/${activityId}`,
      session.apiKey,
      {
        body: { name, description: description ?? "" },
        signal: request.signal,
      },
    );
    if (isServerCacheEnabled()) clearIntervalsSessionCache(session.sid);
    const activity = toPublicActivityDetail(raw, activityId);
    return noStoreJson({
      ok: true,
      name: activity?.name ?? name,
      description: activity ? activity.description : description,
      ...(activity ? { activity } : {}),
    });
  } catch (error) {
    if (error instanceof IntervalsRequestError && error.status === 400) {
      return jsonError(
        400,
        "validation_error",
        "intervals.icu did not accept this edit. Strava activities cannot be changed there.",
      );
    }
    return proxyErrorResponse(error);
  }
}

/**
 * Upload an activity file (FIT, TCX, GPX, or ZIP) for the session athlete.
 * The browser sends multipart form data; the file is forwarded to
 * intervals.icu as multipart/form-data and the API key stays on the server.
 */
async function handleActivityUpload(
  request: NextRequest,
): Promise<NextResponse> {
  if ([...request.nextUrl.searchParams.keys()].length > 0) {
    return jsonError(404, "not_found", "This endpoint is not available.");
  }
  const authorized = await authorizeActivityWrite(request);
  if ("response" in authorized) return authorized.response;
  const { session } = authorized;
  if (session.demo) return demoReadOnlyResponse();
  if (session.garminOnly) return garminUploadResponse();

  const contentType = request.headers.get("content-type")?.toLowerCase() ?? "";
  if (!contentType.startsWith("multipart/form-data")) {
    return jsonError(
      415,
      "validation_error",
      "Upload an activity file as form data.",
    );
  }

  const declaredLength = Number(request.headers.get("content-length") ?? "0");
  if (
    Number.isFinite(declaredLength) &&
    declaredLength > MAX_UPLOAD_BODY_LENGTH
  ) {
    return jsonError(
      413,
      "validation_error",
      `The file is too large. Use a file up to ${ACTIVITY_UPLOAD_MAX_LABEL}.`,
      { field: "file" },
    );
  }

  const parsedForm = await readLimitedFormData(
    request,
    MAX_UPLOAD_BODY_LENGTH,
  );
  if (parsedForm === null) {
    return jsonError(
      400,
      "validation_error",
      "Could not read the uploaded file.",
      { field: "file" },
    );
  }
  if ("tooLarge" in parsedForm) {
    return jsonError(
      413,
      "validation_error",
      `The file is too large. Use a file up to ${ACTIVITY_UPLOAD_MAX_LABEL}.`,
      { field: "file" },
    );
  }
  const { form } = parsedForm;

  const fileEntry = form.get("file");
  if (!isUploadedFile(fileEntry)) {
    return jsonError(400, "validation_error", "Choose an activity file to upload.", {
      field: "file",
    });
  }
  const fileError = validateActivityUploadFile({
    name: fileEntry.name,
    size: fileEntry.size,
  });
  if (fileError) {
    return jsonError(400, "validation_error", fileError, { field: "file" });
  }

  const name = cleanUploadText(form.get("name"), 160, "name");
  if (!name.ok) {
    return jsonError(400, "validation_error", name.message, { field: "name" });
  }
  const description = cleanUploadText(
    form.get("description"),
    1000,
    "description",
  );
  if (!description.ok) {
    return jsonError(400, "validation_error", description.message, {
      field: "description",
    });
  }

  const query: Record<string, string> = {};
  if (name.value !== null) query.name = name.value;
  if (description.value !== null) query.description = description.value;

  try {
    await intervalsUpload(
      `/athlete/${session.athleteId}/activities`,
      session.apiKey,
      {
        file: fileEntry,
        filename: fileEntry.name,
        query: Object.keys(query).length > 0 ? query : undefined,
        signal: request.signal,
      },
    );
    if (isServerCacheEnabled()) clearIntervalsSessionCache(session.sid);
    return noStoreJson({ ok: true });
  } catch (error) {
    return proxyErrorResponse(error);
  }
}

/** Create a manual activity for the session athlete. */
async function handleManualActivity(
  request: NextRequest,
): Promise<NextResponse> {
  if ([...request.nextUrl.searchParams.keys()].length > 0) {
    return jsonError(404, "not_found", "This endpoint is not available.");
  }
  const authorized = await authorizeActivityWrite(request);
  if ("response" in authorized) return authorized.response;
  const { session } = authorized;
  if (session.demo) return demoReadOnlyResponse();
  if (session.garminOnly) return garminUploadResponse();

  const parsedBody = await readJsonBody(request);
  if (!parsedBody.ok) return parsedBody.response;
  const parsed = manualActivityWriteSchema.safeParse(parsedBody.body);
  if (!parsed.success) return validationFailure(parsed.error);

  try {
    const raw = await intervalsWrite(
      "POST",
      `/athlete/${session.athleteId}/activities/manual`,
      session.apiKey,
      {
        signal: request.signal,
        body: toUpstreamManualActivityPayload(parsed.data),
      },
    );
    const activities = toPublicActivities(Array.isArray(raw) ? raw : [raw]);
    if (!activities) throw new IntervalsRequestError("invalid_response");
    if (isServerCacheEnabled()) clearIntervalsSessionCache(session.sid);
    return noStoreJson({ ok: true, activities });
  } catch (error) {
    return proxyErrorResponse(error);
  }
}

export async function POST(request: NextRequest, context: RouteContext) {
  const { path } = await context.params;
  const isAthleteRoute =
    path.length >= 3 &&
    path[0] === "athlete" &&
    path[1] === "0" &&
    path[2] === "activities";
  if (isAthleteRoute && path.length === 3) {
    return handleActivityUpload(request);
  }
  if (isAthleteRoute && path.length === 4 && path[3] === "manual") {
    return handleManualActivity(request);
  }
  return handleEventMutation(request, context);
}

export async function PUT(request: NextRequest, context: RouteContext) {
  const { path } = await context.params;
  if (path.length === 2 && path[0] === "activity" && isValidActivityId(path[1])) {
    return handleActivityUpdate(request, path[1]);
  }
  return handleEventMutation(request, context);
}

export async function DELETE(request: NextRequest, context: RouteContext) {
  return handleEventMutation(request, context);
}
