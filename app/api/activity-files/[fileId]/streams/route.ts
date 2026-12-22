import type { NextRequest } from "next/server";
import {
  activityFileErrorResponse,
  activityFileRateLimitResponse,
  availabilityErrorResponse,
  libraryAvailability,
  noStoreJson,
} from "@/lib/activity-files/http";
import { getActivityFileStreams } from "@/lib/activity-files/service";
import { isValidActivityFileId } from "@/lib/activity-files/upload-rules";
import { jsonError } from "@/lib/http";
import { readSessionFromCookies } from "@/lib/session-server";

type RouteContext = { params: Promise<{ fileId: string }> };

/**
 * GET /api/activity-files/:fileId/streams
 * Download the compressed stream blob from object storage, decode it, and
 * return chart-ready arrays. Called only when a workout's charts open.
 */
export async function GET(_request: NextRequest, context: RouteContext) {
  const session = await readSessionFromCookies();
  if (!session) {
    return jsonError(401, "reauth_required", "Sign in to see your activity files.");
  }
  const limited = activityFileRateLimitResponse(session);
  if (limited) return limited;
  const { fileId } = await context.params;
  if (!isValidActivityFileId(fileId)) {
    return jsonError(404, "not_found", "Activity file not found.");
  }
  const availability = libraryAvailability(session);
  if (!availability.available) return availabilityErrorResponse(availability);

  try {
    const payload = await getActivityFileStreams(
      availability.accountId,
      fileId,
    );
    if (!payload) {
      return jsonError(404, "not_found", "Activity file not found.");
    }
    return noStoreJson(payload);
  } catch (error) {
    return activityFileErrorResponse(error);
  }
}
