import type {
  ActivityFileStatus,
  ActivityFileSummary,
  TrainingLoadSource,
} from "@/lib/activity-files/types";

/** Client-safe display helpers for the activity file library. */

const numberFormat = new Intl.NumberFormat("en-US", {
  maximumFractionDigits: 1,
});

export function formatBytes(bytes: number | null | undefined): string {
  if (typeof bytes !== "number" || !Number.isFinite(bytes) || bytes < 0) {
    return "—";
  }
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  if (bytes < 1024 * 1024) {
    return `${numberFormat.format(bytes / 1024)} KB`;
  }
  return `${numberFormat.format(bytes / (1024 * 1024))} MB`;
}

export function formatSignedOne(value: number): string {
  if (!Number.isFinite(value)) return "—";
  const rounded = Math.round(value * 10) / 10;
  const sign = rounded > 0 ? "+" : rounded < 0 ? "−" : "";
  return `${sign}${Math.abs(rounded).toFixed(1)}`;
}

export function activityFileFormatLabel(
  file: Pick<ActivityFileSummary, "format" | "gzip">,
): string {
  return `${file.format.toUpperCase()}${file.gzip ? " · gzip" : ""}`;
}

/** Short label for a job state, shown next to file rows. */
export function activityFileStatusLabel(status: ActivityFileStatus): string {
  switch (status) {
    case "pending":
      return "Queued";
    case "processing":
      return "Processing";
    case "failed":
      return "Failed";
    default:
      return "Ready";
  }
}

/** Title shown while a file waits for parsing and has no title yet. */
export function displayTitleFromFileName(fileName: string): string {
  const base = fileName
    .replace(/\.gz$/i, "")
    .replace(/\.(fit|gpx|tcx)$/i, "")
    .replace(/[_]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return base.length > 0 ? base.slice(0, 160) : "Activity file";
}

export function trainingLoadSourceLabel(
  source: TrainingLoadSource | null | undefined,
): string | null {
  switch (source) {
    case "device":
      return "From the device";
    case "heart_rate":
      return "Estimated from heart rate";
    case "power":
      return "Estimated from power";
    default:
      return null;
  }
}
