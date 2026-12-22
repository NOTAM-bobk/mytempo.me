export const SITE_URL = "https://zone2.fyi";
export const SITE_NAME = "zone2.fyi";
export const CONTENT_UPDATED = "2026-12-22";

export function formatContentDate(isoDate: string): string {
  const date = new Date(`${isoDate}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) return isoDate;
  return new Intl.DateTimeFormat("en-US", {
    month: "long",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  }).format(date);
}

export function readingTimeLabel(minutes: number): string {
  return `${minutes} min read`;
}
