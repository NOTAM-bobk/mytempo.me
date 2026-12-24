/**
 * Power and pace curves from uploaded activity files (server-only).
 *
 * Each ready upload stores its streams as one gzip blob in object storage.
 * This reads those blobs, computes the same per-activity points as the Garmin
 * curve builder, and caches them per file so later requests only read new
 * uploads. Accounts with no intervals.icu or Garmin connection still get
 * curves from their files.
 */
import { listActivityFileRows } from "@/lib/activity-files/db";
import { getStorageObject } from "@/lib/activity-files/object-storage";
import { decodeStreamsBlob } from "@/lib/activity-files/streams";
import type { StoredActivityFile } from "@/lib/activity-files/types";
import {
  buildAthleteCurve,
  computePaceCurvePoints,
  computePowerCurvePoints,
  curveLabel,
  curveSpecRange,
  daysBetweenKeys,
} from "@/lib/curves";
import { isValidDateKey } from "@/lib/date-keys";
import type {
  AthleteCurve,
  CurveKind,
  CurvePoint,
} from "@/lib/intervals/types";
import { TtlCache } from "@/lib/server-cache";
import { getSportGroup } from "@/lib/sports";

/** Stream blobs read for one curve request, shared across both periods. */
const MAX_FILE_CURVE_STREAMS = 12;
/** Runs shorter than this have no useful curve points beyond the easy end. */
const CURVE_RUN_MIN_METERS = 400;
/** Finished uploads do not change, so their points stay cached. */
const CURVE_POINTS_TTL_MS = 12 * 60 * 60 * 1_000;
/** Empty results get a short cache so a late retry can still fill them in. */
const CURVE_EMPTY_TTL_MS = 30 * 60 * 1_000;
const CURVE_CACHE_MAX_ENTRIES = 2_000;
const curvePointsCache = new TtlCache<CurvePoint[]>({
  maxEntries: CURVE_CACHE_MAX_ENTRIES,
});

/** Clear cached per-file curve points. Tests call this between cases. */
export function clearActivityFileCurveCache(): void {
  curvePointsCache.clear();
}

type FileCurveWindow = {
  spec: string;
  oldest: string | null;
  newest: string | null;
  allTime: boolean;
};

function curveWindows(specs: readonly string[]): FileCurveWindow[] | null {
  if (specs.length === 0 || specs.length > 2) return null;
  const windows: FileCurveWindow[] = [];
  for (const spec of specs) {
    if (spec === "all") {
      windows.push({ spec, oldest: null, newest: null, allTime: true });
      continue;
    }
    const range = curveSpecRange(spec);
    if (!range) return null;
    windows.push({
      spec,
      oldest: range.oldest,
      newest: range.newest,
      allTime: false,
    });
  }
  return windows;
}

function dateOf(file: StoredActivityFile): string | null {
  const day = file.startedAtLocal?.slice(0, 10);
  return day && isValidDateKey(day) ? day : null;
}

function matchesKind(file: StoredActivityFile, kind: CurveKind): boolean {
  if (file.status !== "ready") return false;
  if (kind === "power") return getSportGroup(file.sport) === "ride";
  if (getSportGroup(file.sport) !== "run") return false;
  return file.distanceMeters === null || file.distanceMeters >= CURVE_RUN_MIN_METERS;
}

function matchesWindow(file: StoredActivityFile, window: FileCurveWindow): boolean {
  if (window.allTime) return true;
  const date = dateOf(file);
  if (!date || !window.oldest || !window.newest) return false;
  return date >= window.oldest && date <= window.newest;
}

function curvePointsKey(
  accountId: string,
  kind: CurveKind,
  fileId: string,
): string {
  return `${accountId}\0${kind}\0${fileId}`;
}

function newestFirst(a: StoredActivityFile, b: StoredActivityFile): number {
  return (
    (b.startedAtLocal ?? "").localeCompare(a.startedAtLocal ?? "") ||
    b.id.localeCompare(a.id)
  );
}

/** Likely effort quality: average watts for rides, average speed for runs. */
function curveStrength(kind: CurveKind, file: StoredActivityFile): number {
  return kind === "power"
    ? (file.averagePowerWatts ?? 0)
    : (file.averageSpeedMps ?? 0);
}

/** Longest sessions cover the long end of the curve. */
function curveLength(kind: CurveKind, file: StoredActivityFile): number {
  return kind === "power"
    ? (file.movingTimeSeconds ?? file.durationSeconds ?? 0)
    : (file.distanceMeters ?? 0);
}

/**
 * Newest first, then midpoints of the remaining dates, so a few reads are
 * spread across the whole period instead of only its newest end.
 */
function spreadAcrossDates(
  newestFirstFiles: readonly StoredActivityFile[],
): StoredActivityFile[] {
  if (newestFirstFiles.length === 0) return [];
  const spread: StoredActivityFile[] = [newestFirstFiles[0]!];
  const ranges: [number, number][] = [[1, newestFirstFiles.length - 1]];
  for (let head = 0; head < ranges.length; head += 1) {
    const [start, end] = ranges[head]!;
    if (start > end) continue;
    const middle = Math.floor((start + end) / 2);
    spread.push(newestFirstFiles[middle]!);
    ranges.push([start, middle - 1], [middle + 1, end]);
  }
  return spread;
}

/**
 * Order uploads so the next batch is likely to hold best efforts and still
 * covers the whole period: interleave top average power or speed, longest
 * sessions, and sessions spread across the dates.
 */
function orderCurveCandidates(
  kind: CurveKind,
  candidates: readonly StoredActivityFile[],
): StoredActivityFile[] {
  const byStrength = [...candidates].sort(
    (a, b) =>
      curveStrength(kind, b) - curveStrength(kind, a) || newestFirst(a, b),
  );
  const byLength = [...candidates].sort(
    (a, b) => curveLength(kind, b) - curveLength(kind, a) || newestFirst(a, b),
  );
  const byDate = spreadAcrossDates([...candidates].sort(newestFirst));
  const lanes = [byStrength, byLength, byDate];
  const seen = new Set<string>();
  const ordered: StoredActivityFile[] = [];
  for (let round = 0; round < candidates.length; round += 1) {
    for (const lane of lanes) {
      const file = lane[round];
      if (!file || seen.has(file.id)) continue;
      seen.add(file.id);
      ordered.push(file);
    }
  }
  return ordered;
}

/**
 * Build power or pace curves for one or two periods from the account's ready
 * uploaded activity files. Every matching upload is a candidate. Each request
 * reads the next batch of uncached stream blobs, chosen from likely best
 * efforts across the period, and merges every cached file, so later requests
 * keep widening coverage without reading the same blob again.
 */
export async function buildActivityFileCurves(input: {
  accountId: string;
  kind: CurveKind;
  specs: readonly string[];
  signal?: AbortSignal;
}): Promise<AthleteCurve[]> {
  const { accountId, kind, specs, signal } = input;
  const windows = curveWindows(specs);
  if (!windows) return [];

  const rows = await listActivityFileRows(accountId, 500);
  const perWindow = windows.map((window) => ({
    window,
    candidates: rows.filter(
      (file) => matchesKind(file, kind) && matchesWindow(file, window),
    ),
  }));
  if (perWindow.every((entry) => entry.candidates.length === 0)) return [];

  // Cached uploads count toward every window they fall in. An empty cached
  // value marks a file already tried that has no usable curve points.
  const computed = new Map<string, CurvePoint[]>();
  const known = new Set<string>();
  for (const { candidates } of perWindow) {
    for (const file of candidates) {
      if (known.has(file.id)) continue;
      const points = curvePointsCache.get(
        curvePointsKey(accountId, kind, file.id),
      );
      if (points === undefined) continue;
      known.add(file.id);
      if (points.length > 0) computed.set(file.id, points);
    }
  }

  const perWindowBudget = Math.max(
    1,
    Math.floor(MAX_FILE_CURVE_STREAMS / windows.length),
  );
  const planned = new Set<string>();
  const toFetch: StoredActivityFile[] = [];
  for (const { candidates } of perWindow) {
    const uncached = candidates.filter(
      (file) => !known.has(file.id) && !planned.has(file.id),
    );
    let budget = perWindowBudget;
    for (const file of orderCurveCandidates(kind, uncached)) {
      if (budget <= 0) break;
      planned.add(file.id);
      toFetch.push(file);
      budget -= 1;
    }
  }

  for (const file of toFetch) {
    if (signal?.aborted) break;
    const cacheKey = curvePointsKey(accountId, kind, file.id);
    let points: CurvePoint[] = [];
    try {
      const blob = await getStorageObject(file.streamsObjectPath);
      if (!blob) {
        curvePointsCache.set(cacheKey, [], CURVE_EMPTY_TTL_MS);
        continue;
      }
      const payload = await decodeStreamsBlob(blob);
      const streams = payload.streams;
      points =
        kind === "power"
          ? computePowerCurvePoints(streams.time, streams.watts, file.id)
          : computePaceCurvePoints(
              streams.time,
              streams.distance,
              streams.speed,
              file.id,
            );
    } catch {
      // Storage can fail for one blob. Skip it without caching so the next
      // request tries again.
      continue;
    }
    if (points.length > 0) {
      curvePointsCache.set(cacheKey, points, CURVE_POINTS_TTL_MS);
      computed.set(file.id, points);
    } else {
      curvePointsCache.set(cacheKey, [], CURVE_EMPTY_TTL_MS);
    }
  }

  const curves: AthleteCurve[] = [];
  for (const { window, candidates } of perWindow) {
    const used = candidates.filter(
      (file) => (computed.get(file.id)?.length ?? 0) > 0,
    );
    if (used.length === 0) continue;
    const range = curveSpecRange(window.spec);
    const dates = used
      .map(dateOf)
      .filter((date): date is string => date !== null)
      .sort();
    let startDateLocal = range?.oldest ?? dates[0] ?? null;
    let endDateLocal = range?.newest ?? dates[dates.length - 1] ?? null;
    let days: number | null = range?.days ?? null;
    if (window.allTime && dates.length > 0) {
      startDateLocal = dates[0]!;
      endDateLocal = dates[dates.length - 1]!;
      days = daysBetweenKeys(startDateLocal, endDateLocal);
    }
    const curve = buildAthleteCurve(
      window.spec,
      kind,
      used.map((file) => ({
        activityId: file.id,
        points: computed.get(file.id)!,
      })),
      {
        label: window.spec === "all" ? "All time" : curveLabel(window.spec),
        startDateLocal,
        endDateLocal,
        days,
        movingTimeSeconds: Math.round(
          used.reduce(
            (sum, file) => sum + (file.movingTimeSeconds ?? 0),
            0,
          ),
        ),
        trainingLoad: Math.round(
          used.reduce((sum, file) => sum + (file.trainingLoad ?? 0), 0),
        ),
      },
    );
    if (curve) curves.push(curve);
  }
  return curves;
}
