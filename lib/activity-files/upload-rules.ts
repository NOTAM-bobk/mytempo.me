/** Client-safe rules for the activity file library upload form and API. */

/** Largest activity file accepted by the file library (before unzip). */
export const ACTIVITY_FILE_LIBRARY_MAX_BYTES = 15 * 1024 * 1024;
export const ACTIVITY_FILE_LIBRARY_MAX_LABEL = "15 MB";

/** File extensions the file library can parse directly. */
export const ACTIVITY_FILE_LIBRARY_EXTENSIONS = [
  ".fit",
  ".fit.gz",
  ".gpx",
  ".gpx.gz",
  ".tcx",
  ".tcx.gz",
] as const;

export const ACTIVITY_FILE_LIBRARY_ACCEPT =
  ACTIVITY_FILE_LIBRARY_EXTENSIONS.join(",");

export const ACTIVITY_FILE_TITLE_MAX = 160;

const ACTIVITY_FILE_ID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function isValidActivityFileId(value: string): boolean {
  return ACTIVITY_FILE_ID_PATTERN.test(value);
}

/** True when the file name has an extension the library can parse. */
export function isSupportedActivityFileName(fileName: string): boolean {
  const lower = fileName.trim().toLowerCase();
  return ACTIVITY_FILE_LIBRARY_EXTENSIONS.some((extension) =>
    lower.endsWith(extension),
  );
}

/**
 * Check a chosen file before upload. Returns a user-facing message, or null
 * when the file can be sent to `/api/activity-files`.
 */
export function validateActivityFileLibraryFile(
  file: { name: string; size: number } | null | undefined,
): string | null {
  if (!file || file.name.trim().length === 0) {
    return "Choose a FIT, GPX, or TCX file to upload.";
  }
  const lower = file.name.trim().toLowerCase();
  if (lower.endsWith(".zip")) {
    return "Unzip the ZIP file first, then upload the FIT, GPX, or TCX file inside.";
  }
  if (!isSupportedActivityFileName(lower)) {
    return "Use a FIT, GPX, or TCX file, optionally compressed with .gz.";
  }
  if (file.size <= 0) {
    return "The file is empty.";
  }
  if (file.size > ACTIVITY_FILE_LIBRARY_MAX_BYTES) {
    return `The file is too large. Use a file up to ${ACTIVITY_FILE_LIBRARY_MAX_LABEL}.`;
  }
  return null;
}

/** Trim and check the optional title typed in the upload form. */
export function cleanActivityFileTitle(
  raw: string | null | undefined,
): { ok: true; value: string | null } | { ok: false; message: string } {
  if (raw === null || raw === undefined) return { ok: true, value: null };
  const trimmed = raw.replace(/\s+/g, " ").trim();
  if (trimmed.length === 0) return { ok: true, value: null };
  if (trimmed.length > ACTIVITY_FILE_TITLE_MAX) {
    return {
      ok: false,
      message: `Keep the title to ${ACTIVITY_FILE_TITLE_MAX} characters or fewer.`,
    };
  }
  return { ok: true, value: trimmed };
}

/**
 * Keep a safe display and download name for the original file: no path
 * separators, control characters, or long tails.
 */
export function sanitizeActivityFileName(raw: string): string {
  const base = raw
    .split(/[\\/]/)
    .pop()!
    .replace(/[\u0000-\u001f\u007f]/g, "")
    .trim();
  const safe = base.length > 0 ? base : "activity";
  if (safe.length <= 120) return safe;
  const lower = safe.toLowerCase();
  const extension = [".fit.gz", ".gpx.gz", ".tcx.gz", ".fit", ".gpx", ".tcx"].find(
    (item) => lower.endsWith(item),
  );
  if (!extension) return safe.slice(0, 120);
  return `${safe.slice(0, 120 - extension.length)}${extension}`;
}
