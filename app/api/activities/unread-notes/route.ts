import { noStoreJson } from "@/lib/account/route-helpers";
import {
  CoachStoreError,
  isCoachStoreConfigured,
  listUnreadCoachNoteActivityIds,
} from "@/lib/coach/supabase";
import { readSessionFromCookies } from "@/lib/session-server";

export const dynamic = "force-dynamic";

const EMPTY = { ok: true as const, count: 0, activityIds: [] as string[] };

/**
 * GET /api/activities/unread-notes
 * Count and IDs of activities that have an unread note from a coach. Powers
 * the Activities nav badge and the "Coach note" pill on activity rows. A
 * missing coach-note table or signed-out visitor gets an empty answer, so
 * the badge never blocks navigation.
 */
export async function GET() {
  const session = await readSessionFromCookies();
  if (!session || session.demo || !session.account) return noStoreJson(EMPTY);
  if (!isCoachStoreConfigured()) return noStoreJson(EMPTY);

  try {
    const activityIds = await listUnreadCoachNoteActivityIds(session.account.id);
    return noStoreJson({
      ok: true,
      count: activityIds.length,
      activityIds,
    });
  } catch (error) {
    if (
      error instanceof CoachStoreError &&
      (error.code === "coach_not_ready" || error.code === "coach_not_configured")
    ) {
      return noStoreJson(EMPTY);
    }
    return noStoreJson(EMPTY);
  }
}
