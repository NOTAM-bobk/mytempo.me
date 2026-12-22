import { NextResponse, type NextRequest } from "next/server";
import { ActivityStoreError } from "@/lib/activity-files/db";
import {
  activityFileErrorResponse,
  libraryAvailability,
  noStoreJson,
} from "@/lib/activity-files/http";
import { startActivityFileJob } from "@/lib/activity-files/jobs";
import {
  createActivityFileUpload,
  loadActivityFileLibrary,
  summaryFromStoredFile,
} from "@/lib/activity-files/service";
import {
  ACTIVITY_FILE_LIBRARY_MAX_BYTES,
  ACTIVITY_FILE_LIBRARY_MAX_LABEL,
  cleanActivityFileTitle,
  validateActivityFileLibraryFile,
} from "@/lib/activity-files/upload-rules";
import { jsonError } from "@/lib/http";
import { activityFileLimiter } from "@/lib/security/rate-limit";
import { isSameOriginRequest } from "@/lib/security/same-origin";
import { readSessionFromCookies } from "@/lib/session-server";

export const maxDuration = 60;

/** Multipart overhead on top of the largest accepted activity file. */
const MAX_UPLOAD_BODY_LENGTH = ACTIVITY_FILE_LIBRARY_MAX_BYTES + 64 * 1024;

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

async function readLimitedFormData(
  request: NextRequest,
  maxBytes: number,
): Promise<{ form: FormData } | { tooLarge: true } | null> {
  const contentType = request.headers.get("content-type");
  if (!contentType) return null;
  // Keep raw bytes: decoding as text first would corrupt FIT and gzip data.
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

function rateLimitResponse(retryAfterSeconds: number): NextResponse {
  return jsonError(
    429,
    "rate_limited",
    "Too many file actions. Wait a minute, then try again.",
    { headers: { "Retry-After": String(retryAfterSeconds) } },
  );
}

/**
 * GET /api/activity-files
 * Summaries and daily fitness scores for the signed-in account. Reads only
 * the Postgres summary tables; never opens original files or stream blobs.
 */
export async function GET() {
  const session = await readSessionFromCookies();
  if (!session) {
    return jsonError(401, "reauth_required", "Sign in to see your activity files.");
  }
  const availability = libraryAvailability(session);
  if (!availability.available) {
    return noStoreJson({
      available: false,
      reason: availability.reason,
      message: availability.message,
      files: [],
      daily: [],
    });
  }
  try {
    const library = await loadActivityFileLibrary(availability.accountId);
    return noStoreJson({ available: true, ...library });
  } catch (error) {
    if (
      error instanceof ActivityStoreError &&
      error.code === "activity_store_not_ready"
    ) {
      return noStoreJson({
        available: false,
        reason: "storage_not_ready",
        message: error.message,
        files: [],
        daily: [],
      });
    }
    return activityFileErrorResponse(error);
  }
}

/**
 * POST /api/activity-files
 * Multipart body with `file` (FIT, GPX, or TCX, optionally .gz) and an
 * optional `title`. Saves the original file and a pending summary row, then
 * starts parsing and stream encoding in a background job. Returns 202 with
 * the file in "processing" state right away.
 */
export async function POST(request: NextRequest) {
  if (!isSameOriginRequest(request)) {
    return jsonError(403, "forbidden", "This request came from another site.");
  }
  const session = await readSessionFromCookies();
  if (!session) {
    return jsonError(401, "reauth_required", "Sign in to upload activity files.");
  }
  if (session.demo) {
    return jsonError(
      403,
      "demo_read_only",
      "Demo mode is read-only. Sign in to upload activity files.",
    );
  }
  const limit = activityFileLimiter.check(session.sid);
  if (!limit.allowed) return rateLimitResponse(limit.retryAfterSeconds);

  const availability = libraryAvailability(session);
  if (!availability.available) {
    if (availability.reason === "account_required") {
      return jsonError(403, "account_required", availability.message);
    }
    return jsonError(503, "storage_not_configured", availability.message);
  }

  const contentType = request.headers.get("content-type")?.toLowerCase() ?? "";
  if (!contentType.startsWith("multipart/form-data")) {
    return jsonError(
      415,
      "validation_error",
      "Upload an activity file as multipart form data.",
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
      `The file is too large. Use a file up to ${ACTIVITY_FILE_LIBRARY_MAX_LABEL}.`,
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
      `The file is too large. Use a file up to ${ACTIVITY_FILE_LIBRARY_MAX_LABEL}.`,
      { field: "file" },
    );
  }
  const { form } = parsedForm;
  const fileEntry = form.get("file");
  if (!isUploadedFile(fileEntry)) {
    return jsonError(
      400,
      "validation_error",
      "Choose a FIT, GPX, or TCX file to upload.",
      { field: "file" },
    );
  }
  const fileError = validateActivityFileLibraryFile({
    name: fileEntry.name,
    size: fileEntry.size,
  });
  if (fileError) {
    return jsonError(400, "validation_error", fileError, { field: "file" });
  }

  const titleEntry = form.get("title");
  if (titleEntry !== null && typeof titleEntry !== "string") {
    return jsonError(400, "validation_error", "The title field must be text.", {
      field: "title",
    });
  }
  const title = cleanActivityFileTitle(titleEntry);
  if (!title.ok) {
    return jsonError(400, "validation_error", title.message, {
      field: "title",
    });
  }

  let bytes: Uint8Array;
  try {
    bytes = new Uint8Array(await fileEntry.arrayBuffer());
  } catch {
    return jsonError(400, "validation_error", "Could not read the uploaded file.", {
      field: "file",
    });
  }
  if (bytes.byteLength === 0) {
    return jsonError(400, "validation_error", "The file is empty.", {
      field: "file",
    });
  }
  if (bytes.byteLength > ACTIVITY_FILE_LIBRARY_MAX_BYTES) {
    return jsonError(
      413,
      "validation_error",
      `The file is too large. Use a file up to ${ACTIVITY_FILE_LIBRARY_MAX_LABEL}.`,
      { field: "file" },
    );
  }

  try {
    const created = await createActivityFileUpload({
      accountId: availability.accountId,
      fileName: fileEntry.name,
      bytes,
      title: title.value,
    });
    let file = created;
    try {
      const claimed = await startActivityFileJob({
        accountId: availability.accountId,
        fileId: created.id,
        mode: "pending",
      });
      if (claimed) file = summaryFromStoredFile(claimed);
    } catch {
      // The row is already saved as pending. The cron worker picks it up.
    }
    return noStoreJson({ file }, 202);
  } catch (error) {
    return activityFileErrorResponse(error);
  }
}
