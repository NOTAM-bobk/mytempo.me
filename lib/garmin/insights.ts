import { isValidDateKey } from "@/lib/date-keys";
import { GarminRequestError, garminGet } from "./server";
import type {
  GarminActivityItem,
  GarminDay,
  GarminInsights,
  GarminProfile,
} from "./types";

export const GARMIN_MAX_RANGE_DAYS = 31;
const DAY_MS = 86_400_000;

type FetchOptions = {
  signal?: AbortSignal;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
};

export function isValidGarminRange(start: string, end: string): boolean {
  if (!isValidDateKey(start) || !isValidDateKey(end) || start > end) {
    return false;
  }
  const startMs = Date.parse(`${start}T00:00:00Z`);
  const endMs = Date.parse(`${end}T00:00:00Z`);
  if (!Number.isFinite(startMs) || !Number.isFinite(endMs)) return false;
  const days = Math.round((endMs - startMs) / DAY_MS) + 1;
  return days >= 1 && days <= GARMIN_MAX_RANGE_DAYS;
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function asNumber(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function asString(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

function roundOrNull(value: number | null, digits = 0): number | null {
  if (value === null) return null;
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

export function emptyGarminDay(date: string): GarminDay {
  return {
    date,
    steps: null,
    stepGoal: null,
    floors: null,
    calories: null,
    restingHeartRate: null,
    minHeartRate: null,
    maxHeartRate: null,
    stress: null,
    bodyBattery: null,
    spo2: null,
    sleepSeconds: null,
    deepSleepSeconds: null,
    lightSleepSeconds: null,
    remSleepSeconds: null,
    awakeSeconds: null,
    sleepScore: null,
    hrv: null,
    hrvWeeklyAvg: null,
    hrvStatus: null,
    hrvBaselineLow: null,
    hrvBaselineHigh: null,
  };
}

export function normalizeGarminSummary(raw: unknown): Partial<GarminDay> | null {
  const record = asRecord(raw);
  const date = asString(record?.calendarDate);
  if (!record || !date || !isValidDateKey(date)) return null;

  const movement = asRecord(record.movement);
  const steps = asRecord(movement?.steps);
  const floors = asRecord(movement?.floorsAscended);
  const energy = asRecord(record.calories);
  const heartRate = asRecord(record.heartRate);
  const stress = asRecord(record.stress);
  const bodyBattery = asRecord(record.bodyBattery);
  const pulseOx = asRecord(record.pulseOx);

  // Garmin v2 summaries split burned calories into active and resting parts.
  // Older payloads keep a single total at the top level.
  const burnedActive = asNumber(energy?.burnedActive);
  const burnedResting = asNumber(energy?.burnedResting);
  const burnedCalories =
    burnedActive !== null || burnedResting !== null
      ? (burnedActive ?? 0) + (burnedResting ?? 0)
      : null;

  return {
    date,
    steps: asNumber(steps?.value),
    stepGoal: asNumber(steps?.goal),
    floors:
      asNumber(floors?.value) ?? asNumber(record.floorsAscended),
    calories:
      burnedCalories ??
      asNumber(record.totalKilocalories) ??
      asNumber(record.activeKilocalories),
    restingHeartRate: asNumber(heartRate?.restingValue),
    minHeartRate: asNumber(heartRate?.minValue),
    maxHeartRate: asNumber(heartRate?.maxValue),
    stress: asNumber(stress?.avgLevel),
    bodyBattery:
      asNumber(bodyBattery?.endOfDayValue) ??
      asNumber(bodyBattery?.latestValue) ??
      asNumber(bodyBattery?.maxValue),
    spo2: asNumber(pulseOx?.avgValue),
  };
}

export function normalizeGarminSleep(raw: unknown): Partial<GarminDay> | null {
  const record = asRecord(raw);
  const date = asString(record?.calendarDate);
  if (!record || !date || !isValidDateKey(date)) return null;

  const sleepScores = asRecord(record.sleepScores);
  const overall = asRecord(sleepScores?.overall);

  return {
    date,
    sleepSeconds: asNumber(record.sleepTimeSeconds),
    deepSleepSeconds: asNumber(record.deepSleepSeconds),
    lightSleepSeconds: asNumber(record.lightSleepSeconds),
    remSleepSeconds: asNumber(record.remSleepSeconds),
    awakeSeconds: asNumber(record.awakeSleepSeconds),
    sleepScore: asNumber(overall?.value) ?? asNumber(record.sleepScore),
  };
}

export function normalizeGarminHrv(raw: unknown): Partial<GarminDay> | null {
  const record = asRecord(raw);
  const date = asString(record?.calendarDate);
  if (!record || !date || !isValidDateKey(date)) return null;

  const baseline = asRecord(record.baseline);
  const status = asString(record.status);
  return {
    date,
    hrv: asNumber(record.lastNightAvg) ?? asNumber(record.weeklyAvg),
    hrvWeeklyAvg: asNumber(record.weeklyAvg),
    hrvStatus: status && status !== "NONE" && status !== "INVALID" ? status : null,
    hrvBaselineLow: asNumber(baseline?.balancedLow),
    hrvBaselineHigh: asNumber(baseline?.balancedUpper),
  };
}

export function normalizeGarminActivity(raw: unknown): GarminActivityItem | null {
  const record = asRecord(raw);
  if (!record) return null;
  const idValue = record.activityId;
  const id =
    typeof idValue === "number" && Number.isFinite(idValue)
      ? String(idValue)
      : asString(idValue);
  const startedAt =
    asString(record.startTimeLocal) ?? asString(record.startTimeGMT);
  if (!id || !startedAt) return null;

  const activityType = asRecord(record.activityType);
  const rawSport = asString(activityType?.typeKey) ?? "other";
  const sport = rawSport.toLowerCase();
  const fallbackName = sport
    .replace(/_/g, " ")
    .replace(/\b\w/g, (char) => char.toUpperCase());

  return {
    id,
    name: asString(record.activityName) ?? fallbackName,
    sport,
    startedAt,
    distanceMeters: asNumber(record.distance),
    durationSeconds: roundOrNull(asNumber(record.duration)),
    movingSeconds: roundOrNull(asNumber(record.movingDuration)),
    averageHeartRate: asNumber(record.averageHR),
    maxHeartRate: asNumber(record.maxHR),
    calories: asNumber(record.calories),
    elevationGainMeters: asNumber(record.elevationGain),
    trainingLoad: asNumber(record.activityTrainingLoad),
    averagePower: asNumber(record.avgPower),
  };
}

export function normalizeGarminProfile(raw: unknown): GarminProfile | null {
  const record = asRecord(raw);
  if (!record) return null;
  return { displayName: asString(record.displayName) };
}

function extractArray(raw: unknown, key?: string): unknown[] {
  if (Array.isArray(raw)) return raw;
  const record = asRecord(raw);
  if (!record) return [];
  if (key) return Array.isArray(record[key]) ? (record[key] as unknown[]) : [];
  return Array.isArray(record.data) ? (record.data as unknown[]) : [];
}

function mergeDay(
  days: Map<string, GarminDay>,
  partial: Partial<GarminDay> | null,
  start: string,
  end: string,
): void {
  if (!partial?.date || partial.date < start || partial.date > end) return;
  const current = days.get(partial.date) ?? emptyGarminDay(partial.date);
  days.set(partial.date, { ...current, ...partial });
}

function pickError(errors: unknown[]): GarminRequestError {
  for (const error of errors) {
    if (
      error instanceof GarminRequestError &&
      (error.kind === "unauthorized" ||
        error.kind === "rate_limited" ||
        error.kind === "network")
    ) {
      return error;
    }
  }
  for (const error of errors) {
    if (error instanceof GarminRequestError && error.kind !== "not_found") {
      return error;
    }
  }
  return new GarminRequestError("upstream");
}

export async function fetchGarminInsights(
  apiKey: string,
  start: string,
  end: string,
  options: FetchOptions = {},
): Promise<GarminInsights> {
  if (!isValidGarminRange(start, end)) {
    throw new GarminRequestError("invalid_response");
  }

  type Result =
    | { ok: true; value: unknown }
    | { ok: false; error: unknown };
  const settle = (promise: Promise<unknown>): Promise<Result> =>
    promise.then(
      (value) => ({ ok: true as const, value }),
      (error: unknown) => ({ ok: false as const, error }),
    );

  // Requests run one after another so Garmin never sees a burst from one load.
  const summary = await settle(
    garminGet("/usersummary-service/v2/dailysummaries", apiKey, {
      ...options,
      query: { startDate: start, endDate: end },
    }),
  );
  const sleep = await settle(
    garminGet("/sleep-service/sleep/dailySleepSummariesByDate", apiKey, {
      ...options,
      query: { startDate: start, endDate: end },
    }),
  );
  const hrv = await settle(
    garminGet(`/hrv-service/hrv/daily/${start}/${end}`, apiKey, options),
  );
  const activities = await settle(
    garminGet("/activitylist-service/activities/search/activities", apiKey, {
      ...options,
      query: {
        start: "0",
        limit: "20",
        startDate: start,
        endDate: end,
        sortOrder: "desc",
      },
    }),
  );
  const profile = await settle(
    garminGet("/userprofile-service/userprofile/settings", apiKey, options),
  );

  const dataResults = [summary, sleep, hrv, activities];
  if (dataResults.every((result) => !result.ok)) {
    throw pickError(
      dataResults.map((result) => (result.ok ? null : result.error)),
    );
  }

  const days = new Map<string, GarminDay>();
  if (summary.ok) {
    for (const item of extractArray(summary.value)) {
      mergeDay(days, normalizeGarminSummary(item), start, end);
    }
  }
  if (sleep.ok) {
    for (const item of extractArray(sleep.value)) {
      mergeDay(days, normalizeGarminSleep(item), start, end);
    }
  }
  if (hrv.ok) {
    for (const item of extractArray(hrv.value, "hrvSummaries")) {
      mergeDay(days, normalizeGarminHrv(item), start, end);
    }
  }

  const activityItems: GarminActivityItem[] = [];
  if (activities.ok) {
    for (const item of extractArray(activities.value)) {
      const normalized = normalizeGarminActivity(item);
      if (normalized) activityItems.push(normalized);
    }
  }
  activityItems.sort((a, b) => b.startedAt.localeCompare(a.startedAt));

  const partial = dataResults.some(
    (result) =>
      !result.ok &&
      !(
        result.error instanceof GarminRequestError &&
        result.error.kind === "not_found"
      ),
  );

  return {
    profile: profile.ok ? normalizeGarminProfile(profile.value) : null,
    range: { start, end },
    days: [...days.values()].sort((a, b) => a.date.localeCompare(b.date)),
    activities: activityItems.slice(0, 20),
    partial,
    fetchedAt: new Date().toISOString(),
  };
}
