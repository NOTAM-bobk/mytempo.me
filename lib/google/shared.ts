/**
 * Google connection constants shared by server and browser code. Kept free of
 * server imports so client components can validate time zones and IDs.
 */

export const GOOGLE_CALENDAR_ID_PATTERN = /^[\x21-\x7E]{1,256}$/;
export const GOOGLE_TASK_LIST_ID_PATTERN = /^[\x21-\x7E]{1,1024}$/;
export const GOOGLE_TIME_ZONE_PATTERN = /^[A-Za-z0-9_+\-/]{1,64}$/;
export const GOOGLE_PRIMARY_CALENDAR_ID = "primary";
/** Most Google calendars the calendar can overlay at the same time. */
export const MAX_GOOGLE_OVERLAY_CALENDARS = 10;

export type GoogleCalendarOption = {
  id: string;
  name: string;
  primary: boolean;
  accessRole: string | null;
};

export function normalizeGoogleCalendarId(value: unknown): string | null {
  return typeof value === "string" && GOOGLE_CALENDAR_ID_PATTERN.test(value)
    ? value
    : null;
}

export function normalizeGoogleTaskListId(value: unknown): string | null {
  return typeof value === "string" && GOOGLE_TASK_LIST_ID_PATTERN.test(value)
    ? value
    : null;
}

/** A valid IANA time zone name such as Europe/Berlin, or null. */
export function normalizeGoogleTimeZone(value: unknown): string | null {
  if (typeof value !== "string" || !GOOGLE_TIME_ZONE_PATTERN.test(value)) {
    return null;
  }
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: value }).format(0);
    return value;
  } catch {
    return null;
  }
}

/** The viewer's browser time zone when it is a valid IANA name. */
export function browserTimeZone(): string | null {
  if (typeof Intl === "undefined") return null;
  try {
    return normalizeGoogleTimeZone(Intl.DateTimeFormat().resolvedOptions().timeZone);
  } catch {
    return null;
  }
}
