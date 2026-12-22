import { Decoder, Stream, type FitMessages } from "@garmin/fitsdk";
import {
  ActivityFileParseError,
  EMPTY_RAW_TOTALS,
  finiteOrNull,
  normalizeLocalStart,
  type RawActivity,
  type RawSample,
} from "@/lib/activity-files/normalize";

/** FIT epoch is 1989-12-31T00:00:00Z in seconds. */
const FIT_EPOCH_MS = Date.UTC(1989, 11, 31);
const MAX_SAMPLES_READ = 1_000_000;
/** FIT stores GPS positions as 32-bit semicircles. */
const SEMICIRCLES_TO_DEGREES = 180 / 2 ** 31;

function semicirclesToDegrees(value: unknown): number | null {
  const number = finiteOrNull(value);
  if (number === null) return null;
  const degrees = number * SEMICIRCLES_TO_DEGREES;
  return Number.isFinite(degrees) ? degrees : null;
}

function fitTimeToMs(value: unknown): number | null {
  if (value instanceof Date) {
    const ms = value.getTime();
    return Number.isFinite(ms) ? ms : null;
  }
  if (typeof value === "number" && Number.isFinite(value)) {
    return value * 1_000 + FIT_EPOCH_MS;
  }
  return null;
}

/** localDateTime values carry wall-clock time; read UTC parts to keep it. */
function fitLocalStart(value: unknown): string | null {
  if (value instanceof Date) {
    const ms = value.getTime();
    if (!Number.isFinite(ms)) return null;
    return normalizeLocalStart(new Date(ms).toISOString().slice(0, 19));
  }
  if (typeof value === "number" && Number.isFinite(value)) {
    return normalizeLocalStart(
      new Date(value * 1_000 + FIT_EPOCH_MS).toISOString().slice(0, 19),
    );
  }
  return null;
}

function positive(value: unknown): number | null {
  const number = finiteOrNull(value);
  return number !== null && number > 0 ? number : null;
}

function nonNegative(value: unknown): number | null {
  const number = finiteOrNull(value);
  return number !== null && number >= 0 ? number : null;
}

function cleanText(value: unknown, maxLength: number): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.replace(/\s+/g, " ").trim();
  return trimmed.length > 0 ? trimmed.slice(0, maxLength) : null;
}

/**
 * Decode a binary FIT file with Garmin's official FIT JavaScript SDK and
 * return raw samples and device totals for normalization.
 */
export function parseFitActivity(
  bytes: Uint8Array,
  compressed: boolean,
): RawActivity {
  let messages: FitMessages;
  try {
    const stream = Stream.fromByteArray(bytes);
    if (!Decoder.isFIT(stream)) {
      throw new ActivityFileParseError(
        "invalid_file",
        "This file does not look like a FIT file. Check that the upload is a complete activity file.",
      );
    }
    const decoder = new Decoder(stream);
    const result = decoder.read({
      applyScaleAndOffset: true,
      expandSubFields: true,
      expandComponents: true,
      convertTypesToStrings: true,
      convertDateTimesToDates: true,
      includeUnknownData: false,
      mergeHeartRates: true,
    });
    messages = result.messages;
  } catch (error) {
    if (error instanceof ActivityFileParseError) throw error;
    throw new ActivityFileParseError(
      "invalid_file",
      "This FIT file could not be read. It may be damaged or incomplete.",
    );
  }

  const records = messages.recordMesgs ?? [];
  if (records.length === 0 && (messages.sessionMesgs?.length ?? 0) === 0) {
    throw new ActivityFileParseError(
      "too_few_points",
      "This FIT file has no recorded samples. Upload an activity file, not a workout or settings file.",
    );
  }

  const session = messages.sessionMesgs?.[0];
  const activity = messages.activityMesgs?.[0];
  const workout = messages.workoutMesgs?.[0];

  const limited = records.slice(0, MAX_SAMPLES_READ);
  const samples: RawSample[] = limited.map((record) => {
    const hr = positive(record.heartRate);
    const cadenceValue =
      nonNegative(record.cadence) ?? nonNegative(record.fractionalCadence);
    return {
      t: fitTimeToMs(record.timestamp),
      lat: semicirclesToDegrees(record.positionLat),
      lon: semicirclesToDegrees(record.positionLong),
      distance: nonNegative(record.distance),
      hr,
      power: nonNegative(record.power),
      speed: nonNegative(record.enhancedSpeed ?? record.speed),
      cadence: cadenceValue !== null && cadenceValue <= 300 ? cadenceValue : null,
      altitude: finiteOrNull(record.enhancedAltitude ?? record.altitude),
      temp: finiteOrNull(record.temperature),
    };
  });

  const firstRecordStart = samples.find((sample) => sample.t !== null)?.t ?? null;
  const sportParts: string[] = [];
  if (session?.sport !== undefined) sportParts.push(String(session.sport));
  if (session?.subSport !== undefined) sportParts.push(String(session.subSport));
  const title = cleanText(workout?.wktName, 160);

  const startMs = fitTimeToMs(session?.startTime) ?? firstRecordStart;
  const deviceLoad =
    positive(session?.trainingStressScore) ??
    positive(session?.trainingLoadPeak);

  return {
    format: "fit",
    compressed,
    sport: sportParts.length > 0 ? sportParts.join(" ") : null,
    title,
    startMs,
    localStart: fitLocalStart(activity?.localTimestamp),
    samples,
    totals: {
      ...EMPTY_RAW_TOTALS,
      elapsedSeconds: positive(session?.totalElapsedTime),
      movingSeconds: positive(session?.totalTimerTime),
      distanceMeters: positive(session?.totalDistance),
      calories: positive(session?.totalCalories),
      elevationGainMeters: positive(session?.totalAscent),
      averageHeartRate: positive(session?.avgHeartRate),
      maxHeartRate: positive(session?.maxHeartRate),
      averagePowerWatts: positive(session?.avgPower),
      maxPowerWatts: positive(session?.maxPower),
      trainingLoad: deviceLoad,
    },
  };
}
