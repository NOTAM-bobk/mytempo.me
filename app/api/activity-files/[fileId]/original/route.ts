import type { NextRequest } from "next/server";
import {
  activityFileErrorResponse,
  activityFileRateLimitResponse,
  availabilityErrorResponse,
  libraryAvailability,
} from "@/lib/activity-files/http";
import { getActivityFileOriginal } from "@/lib/activity-files/service";
import { isValidActivityFileId } from "@/lib/activity-files/upload-rules";
import { jsonError } from "@/lib/http";
import { readSessionFromCookies } from "@/lib/session-server";

type RouteContext = { params: Promise<{ fileId: string }> };

function asciiFileName(name: string): string {
  const cleaned = name.replace(/[^\x20-\x7e]/g, "_").replace(/["\\]/g, "_");
  return cleaned.length > 0 ? cleaned : "activity-file";
}

/**
 * GET /api/activity-files/:fileId/original
 * Stream the untouched original file back from object storage as a download.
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
    const original = await getActivityFileOriginal(
      availability.accountId,
      fileId,
    );
    if (!original) {
      return jsonError(404, "not_found", "Activity file not found.");
    }
    const body = new Uint8Array(original.bytes.byteLength);
    body.set(original.bytes);
    return new Response(body, {
      status: 200,
      headers: {
        "Content-Type": original.contentType,
        "Content-Length": String(body.byteLength),
        "Content-Disposition": `attachment; filename="${asciiFileName(original.fileName)}"; filename*=UTF-8''${encodeURIComponent(original.fileName)}`,
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    return activityFileErrorResponse(error);
  }
}
