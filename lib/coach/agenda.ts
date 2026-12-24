import { getEventCoveredDays } from "@/lib/calendar";
import type {
  CoachAthleteOption,
  CoachCalendarActivity,
  CoachCalendarEvent,
} from "@/lib/coach/types";
import type { DateKey } from "@/lib/date-keys";
import type { EventWriteInput } from "@/lib/planning";

/** Keep planned activities for one athlete. A null id keeps every athlete. */
export function filterCoachEventsByAthlete(
  events: readonly CoachCalendarEvent[],
  athletePublicId: string | null,
): CoachCalendarEvent[] {
  if (!athletePublicId) return [...events];
  return events.filter((entry) => entry.athlete.publicId === athletePublicId);
}

/** One accepted athlete and the sessions they have on a day. */
export type CoachAthleteDayPlan = {
  athlete: CoachAthleteOption;
  sessions: CoachCalendarEvent[];
};

export type CoachDayRoster = {
  /** Accepted athletes with at least one session, sorted by name. */
  withSessions: CoachAthleteDayPlan[];
  /** Accepted athletes with nothing planned, sorted by name. */
  withoutSessions: CoachAthleteOption[];
};

/**
 * Today home roster: split accepted athletes into those with sessions on the
 * day and those with nothing planned yet. Each athlete's sessions sort by
 * start time.
 */
export function buildCoachDayRoster(
  athletes: readonly CoachAthleteOption[],
  events: readonly CoachCalendarEvent[],
  day: DateKey,
): CoachDayRoster {
  const sessionsByAthlete = new Map<string, CoachCalendarEvent[]>();
  for (const entry of events) {
    if (!getEventCoveredDays(entry.event).includes(day)) continue;
    const list = sessionsByAthlete.get(entry.athlete.publicId);
    if (list) list.push(entry);
    else sessionsByAthlete.set(entry.athlete.publicId, [entry]);
  }

  const sorted = [...athletes].sort(
    (a, b) =>
      a.name.localeCompare(b.name) || a.publicId.localeCompare(b.publicId),
  );
  const withSessions: CoachAthleteDayPlan[] = [];
  const withoutSessions: CoachAthleteOption[] = [];
  for (const athlete of sorted) {
    const sessions = sessionsByAthlete.get(athlete.publicId) ?? [];
    if (sessions.length === 0) {
      withoutSessions.push(athlete);
      continue;
    }
    sessions.sort(
      (a, b) =>
        a.event.startDateLocal.localeCompare(b.event.startDateLocal) ||
        a.event.name.localeCompare(b.event.name) ||
        a.id.localeCompare(b.id),
    );
    withSessions.push({ athlete, sessions });
  }
  return { withSessions, withoutSessions };
}

/**
 * One planned activity on the coach calendar. The same session sent to
 * several athletes is stored once per athlete, so the calendar groups those
 * rows back into one card with every athlete it shows on.
 */
export type CoachDayGroup = {
  /** Stable key for the activity details, identical across athletes. */
  key: string;
  event: EventWriteInput;
  entries: CoachCalendarEvent[];
};

/** Identity of an activity across athlete copies. */
export function coachPlanGroupKey(event: EventWriteInput): string {
  return JSON.stringify([
    event.category,
    event.type,
    event.name,
    event.description,
    event.startDateLocal,
    event.endDateLocal,
    event.plannedTimeSeconds,
    event.plannedDistanceMeters,
    event.plannedLoad,
  ]);
}

function compareGroups(a: CoachDayGroup, b: CoachDayGroup): number {
  return (
    a.event.startDateLocal.localeCompare(b.event.startDateLocal) ||
    a.event.name.localeCompare(b.event.name) ||
    a.key.localeCompare(b.key)
  );
}

function sortEntries(entries: CoachCalendarEvent[]): CoachCalendarEvent[] {
  return entries.sort(
    (a, b) =>
      a.athlete.name.localeCompare(b.athlete.name) || a.id.localeCompare(b.id),
  );
}

/** Group planned activities by each day they cover within a visible range. */
export function groupCoachEventsByDay(
  events: readonly CoachCalendarEvent[],
  from: DateKey,
  to: DateKey,
): Map<DateKey, CoachDayGroup[]> {
  const byDay = new Map<DateKey, Map<string, CoachDayGroup>>();
  for (const entry of events) {
    const key = coachPlanGroupKey(entry.event);
    for (const day of getEventCoveredDays(entry.event)) {
      if (day < from || day > to) continue;
      let groups = byDay.get(day);
      if (!groups) {
        groups = new Map<string, CoachDayGroup>();
        byDay.set(day, groups);
      }
      const group = groups.get(key);
      if (group) group.entries.push(entry);
      else groups.set(key, { key, event: entry.event, entries: [entry] });
    }
  }
  const result = new Map<DateKey, CoachDayGroup[]>();
  for (const [day, groups] of byDay) {
    const list = Array.from(groups.values()).sort(compareGroups);
    for (const group of list) sortEntries(group.entries);
    result.set(day, list);
  }
  return result;
}

/** Keep completed activities for one athlete. A null id keeps every athlete. */
export function filterCoachActivitiesByAthlete(
  activities: readonly CoachCalendarActivity[],
  athletePublicId: string | null,
): CoachCalendarActivity[] {
  if (!athletePublicId) return [...activities];
  return activities.filter(
    (entry) => entry.athlete.publicId === athletePublicId,
  );
}

/** Group completed athlete activities by their local calendar day. */
export function groupCoachActivitiesByDay(
  activities: readonly CoachCalendarActivity[],
  from: DateKey,
  to: DateKey,
): Map<DateKey, CoachCalendarActivity[]> {
  const byDay = new Map<DateKey, CoachCalendarActivity[]>();
  for (const entry of activities) {
    if (entry.day < from || entry.day > to) continue;
    const list = byDay.get(entry.day);
    if (list) list.push(entry);
    else byDay.set(entry.day, [entry]);
  }
  for (const list of byDay.values()) {
    list.sort(
      (a, b) =>
        a.startDateLocal.localeCompare(b.startDateLocal) ||
        a.athlete.name.localeCompare(b.athlete.name) ||
        a.activityId.localeCompare(b.activityId),
    );
  }
  return byDay;
}

/** Planned activities for one day, grouped across athletes. */
export function groupCoachEventsForDay(
  events: readonly CoachCalendarEvent[],
  day: DateKey,
): CoachDayGroup[] {
  const groups = new Map<string, CoachDayGroup>();
  for (const entry of events) {
    if (!getEventCoveredDays(entry.event).includes(day)) continue;
    const key = coachPlanGroupKey(entry.event);
    const group = groups.get(key);
    if (group) group.entries.push(entry);
    else groups.set(key, { key, event: entry.event, entries: [entry] });
  }
  const list = Array.from(groups.values()).sort(compareGroups);
  for (const group of list) sortEntries(group.entries);
  return list;
}
