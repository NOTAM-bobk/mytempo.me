import { type NextRequest } from "next/server";
import { activityFileErrorResponse, noStoreJson } from "@/lib/activity-files/http";
import { parseActivityFile } from "@/lib/activity-files/parse";
import { thinActivityStreams } from "@/lib/activity-files/streams";
import {
  ACTIVITY_FILE_LIBRARY_MAX_BYTES,
  ACTIVITY_FILE_LIBRARY_MAX_LABEL,
  validateActivityFileLibraryFile,
} from "@/lib/activity-files/upload-rules";
import { jsonError } from "@/lib/http";
import { activityFileLimiter } from "@/lib/security/rate-limit";
import { isSameOriginRequest } from "@/lib/security/same-origin";
import { readSessionFromCookies } from "@/lib/session-server";

export const maxDuration = 60;

/** Charts in the overlay keep at most this many samples per trace. */
const OVERLAY_TRACE_POINTS = 1_200;
const MAX_UPLOAD_BODY_LENGTH = ACTIVITY_FILE_LIBRARY_MAX_BYTES + 64 * 1024;
const LABEL_MAX = 80;

function isUploadedFile(value: FormDataEntryValue | null): value is File {
  return (
    typeof value === "object" &&
    value !== null &&
    typeof (value as File).name === "string" &&
    typeof (value as File).size === "number" &&
    typeof (value as File).arrayBuffer === "function"
  );
}

/**
 * POST /api/activity-files/overlay-trace
 * Parse one FIT, GPX, or TCX file in memory for the workout overlay. Nothing
 * is stored and no account storage is needed, so a signed-in athlete can drop
 * in a file from a friend or coach to compare traces. Returns chart-ready
 * streams only.
 */
export async function POST(request: NextRequest) {
  if (!isSameOriginRequest(request)) {
    return jsonError(403, "forbidden", "This request came from another site.");
  }
  const session = await readSessionFromCookies();
  if (!session) {
    return jsonError(401, "reauth_required", "Sign in to compare activity files.");
  }
  if (session.demo) {
    return jsonError(
      403,
      "demo_read_only",
      "Demo mode is read-only. Sign in to compare activity files.",
    );
  }
  const limit = activityFileLimiter.check(session.sid);
  if (!limit.allowed) {
    return jsonError(
      429,
      "rate_limited",
      "Too many file actions. Wait a minute, then try again.",
      { headers: { "Retry-After": String(limit.retryAfterSeconds) } },
    );
  }

  const contentType = request.headers.get("content-type")?.toLowerCase() ?? "";
  if (!contentType.startsWith("multipart/form-data")) {
    return jsonError(
      415,
      "validation_error",
      "Send the activity file as multipart form data.",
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

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return jsonError(400, "validation_error", "Could not read the uploaded file.", {
      field: "file",
    });
  }

  const fileEntry = form.get("file");
  if (!isUploadedFile(fileEntry)) {
    return jsonError(
      400,
      "validation_error",
      "Choose a FIT, GPX, or TCX file to compare.",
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
  if (fileEntry.size > ACTIVITY_FILE_LIBRARY_MAX_BYTES) {
    return jsonError(
      413,
      "validation_error",
      `The file is too large. Use a file up to ${ACTIVITY_FILE_LIBRARY_MAX_LABEL}.`,
      { field: "file" },
    );
  }

  const labelEntry = form.get("label");
  if (labelEntry !== null && typeof labelEntry !== "string") {
    return jsonError(400, "validation_error", "The label field must be text.", {
      field: "label",
    });
  }
  const label =
    typeof labelEntry === "string"
      ? labelEntry.replace(/\s+/g, " ").trim().slice(0, LABEL_MAX)
      : "";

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

  try {
    const parsed = await parseActivityFile({
      bytes,
      fileName: fileEntry.name,
    });
    const thinned = thinActivityStreams(parsed.streams, OVERLAY_TRACE_POINTS);
    return noStoreJson({
      trace: {
        id: `upload:${crypto.randomUUID()}`,
        label: label.length > 0 ? label : parsed.title,
        source: "upload",
        sport: parsed.sport,
        startedAt: parsed.startedAt,
        durationSeconds: parsed.durationSeconds,
        distanceMeters: parsed.distanceMeters,
        averageHeartRate: parsed.averageHeartRate,
        averagePowerWatts: parsed.averagePowerWatts,
        streams: {
          originalLength: parsed.sampleCount,
          ...thinned,
        },
      },
    });
  } catch (error) {
    return activityFileErrorResponse(error);
  }
}
