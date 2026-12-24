import { listAccountEvents } from "@/lib/account/supabase";
import {
  CoachStoreError,
  isCoachStoreConfigured,
  listCoachCalendarEvents,
} from "@/lib/coach/supabase";
import type { DateKey } from "@/lib/date-keys";
import { toPublicEvents } from "@/lib/intervals/sanitize";
import { intervalsGet, IntervalsRequestError } from "@/lib/intervals/server";
import type { CalendarEventSummary } from "@/lib/intervals/types";
import { eventTouchesRange } from "@/lib/planning";

export type GoogleSyncSourceInput = {
  accountId: string;
  apiKey?: string;
  athleteId?: string;
};

/**
 * Read planned events from the same source the calendar shows: intervals.icu
 * (when connected), account events, and coach-assigned activities.
 */
export async function loadGoogleSyncSourceEvents(
  source: GoogleSyncSourceInput,
  sourceRange: { from: DateKey; to: DateKey },
  signal?: AbortSignal,
): Promise<CalendarEventSummary[]> {
  let sourceEvents: CalendarEventSummary[] = [];
  if (source.apiKey && source.athleteId) {
    const raw = await intervalsGet(
      `/athlete/${encodeURIComponent(source.athleteId)}/events`,
      source.apiKey,
      {
        query: { oldest: sourceRange.from, newest: sourceRange.to },
        signal,
      },
    );
    const events = toPublicEvents(raw);
    if (!events) throw new IntervalsRequestError("invalid_response");
    sourceEvents = events;
  } else {
    const events = await listAccountEvents(source.accountId, 1_000);
    sourceEvents = events.filter((event) => eventTouchesRange(event, sourceRange));
  }
  if (isCoachStoreConfigured()) {
    try {
      const coachEvents = await listCoachCalendarEvents({
        athleteAccountId: source.accountId,
        from: sourceRange.from,
        to: sourceRange.to,
      });
      sourceEvents = [...sourceEvents, ...coachEvents];
    } catch (error) {
      // Do not delete copies when coach plans could not be read.
      if (!(error instanceof CoachStoreError && error.code === "coach_not_ready")) {
        throw error;
      }
    }
  }
  return sourceEvents;
}
