import { parseFitActivity } from "@/lib/activity-files/fit-parser";
import { parseGpxActivity } from "@/lib/activity-files/gpx-parser";
import {
  ActivityFileParseError,
  normalizeActivity,
  type ParsedActivityFile,
  type RawActivity,
} from "@/lib/activity-files/normalize";
import { gunzipBytes } from "@/lib/activity-files/streams";
import { parseTcxActivity } from "@/lib/activity-files/tcx-parser";
import type { ActivityFileFormat } from "@/lib/activity-files/types";
import { decodeXmlText } from "@/lib/activity-files/xml";

/** Largest uncompressed activity payload the parser will read. */
export const MAX_UNCOMPRESSED_ACTIVITY_BYTES = 64 * 1024 * 1024;

/** Original-file format from the file name, or null when it is not one. */
export function formatFromFileName(
  fileName: string,
): ActivityFileFormat | null {
  const lower = fileName.trim().toLowerCase();
  if (lower.endsWith(".fit.gz") || lower.endsWith(".fit")) return "fit";
  if (lower.endsWith(".gpx.gz") || lower.endsWith(".gpx")) return "gpx";
  if (lower.endsWith(".tcx.gz") || lower.endsWith(".tcx")) return "tcx";
  return null;
}

/** Content type used when the original file is downloaded again. */
export function originalFileContentType(
  format: ActivityFileFormat,
  gzip: boolean,
): string {
  if (gzip) return "application/gzip";
  if (format === "gpx") return "application/gpx+xml";
  if (format === "tcx") return "application/vnd.garmin.tcx+xml";
  return "application/octet-stream";
}

function detectFormat(
  bytes: Uint8Array,
  hint: ActivityFileFormat | null,
): ActivityFileFormat {
  if (bytes.byteLength >= 12) {
    const signature = String.fromCharCode(
      bytes[8] ?? 0,
      bytes[9] ?? 0,
      bytes[10] ?? 0,
      bytes[11] ?? 0,
    );
    if (signature === ".FIT") return "fit";
  }
  const head = new TextDecoder("utf-8", { fatal: false })
    .decode(bytes.subarray(0, Math.min(bytes.byteLength, 4_096)))
    .toLowerCase();
  if (head.includes("<gpx")) return "gpx";
  if (head.includes("<trainingcenterdatabase")) return "tcx";
  if (hint === "fit") return "fit";
  if (hint && head.trimStart().startsWith("<")) return hint;
  throw new ActivityFileParseError(
    "invalid_file",
    "This file is not a readable FIT, GPX, or TCX activity file.",
  );
}

/**
 * Parse an uploaded activity file into clean, index-aligned arrays and a
 * summary. Handles plain and gzip-compressed FIT, GPX, and TCX files.
 */
export async function parseActivityFile(input: {
  bytes: Uint8Array;
  fileName: string;
}): Promise<ParsedActivityFile> {
  const bytes = input.bytes;
  if (bytes.byteLength === 0) {
    throw new ActivityFileParseError("empty_file", "The file is empty.");
  }
  const lower = input.fileName.trim().toLowerCase();
  if (lower.endsWith(".zip")) {
    throw new ActivityFileParseError(
      "unsupported_format",
      "Unzip the ZIP file first, then upload the FIT, GPX, or TCX file inside.",
    );
  }

  const nameFormat = formatFromFileName(lower);
  const nameSaysGzip = lower.endsWith(".gz");
  const looksGzip =
    bytes.byteLength >= 2 && bytes[0] === 0x1f && bytes[1] === 0x8b;

  if (!nameFormat && !looksGzip) {
    throw new ActivityFileParseError(
      "unsupported_format",
      "Use a FIT, GPX, or TCX file, optionally compressed with .gz.",
    );
  }

  let payload = bytes;
  if (looksGzip) {
    payload = await gunzipBytes(bytes, MAX_UNCOMPRESSED_ACTIVITY_BYTES);
  } else if (nameSaysGzip) {
    throw new ActivityFileParseError(
      "invalid_gzip",
      "This .gz file is not gzip-compressed. Upload the original file instead.",
    );
  }
  if (payload.byteLength === 0) {
    throw new ActivityFileParseError("empty_file", "The file is empty.");
  }

  const compressed = looksGzip;
  const format = detectFormat(payload, nameFormat);
  let raw: RawActivity;
  if (format === "fit") {
    raw = parseFitActivity(payload, compressed);
  } else if (format === "gpx") {
    raw = parseGpxActivity({ text: decodeXmlText(payload), compressed });
  } else {
    raw = parseTcxActivity({ text: decodeXmlText(payload), compressed });
  }
  return normalizeActivity(raw);
}
