import { getActivityDateKey, getEventStartKey } from "@/lib/calendar";
import type { DateKey } from "@/lib/date-keys";
import type {
  ActivitySummary,
  CalendarEventSummary,
} from "@/lib/intervals/types";
import { getEventCategoryLabel } from "@/lib/planning";
import { getSportLabel } from "@/lib/sports";

export type CalendarSearchResult =
  | {
      kind: "activity";
      id: string;
      title: string;
      date: DateKey | null;
      meta: string;
      activity: ActivitySummary;
    }
  | {
      kind: "event";
      id: string;
      title: string;
      date: DateKey | null;
      meta: string;
      event: CalendarEventSummary;
    };

type Ranked = { result: CalendarSearchResult; rank: number; stamp: string };

function rankMatch(haystack: string, title: string, query: string): number | null {
  const lowerTitle = title.toLowerCase();
  if (lowerTitle.startsWith(query)) return 0;
  if (lowerTitle.includes(query)) return 1;
  if (haystack.includes(query)) return 2;
  return null;
}

/**
 * Find activities and planned events in the loaded calendar window by name,
 * sport, category, or notes. Title matches sort first, then newest date first.
 */
export function searchCalendar(
  activities: readonly ActivitySummary[],
  events: readonly CalendarEventSummary[],
  rawQuery: string,
  limit = 20,
): CalendarSearchResult[] {
  const query = rawQuery.trim().toLowerCase();
  if (query.length === 0) return [];

  const ranked: Ranked[] = [];

  for (const activity of activities) {
    const title = activity.name;
    const sport = getSportLabel(activity.type);
    const haystack = `${title} ${sport} ${activity.type}`.toLowerCase();
    const rank = rankMatch(haystack, title, query);
    if (rank === null) continue;
    ranked.push({
      rank,
      stamp: activity.startDateLocal ?? activity.startDate ?? "",
      result: {
        kind: "activity",
        id: activity.id,
        title,
        date: getActivityDateKey(activity),
        meta: sport,
        activity,
      },
    });
  }

  for (const event of events) {
    const title = event.name;
    const sport = event.type ? getSportLabel(event.type) : "";
    const category = getEventCategoryLabel(event.category);
    const haystack = `${title} ${sport} ${category} ${event.description ?? ""}`.toLowerCase();
    const rank = rankMatch(haystack, title, query);
    if (rank === null) continue;
    ranked.push({
      rank,
      stamp: event.startDateLocal ?? "",
      result: {
        kind: "event",
        id: event.id,
        title,
        date: getEventStartKey(event),
        meta: [sport, category].filter(Boolean).join(" · "),
        event,
      },
    });
  }

  ranked.sort((a, b) => {
    if (a.rank !== b.rank) return a.rank - b.rank;
    const byStamp = b.stamp.localeCompare(a.stamp);
    if (byStamp !== 0) return byStamp;
    const byTitle = a.result.title.localeCompare(b.result.title);
    if (byTitle !== 0) return byTitle;
    return a.result.id.localeCompare(b.result.id);
  });

  return ranked.slice(0, limit).map((item) => item.result);
}
