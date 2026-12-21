import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import {
  ACTIVITY_UPLOAD_MAX_BYTES,
  ACTIVITY_UPLOAD_MAX_LABEL,
  buildManualActivityTcx,
  manualActivityWriteSchema,
  toUpstreamManualActivityPayload,
  validateActivityUploadFile,
  type ManualActivityInput,
} from "@/lib/activity-upload";
import {
  hasIntervalsAccount,
  processIntervalsActivities,
  processStravaActivities,
  toIntervalsAutomationActivity,
  type IntervalsAutomationActivity,
} from "@/lib/automation-engine";
import {
  emptyAutomationState,
  findAutomationAccount,
  isAutomationStoreConfigured,
  type AutomationActivityResult,
  type AutomationServerState,
  type StoredAutomationAccount,
} from "@/lib/automation-store";
import {
  MAX_SERVER_RULES,
  parseRuleList,
  persistRunOutcome,
} from "@/lib/automation-server";
import type { AutomationRule } from "@/lib/automation";
import { addDays, dateKeyFromLocalDate } from "@/lib/date-keys";
import { jsonError } from "@/lib/http";
import { clearIntervalsSessionCache, isServerCacheEnabled } from "@/lib/intervals/cache";
import { proxyFailure } from "@/lib/intervals/errors";
import {
  IntervalsRequestError,
  intervalsGet,
  intervalsUpload,
  intervalsWrite,
} from "@/lib/intervals/server";
import {
  eventWriteRateLimiter,
  proxyRateLimiter,
} from "@/lib/security/rate-limit";
import { isSameOriginRequest } from "@/lib/security/same-origin";
import { readSessionFromCookies } from "@/lib/session-server";
import type { SessionPayload } from "@/lib/session";
import { stravaFailure } from "@/lib/strava/errors";
import {
  fetchStravaActivity,
  StravaRequestError,
  stravaUploadDataType,
  uploadStravaActivity,
  waitForStravaUpload,
} from "@/lib/strava/server";
import {
  ensureStravaAccessToken,
  hasStravaAccount,
  noStoreJson,
  setRefreshedStravaSession,
  stravaErrorResponse,
  type RefreshedStravaTokens,
} from "@/lib/strava/session";
import type { UnitSystem } from "@/lib/units";

export const maxDuration = 60;

const MAX_JSON_BODY_LENGTH = 131_072;
/** Multipart overhead on top of the largest accepted activity file. */
const MAX_UPLOAD_BODY_LENGTH = ACTIVITY_UPLOAD_MAX_BYTES + 64 * 1024;

type Target = "strava" | "intervals";

type Failure = {
  target: Target;
  status: number;
  code: string;
  message: string;
  error: unknown;
};

const manualUploadSchema = z
  .object({
    kind: z.literal("manual"),
    activity: manualActivityWriteSchema,
    targets: z.array(z.enum(["strava", "intervals"])).min(1).max(2),
    rules: z.array(z.unknown()).max(MAX_SERVER_RULES).optional(),
    units: z.enum(["metric", "imperial"]).optional(),
    timezoneOffsetMinutes: z.number().int().min(-840).max(840).optional(),
  })
  .strict();

function rateLimitResponse(retryAfterSeconds: number): NextResponse {
  return jsonError(
    429,
    "rate_limited",
    "Too many uploads or edits. Wait a minute, then try again.",
    { headers: { "Retry-After": String(retryAfterSeconds) } },
  );
}

async function readLimitedBytes(
  request: NextRequest,
  maxBytes: number,
): Promise<Uint8Array<ArrayBuffer> | "too_large" | null> {
  const body = request.body;
  if (!body) return null;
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
        return "too_large";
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
  return merged;
}

async function readLimitedText(
  request: NextRequest,
  maxBytes: number,
): Promise<string | "too_large" | null> {
  const bytes = await readLimitedBytes(request, maxBytes);
  if (bytes === "too_large" || bytes === null) return bytes;
  try {
    return new TextDecoder().decode(bytes);
  } catch {
    return null;
  }
}

async function readLimitedFormData(
  request: NextRequest,
  maxBytes: number,
): Promise<{ form: FormData } | { tooLarge: true } | null> {
  const contentType = request.headers.get("content-type");
  if (!contentType) return null;
  // Keep the raw bytes: decoding as text first would corrupt FIT files.
  const bytes = await readLimitedBytes(request, maxBytes);
  if (bytes === "too_large") return { tooLarge: true };
  if (bytes === null) return null;
  try {
    const form = await new Response(bytes, {
      headers: { "content-type": contentType },
    }).formData();
    return { form };
  } catch {
    return null;
  }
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

function normalizeTargets(
  raw: unknown,
  stravaConnected: boolean,
  intervalsConnected: boolean,
): { ok: true; targets: Target[] } | { ok: false; message: string } {
  let list: unknown[];
  if (raw === undefined || raw === null || raw === "") {
    list = intervalsConnected ? ["intervals"] : stravaConnected ? ["strava"] : [];
  } else if (typeof raw === "string") {
    list = raw.split(",");
  } else if (Array.isArray(raw)) {
    list = raw;
  } else {
    return { ok: false, message: "Choose where to upload this activity." };
  }
  const targets: Target[] = [];
  for (const item of list) {
    if (typeof item !== "string") {
      return { ok: false, message: "Choose where to upload this activity." };
    }
    const value = item.trim();
    if (value === "") continue;
    if (value !== "strava" && value !== "intervals") {
      return { ok: false, message: "Choose Strava, intervals.icu, or both." };
    }
    if (!targets.includes(value)) targets.push(value);
  }
  if (targets.length === 0) {
    return { ok: false, message: "Choose where to upload this activity." };
  }
  return { ok: true, targets };
}

function parseRulesField(raw: unknown): AutomationRule[] {
  if (typeof raw === "string") {
    if (raw.trim() === "") return [];
    try {
      return parseRuleList(JSON.parse(raw) as unknown);
    } catch {
      return [];
    }
  }
  return parseRuleList(raw);
}

function parseUnitsField(raw: unknown): UnitSystem {
  return raw === "imperial" ? "imperial" : "metric";
}

function extractIntervalsId(raw: unknown): string | null {
  const candidates: unknown[] = [];
  if (Array.isArray(raw)) {
    candidates.push(...raw.slice(0, 3));
  } else if (raw && typeof raw === "object") {
    const record = raw as Record<string, unknown>;
    candidates.push(record, record.activity);
    if (Array.isArray(record.activities)) {
      candidates.push(...record.activities.slice(0, 3));
    }
  }
  for (const candidate of candidates) {
    if (!candidate || typeof candidate !== "object") continue;
    const id = (candidate as Record<string, unknown>).id;
    const text =
      typeof id === "string"
        ? id.trim()
        : typeof id === "number" && Number.isFinite(id)
          ? String(id)
          : "";
    if (/^[A-Za-z0-9_-]{1,64}$/.test(text)) return text;
  }
  return null;
}

/** Short-lived Strava token for this request, with refreshed tokens tracked. */
async function stravaAccess(
  session: SessionPayload,
): Promise<
  | {
      ok: true;
      accessToken: string;
      session: SessionPayload;
      refreshed: RefreshedStravaTokens | null;
    }
  | { ok: false }
> {
  if (!hasStravaAccount(session)) return { ok: false };
  const { accessToken, refreshed } = await ensureStravaAccessToken(session);
  if (!refreshed) return { ok: true, accessToken, session, refreshed: null };
  return {
    ok: true,
    accessToken: refreshed.accessToken,
    refreshed,
    session: {
      ...session,
      stravaAccessToken: refreshed.accessToken,
      stravaRefreshToken: refreshed.refreshToken,
      stravaExpiresAt: refreshed.expiresAt,
    },
  };
}

/**
 * Upload an activity to Strava, intervals.icu, or both, then run the matching
 * automation rules on the new activity right away. Works when the page stays
 * open; the Strava webhook and scheduled check cover runs when the site is
 * closed.
 *
 * JSON body: manual session. Multipart body: activity file.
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
      "Demo mode is read-only. Connect your account to upload activities.",
    );
  }
  const readLimit = proxyRateLimiter.check(session.sid);
  if (!readLimit.allowed) return rateLimitResponse(readLimit.retryAfterSeconds);
  const writeLimit = eventWriteRateLimiter.check(session.sid);
  if (!writeLimit.allowed) return rateLimitResponse(writeLimit.retryAfterSeconds);

  const stravaConnected = hasStravaAccount(session);
  const intervalsConnected = hasIntervalsAccount(session);
  const intervalsCreds = intervalsConnected
    ? { apiKey: session.apiKey, athleteId: session.athleteId }
    : null;
  const contentType = request.headers.get("content-type")?.toLowerCase() ?? "";

  let mode: "file" | "manual";
  let file: File | null = null;
  let manual: ManualActivityInput | null = null;
  let uploadName: string | null = null;
  let uploadDescription: string | null = null;
  let targetsResult: ReturnType<typeof normalizeTargets>;
  let rules: AutomationRule[] = [];
  let units: UnitSystem = "metric";
  let timezoneOffsetMinutes = 0;

  if (contentType.startsWith("application/json")) {
    mode = "manual";
    const text = await readLimitedText(request, MAX_JSON_BODY_LENGTH);
    if (text === "too_large") {
      return jsonError(413, "validation_error", "The request is too large.");
    }
    if (text === null) {
      return jsonError(400, "validation_error", "Could not read the request.");
    }
    let raw: unknown;
    try {
      raw = JSON.parse(text);
    } catch {
      return jsonError(400, "validation_error", "Send a valid JSON body.");
    }
    const parsed = manualUploadSchema.safeParse(raw);
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      const field =
        typeof issue?.path[0] === "string" ? issue.path[0] : undefined;
      return jsonError(
        400,
        "validation_error",
        issue?.message ?? "Check the activity and try again.",
        field ? { field } : undefined,
      );
    }
    manual = parsed.data.activity;
    uploadName = manual.name;
    uploadDescription = manual.description;
    targetsResult = normalizeTargets(
      parsed.data.targets,
      stravaConnected,
      intervalsConnected,
    );
    rules = parseRulesField(parsed.data.rules ?? []);
    units = parseUnitsField(parsed.data.units);
    timezoneOffsetMinutes = parsed.data.timezoneOffsetMinutes ?? 0;
  } else if (contentType.startsWith("multipart/form-data")) {
    mode = "file";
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
      return jsonError(400, "validation_error", "Could not read the uploaded file.", {
        field: "file",
      });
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
    file = fileEntry;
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
    uploadName = name.value;
    uploadDescription = description.value;
    targetsResult = normalizeTargets(
      form.get("targets"),
      stravaConnected,
      intervalsConnected,
    );
    rules = parseRulesField(form.get("rules"));
    units = parseUnitsField(form.get("units"));
  } else {
    return jsonError(
      415,
      "validation_error",
      "Upload an activity file or send a manual activity as JSON.",
    );
  }

  if (!targetsResult.ok) {
    return jsonError(400, "validation_error", targetsResult.message, {
      field: "targets",
    });
  }
  const targets = targetsResult.targets;
  if (targets.includes("strava") && !stravaConnected) {
    return jsonError(
      409,
      "strava_not_connected",
      "Connect Strava to upload activities to Strava.",
    );
  }
  if (targets.includes("intervals") && !intervalsCreds) {
    return jsonError(
      409,
      "intervals_not_connected",
      "Connect intervals.icu to upload activities to intervals.icu.",
    );
  }

  // Validate the target-specific requirements before any upload starts.
  let manualTcx: string | null = null;
  if (mode === "manual" && manual && targets.includes("strava")) {
    manualTcx = buildManualActivityTcx(manual, timezoneOffsetMinutes);
    if (!manualTcx) {
      return jsonError(
        400,
        "validation_error",
        "Add a duration to upload a manual session to Strava.",
        { field: "durationMinutes" },
      );
    }
  }
  let stravaFileType: string | null = null;
  if (mode === "file" && file && targets.includes("strava")) {
    stravaFileType = stravaUploadDataType(file.name);
    if (!stravaFileType) {
      return jsonError(
        400,
        "validation_error",
        "Strava accepts FIT, TCX, or GPX files. Unzip the file, or clear the Strava upload check box.",
        { field: "file" },
      );
    }
  }

  /* ------------------------- shared run state ------------------------- */

  const warnings: string[] = [];
  const failures: Failure[] = [];
  const results: AutomationActivityResult[] = [];
  const uploadedTo: Target[] = [];
  let state: AutomationServerState = emptyAutomationState();
  let account: StoredAutomationAccount | null = null;
  let sessionState: SessionPayload = session;
  let refreshedTokens: RefreshedStravaTokens | null = null;
  let stravaActivityId: string | null = null;
  let intervalsActivityId: string | null = null;

  const identity = {
    stravaAthleteId: stravaConnected ? session.stravaAthleteId : null,
    intervalsAthleteId: intervalsConnected ? session.athleteId : null,
  };
  if (isAutomationStoreConfigured()) {
    account = await findAutomationAccount(identity).catch(() => null);
    if (account) state = account.state;
  }

  const recordStravaFailure = (error: unknown) => {
    const failure = stravaFailure(error);
    failures.push({
      target: "strava",
      status: failure.status,
      code: failure.code,
      message: failure.message,
      error,
    });
  };
  const recordIntervalsFailure = (error: unknown) => {
    const failure = proxyFailure(error);
    failures.push({
      target: "intervals",
      status: failure.status,
      code: failure.code,
      message: failure.message,
      error,
    });
  };

  const trackStravaAccess = async (): Promise<string | null> => {
    const ensured = await stravaAccess(sessionState);
    if (!ensured.ok) return null;
    if (ensured.refreshed) {
      refreshedTokens = ensured.refreshed;
      sessionState = ensured.session;
    }
    return ensured.accessToken;
  };

  /* ------------------------- intervals helpers ------------------------ */

  const listRecentIntervals = async (): Promise<IntervalsAutomationActivity[]> => {
    if (!intervalsCreds) return [];
    const today = dateKeyFromLocalDate(new Date());
    try {
      const raw = await intervalsGet(
        `/athlete/${encodeURIComponent(intervalsCreds.athleteId)}/activities`,
        intervalsCreds.apiKey,
        {
          query: { oldest: addDays(today, -14), newest: addDays(today, 1) },
          signal: request.signal,
        },
      );
      if (!Array.isArray(raw)) return [];
      return raw
        .map((item) => toIntervalsAutomationActivity(item))
        .filter((item): item is IntervalsAutomationActivity => item !== null);
    } catch {
      return [];
    }
  };

  const runIntervalsAutomation = async (
    preferredId: string | null,
    hint: { name: string | null; dateKey: string | null },
    beforeIds: Set<string> | null,
  ): Promise<void> => {
    if (!intervalsCreds || rules.length === 0) return;
    const tryId = async (id: string) => {
      const raw = await intervalsGet(
        `/activity/${encodeURIComponent(id)}`,
        intervalsCreds.apiKey,
        { signal: request.signal },
      );
      const detail = toIntervalsAutomationActivity(raw);
      if (!detail) throw new IntervalsRequestError("invalid_response");
      return detail;
    };

    let detail: IntervalsAutomationActivity | null = null;
    if (preferredId) {
      try {
        detail = await tryId(preferredId);
      } catch (error) {
        if (
          error instanceof IntervalsRequestError &&
          (error.kind === "unauthorized" || error.kind === "forbidden")
        ) {
          warnings.push(
            "Your intervals.icu connection is no longer valid. Connect intervals.icu again to run automations.",
          );
          return;
        }
        detail = null;
      }
    }
    if (!detail && beforeIds) {
      // Upload answers can be hard to read. Find the new activity by comparing
      // the recent list with the list from before the upload.
      const after = await listRecentIntervals();
      let fresh = after.filter(
        (activity) =>
          !beforeIds.has(activity.id) &&
          !state.intervalsProcessedIds.includes(activity.id) &&
          (activity.source ?? "").toUpperCase() !== "STRAVA",
      );
      if (hint.name) {
        const byName = fresh.filter(
          (activity) =>
            activity.name.trim().toLowerCase() === hint.name!.trim().toLowerCase(),
        );
        if (byName.length > 0) fresh = byName;
      }
      if (hint.dateKey) {
        const byDate = fresh.filter((activity) => activity.date === hint.dateKey);
        if (byDate.length > 0) fresh = byDate;
      }
      fresh.sort((a, b) => (b.startEpoch ?? 0) - (a.startEpoch ?? 0));
      if (fresh[0]) {
        try {
          detail = await tryId(fresh[0].id);
        } catch {
          detail = fresh[0];
        }
      }
    }
    if (!detail) {
      warnings.push(
        "Uploaded to intervals.icu, but automation could not find the new activity yet. It will run at the next scheduled check.",
      );
      return;
    }
    intervalsActivityId = detail.id;
    try {
      const outcome = await processIntervalsActivities({
        session,
        rules,
        units,
        state,
        activities: [detail],
        force: true,
        signal: request.signal,
      });
      state = outcome.state;
      results.push(...outcome.results);
    } catch (error) {
      if (
        error instanceof IntervalsRequestError &&
        (error.kind === "unauthorized" || error.kind === "forbidden")
      ) {
        warnings.push(
          "Your intervals.icu connection is no longer valid. Connect intervals.icu again to run automations.",
        );
      } else {
        warnings.push(
          `Uploaded to intervals.icu, but automation could not edit the activity: ${proxyFailure(error).message}`,
        );
      }
    }
  };

  /* ------------------------- Strava helpers --------------------------- */

  const runStravaAutomation = async (activityId: string): Promise<void> => {
    if (!stravaConnected || rules.length === 0) return;
    try {
      const accessToken = await trackStravaAccess();
      if (!accessToken) return;
      const activity = await fetchStravaActivity(accessToken, activityId, {
        signal: request.signal,
      });
      const outcome = await processStravaActivities({
        session: sessionState,
        rules,
        units,
        state,
        activities: [activity],
        force: true,
        signal: request.signal,
      });
      state = outcome.state;
      sessionState = outcome.session;
      results.push(...outcome.results);
    } catch (error) {
      warnings.push(
        `Uploaded to Strava, but automation could not edit the activity: ${stravaFailure(error).message}`,
      );
    }
  };

  /* ------------------------- manual uploads --------------------------- */

  if (mode === "manual" && manual) {
    const manualInput = manual;
    if (targets.includes("strava") && manualTcx) {
      try {
        const accessToken = await trackStravaAccess();
        if (!accessToken) throw new StravaRequestError("unauthorized", 401);
        const status = await uploadStravaActivity(
          accessToken,
          {
            file: new Blob([manualTcx], { type: "application/xml" }),
            filename: "mytempo-manual.tcx",
            dataType: "tcx",
            name: manualInput.name,
            description: manualInput.description ?? undefined,
          },
          { signal: request.signal },
        );
        if (!status.id) throw new StravaRequestError("invalid_response");
        uploadedTo.push("strava");
        let done: { activityId: string | null; error: string | null } | null = null;
        try {
          done = await waitForStravaUpload(accessToken, status.id, {
            signal: request.signal,
            attempts: 5,
            delayMs: 1_000,
          });
        } catch {
          done = null;
        }
        if (done?.activityId) {
          stravaActivityId = done.activityId;
          await runStravaAutomation(done.activityId);
        } else {
          warnings.push(
            done?.error ??
              "Uploaded to Strava. Strava is still processing it, so automations will run when it appears.",
          );
        }
      } catch (error) {
        recordStravaFailure(error);
      }
    }

    if (targets.includes("intervals") && intervalsCreds) {
      const before = await listRecentIntervals();
      const beforeIds = new Set(before.map((activity) => activity.id));
      try {
        const raw = await intervalsWrite(
          "POST",
          `/athlete/${encodeURIComponent(intervalsCreds.athleteId)}/activities/manual`,
          intervalsCreds.apiKey,
          {
            body: toUpstreamManualActivityPayload(manualInput),
            signal: request.signal,
          },
        );
        if (isServerCacheEnabled()) clearIntervalsSessionCache(session.sid);
        uploadedTo.push("intervals");
        const preferredId = extractIntervalsId(raw);
        await runIntervalsAutomation(preferredId, {
          name: manualInput.name,
          dateKey: manualInput.startDateLocal.slice(0, 10),
        }, beforeIds);
        if (!intervalsActivityId) intervalsActivityId = preferredId;
      } catch (error) {
        recordIntervalsFailure(error);
      }
    }
  }

  /* ------------------------- file uploads ----------------------------- */

  if (mode === "file" && file) {
    const fileBlob = file;
    const filename = fileBlob.name;

    if (targets.includes("strava") && stravaFileType) {
      try {
        const accessToken = await trackStravaAccess();
        if (!accessToken) throw new StravaRequestError("unauthorized", 401);
        const status = await uploadStravaActivity(
          accessToken,
          {
            file: fileBlob,
            filename,
            dataType: stravaFileType,
            name: uploadName ?? undefined,
            description: uploadDescription ?? undefined,
          },
          { signal: request.signal },
        );
        if (!status.id) throw new StravaRequestError("invalid_response");
        uploadedTo.push("strava");
        let done: { activityId: string | null; error: string | null } | null = null;
        try {
          done = await waitForStravaUpload(accessToken, status.id, {
            signal: request.signal,
            attempts: 5,
            delayMs: 1_000,
          });
        } catch {
          done = null;
        }
        if (done?.activityId) {
          stravaActivityId = done.activityId;
          await runStravaAutomation(done.activityId);
        } else {
          warnings.push(
            done?.error ??
              "Uploaded to Strava. Strava is still processing it, so automations will run when it appears.",
          );
        }
      } catch (error) {
        recordStravaFailure(error);
      }
    }

    if (targets.includes("intervals") && intervalsCreds) {
      const before = await listRecentIntervals();
      const beforeIds = new Set(before.map((activity) => activity.id));
      try {
        const query: Record<string, string> = {};
        if (uploadName) query.name = uploadName;
        if (uploadDescription) query.description = uploadDescription;
        const raw = await intervalsUpload(
          `/athlete/${encodeURIComponent(intervalsCreds.athleteId)}/activities`,
          intervalsCreds.apiKey,
          {
            file: fileBlob,
            filename,
            query: Object.keys(query).length > 0 ? query : undefined,
            signal: request.signal,
          },
        );
        if (isServerCacheEnabled()) clearIntervalsSessionCache(session.sid);
        uploadedTo.push("intervals");
        const preferredId = extractIntervalsId(raw);
        await runIntervalsAutomation(
          preferredId,
          { name: uploadName, dateKey: null },
          beforeIds,
        );
        if (!intervalsActivityId) intervalsActivityId = preferredId;
      } catch (error) {
        recordIntervalsFailure(error);
      }
    }
  }

  /* ------------------------- failures and answer ---------------------- */

  if (uploadedTo.length === 0) {
    const first = failures[0];
    if (!first) {
      return jsonError(500, "internal_error", "Could not upload the activity. Try again.");
    }
    if (first.target === "strava") {
      return stravaErrorResponse(first.error, session);
    }
    return jsonError(first.status, first.code, first.message);
  }
  for (const failure of failures) {
    warnings.push(
      failure.target === "strava"
        ? `Upload to Strava failed: ${failure.message}`
        : `Upload to intervals.icu failed: ${failure.message}`,
    );
  }

  // Save the new run state so background jobs do not repeat these edits.
  if (account && results.length > 0) {
    try {
      await persistRunOutcome(account, sessionState, { state });
    } catch {
      // The upload still succeeded; a background job may re-check the activity.
    }
  }

  const updated = results.filter((item) => item.status === "updated").length;
  const response = noStoreJson({
    ok: true,
    uploadedTo,
    stravaActivityId,
    intervalsActivityId,
    automation: {
      ran: results.length > 0,
      updated,
      results: results.slice(0, 20),
    },
    warnings: [...new Set(warnings)].slice(0, 6),
  });
  if (refreshedTokens) {
    await setRefreshedStravaSession(response, session, refreshedTokens);
  }
  return response;
}
