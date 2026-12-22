import type { NextRequest } from "next/server";
import {
  activityFileErrorResponse,
  availabilityErrorResponse,
  libraryAvailability,
  noStoreJson,
} from "@/lib/activity-files/http";
import {
  deleteActivityFile,
  getActivityFileSummary,
} from "@/lib/activity-files/service";
import { isValidActivityFileId } from "@/lib/activity-files/upload-rules";
import { jsonError } from "@/lib/http";
import { activityFileLimiter } from "@/lib/security/rate-limit";
import { isSameOriginRequest } from "@/lib/security/same-origin";
import { readSessionFromCookies } from "@/lib/session-server";

type RouteContext = { params: Promise<{ fileId: string }> };

const NOT_FOUND_MESSAGE = "Activity file not found.";

/** GET /api/activity-files/:fileId — one summary from Postgres. */
export async function GET(_request: NextRequest, context: RouteContext) {
  const session = await readSessionFromCookies();
  if (!session) {
    return jsonError(401, "reauth_required", "Sign in to see your activity files.");
  }
  const { fileId } = await context.params;
  if (!isValidActivityFileId(fileId)) {
    return jsonError(404, "not_found", NOT_FOUND_MESSAGE);
  }
  const availability = libraryAvailability(session);
  if (!availability.available) return availabilityErrorResponse(availability);

  try {
    const file = await getActivityFileSummary(availability.accountId, fileId);
    if (!file) return jsonError(404, "not_found", NOT_FOUND_MESSAGE);
    return noStoreJson({ file });
  } catch (error) {
    return activityFileErrorResponse(error);
  }
}

/** DELETE /api/activity-files/:fileId — remove the row and both objects. */
export async function DELETE(request: NextRequest, context: RouteContext) {
  if (!isSameOriginRequest(request)) {
    return jsonError(403, "forbidden", "This request came from another site.");
  }
  const session = await readSessionFromCookies();
  if (!session) {
    return jsonError(401, "reauth_required", "Sign in to manage activity files.");
  }
  if (session.demo) {
    return jsonError(403, "demo_read_only", "Demo mode is read-only.");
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
  const { fileId } = await context.params;
  if (!isValidActivityFileId(fileId)) {
    return jsonError(404, "not_found", NOT_FOUND_MESSAGE);
  }
  const availability = libraryAvailability(session);
  if (!availability.available) return availabilityErrorResponse(availability);

  try {
    const deleted = await deleteActivityFile(availability.accountId, fileId);
    if (!deleted) return jsonError(404, "not_found", NOT_FOUND_MESSAGE);
    return noStoreJson({ ok: true });
  } catch (error) {
    return activityFileErrorResponse(error);
  }
}
