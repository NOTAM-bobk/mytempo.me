/**
 * Calendar entry categories that come from outside zone2.fyi or intervals.icu.
 * They show as read-only entries with their own source label.
 */
export const GOOGLE_TASK_EVENT_CATEGORY = "GOOGLE_TASK";
export const GOOGLE_CALENDAR_EVENT_CATEGORY = "GOOGLE_CALENDAR";
export const TODOIST_EVENT_CATEGORY = "TODOIST";
export const IMPORTED_CALENDAR_EVENT_CATEGORY = "IMPORTED";

export function isExternalCalendarCategory(category: string): boolean {
  return (
    category === GOOGLE_TASK_EVENT_CATEGORY ||
    category === GOOGLE_CALENDAR_EVENT_CATEGORY ||
    category === TODOIST_EVENT_CATEGORY ||
    category === IMPORTED_CALENDAR_EVENT_CATEGORY
  );
}
