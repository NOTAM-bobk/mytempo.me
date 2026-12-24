import { ActivityFileParseError } from "@/lib/activity-files/normalize";
import {
  ACTIVITY_FILE_STREAMS_VERSION,
  type ActivityFileStreams,
  type ActivityFileStreamsPayload,
} from "@/lib/activity-files/types";
import type { ActivityStreams } from "@/lib/intervals/types";

/**
 * Compressed stream blobs.
 *
 * The full-resolution, index-aligned arrays are serialized as JSON and
 * gzip-compressed with the web-standard Compression Streams API, which works
 * in Node, Cloudflare Workers, and browsers. The blob is stored in object
 * storage next to the original file and only downloaded when a chart opens.
 */

export const STREAMS_BLOB_ENCODING = "gzip+json" as const;
const MAX_DECODED_BLOB_BYTES = 64 * 1024 * 1024;

/** Chart responses are thinned to at most this many points. */
export const CHART_MAX_POINTS = 2_400;

async function readStreamBytes(
  stream: ReadableStream<Uint8Array>,
  maxBytes?: number,
): Promise<Uint8Array<ArrayBuffer>> {
  const reader = stream.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    if (!value) continue;
    total += value.byteLength;
    if (maxBytes !== undefined && total > maxBytes) {
      await reader.cancel().catch(() => undefined);
      throw new Error("stream_too_large");
    }
    chunks.push(value);
  }
  const merged = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return merged;
}

function gzipStream(bytes: Uint8Array): ReadableStream<Uint8Array> {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return new Blob([copy])
    .stream()
    .pipeThrough(new CompressionStream("gzip")) as ReadableStream<Uint8Array>;
}

function gunzipStream(bytes: Uint8Array): ReadableStream<Uint8Array> {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return new Blob([copy])
    .stream()
    .pipeThrough(new DecompressionStream("gzip")) as ReadableStream<Uint8Array>;
}

/** Gzip-compress bytes with the standard Compression Streams API. */
export async function gzipBytes(bytes: Uint8Array): Promise<Uint8Array> {
  return readStreamBytes(gzipStream(bytes));
}

/**
 * Gunzip bytes with a size ceiling so a small upload cannot expand into huge
 * memory use. Throws ActivityFileParseError on bad or oversized archives.
 */
export async function gunzipBytes(
  bytes: Uint8Array,
  maxBytes: number,
): Promise<Uint8Array> {
  try {
    return await readStreamBytes(gunzipStream(bytes), maxBytes);
  } catch (error) {
    if (error instanceof Error && error.message === "stream_too_large") {
      throw new ActivityFileParseError(
        "too_large",
        "The unzipped file is too large to read. Use a smaller activity file.",
      );
    }
    throw new ActivityFileParseError(
      "invalid_gzip",
      "This .gz file could not be unzipped. Check that it is a valid gzip file.",
    );
  }
}

/** Encode streams as one gzip-compressed JSON blob. */
export async function encodeStreamsBlob(
  payload: ActivityFileStreamsPayload,
): Promise<Uint8Array> {
  const json = JSON.stringify(payload);
  return gzipBytes(new TextEncoder().encode(json));
}

function nullableSeries(
  value: unknown,
  length: number,
): (number | null)[] | null {
  if (!Array.isArray(value)) return null;
  const result = new Array<number | null>(length).fill(null);
  const count = Math.min(length, value.length);
  for (let index = 0; index < count; index += 1) {
    const item: unknown = value[index];
    if (typeof item === "number" && Number.isFinite(item)) result[index] = item;
  }
  return result;
}

/** Check decoded JSON and build fresh, index-aligned arrays. */
export function sanitizeStreamsPayload(
  value: unknown,
): ActivityFileStreamsPayload | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const record = value as Record<string, unknown>;
  if (record.version !== ACTIVITY_FILE_STREAMS_VERSION) return null;
  const rawStreams = record.streams;
  if (!rawStreams || typeof rawStreams !== "object" || Array.isArray(rawStreams)) {
    return null;
  }
  const streams = rawStreams as Record<string, unknown>;
  const rawTimes = streams.time;
  if (!Array.isArray(rawTimes) || rawTimes.length < 2) return null;
  const time: number[] = [];
  for (const item of rawTimes) {
    if (typeof item !== "number" || !Number.isFinite(item)) return null;
    time.push(item);
  }
  const length = time.length;
  const distance = nullableSeries(streams.distance, length);
  const heartrate = nullableSeries(streams.heartrate, length);
  const watts = nullableSeries(streams.watts, length);
  const speed = nullableSeries(streams.speed, length);
  const cadence = nullableSeries(streams.cadence, length);
  const altitude = nullableSeries(streams.altitude, length);
  const temp = nullableSeries(streams.temp, length);
  const latitude = nullableSeries(streams.latitude, length);
  const longitude = nullableSeries(streams.longitude, length);
  if (
    !distance ||
    !heartrate ||
    !watts ||
    !speed ||
    !cadence ||
    !altitude ||
    !temp ||
    !latitude ||
    !longitude
  ) {
    return null;
  }
  const original =
    typeof record.originalLength === "number" &&
    Number.isFinite(record.originalLength)
      ? Math.max(length, Math.round(record.originalLength))
      : length;
  return {
    version: ACTIVITY_FILE_STREAMS_VERSION,
    originalLength: original,
    streams: {
      time,
      distance,
      heartrate,
      watts,
      speed,
      cadence,
      altitude,
      temp,
      latitude,
      longitude,
    },
  };
}

/** Decode and validate a gzip stream blob. */
export async function decodeStreamsBlob(
  bytes: Uint8Array,
): Promise<ActivityFileStreamsPayload> {
  let raw: Uint8Array;
  try {
    raw = await gunzipBytes(bytes, MAX_DECODED_BLOB_BYTES);
  } catch {
    throw new ActivityFileParseError(
      "invalid_streams",
      "The stored stream data could not be read. Upload the file again.",
    );
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(new TextDecoder().decode(raw));
  } catch {
    throw new ActivityFileParseError(
      "invalid_streams",
      "The stored stream data could not be read. Upload the file again.",
    );
  }
  const payload = sanitizeStreamsPayload(parsed);
  if (!payload) {
    throw new ActivityFileParseError(
      "invalid_streams",
      "The stored stream data could not be read. Upload the file again.",
    );
  }
  return payload;
}

/** Raw sample count, stored time, and index-aligned series without metadata. */
export type ThinnedActivityStreams = Omit<ActivityStreams, "originalLength">;

/**
 * Thin index-aligned streams evenly. The first and last samples are always
 * kept so the time axis spans the whole activity.
 */
export function thinActivityStreams(
  stored: ActivityFileStreams,
  maxPoints: number = CHART_MAX_POINTS,
): ThinnedActivityStreams {
  const count = stored.time.length;
  const limit = Math.max(2, Math.floor(maxPoints));
  const indices: number[] = [];
  if (count <= limit) {
    for (let index = 0; index < count; index += 1) indices.push(index);
  } else {
    const stride = Math.ceil(count / limit);
    for (let index = 0; index < count; index += stride) indices.push(index);
    if (indices[indices.length - 1] !== count - 1) {
      // Keep the response strictly within the limit while always ending on
      // the last sample.
      if (indices.length >= limit) indices.pop();
      indices.push(count - 1);
    }
  }
  const pick = (values: readonly (number | null)[]) =>
    indices.map((index) => values[index] ?? null);

  return {
    time: indices.map((index) => stored.time[index]!),
    distance: pick(stored.distance),
    watts: pick(stored.watts),
    heartrate: pick(stored.heartrate),
    speed: pick(stored.speed),
    cadence: pick(stored.cadence),
    altitude: pick(stored.altitude),
    temp: pick(stored.temp),
    latitude: pick(stored.latitude),
    longitude: pick(stored.longitude),
  };
}

/** Thin a stored a payload to chart-ready streams. */
export function toChartStreams(
  payload: ActivityFileStreamsPayload,
  maxPoints: number = CHART_MAX_POINTS,
): ActivityStreams {
  return {
    originalLength: Math.max(payload.originalLength, payload.streams.time.length),
    ...thinActivityStreams(payload.streams, maxPoints),
  };
}
