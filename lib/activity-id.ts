/**
 * intervals.icu activity ids are short opaque strings (for example
 * `i12345678`). Only allow characters that are safe in a path segment and in
 * the upstream query string.
 */
const ACTIVITY_ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/;

export function isValidActivityId(value: unknown): value is string {
  return typeof value === "string" && ACTIVITY_ID_PATTERN.test(value);
}
