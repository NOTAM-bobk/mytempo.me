import { METERS_PER_KM, METERS_PER_MILE } from "@/lib/units";

/* -------------------------------------------------------------------------- */
/* Race distances                                                             */
/* -------------------------------------------------------------------------- */

export const RACE_DISTANCE_OPTIONS = [
  { id: "800m", label: "800 m", meters: 800 },
  { id: "1500m", label: "1500 m", meters: 1500 },
  { id: "1mi", label: "1 mile", meters: METERS_PER_MILE },
  { id: "3k", label: "3 km", meters: 3_000 },
  { id: "5k", label: "5 km", meters: 5_000 },
  { id: "10k", label: "10 km", meters: 10_000 },
  { id: "15k", label: "15 km", meters: 15_000 },
  { id: "10mi", label: "10 miles", meters: 10 * METERS_PER_MILE },
  { id: "half", label: "Half marathon", meters: 21_097.5 },
  { id: "marathon", label: "Marathon", meters: 42_195 },
] as const;

export type RaceDistanceId = (typeof RACE_DISTANCE_OPTIONS)[number]["id"];

export type RaceDistanceOption = {
  id: RaceDistanceId;
  label: string;
  meters: number;
};

export function getRaceDistance(id: RaceDistanceId): RaceDistanceOption {
  for (const option of RACE_DISTANCE_OPTIONS) {
    if (option.id === id) return option;
  }
  return RACE_DISTANCE_OPTIONS[0];
}

/* -------------------------------------------------------------------------- */
/* Shared physiology constants                                                */
/* -------------------------------------------------------------------------- */

/** D. B. Dill's oxygen cost of climbing: ml of O2 per kg per metre gained. */
export const CLIMB_OXYGEN_COST = 1.31;

/**
 * Downhill running gives back about 45% of the cost of the same climb, so a
 * looped or out-and-back hill charges 55% of the uphill oxygen cost.
 */
export const DOWNHILL_CREDIT = 0.45;

/** Energy released per litre of oxygen used. */
const KCAL_PER_LITER_OXYGEN = 5;

/* -------------------------------------------------------------------------- */
/* VDOT, equivalent races, and training paces (Daniels & Gilbert)             */
/* -------------------------------------------------------------------------- */

/**
 * Oxygen cost of running at a given speed (Daniels & Gilbert).
 * Speed is in metres per minute; the result is ml/kg/min.
 */
export function runningOxygenCost(speedMetersPerMinute: number): number {
  return (
    -4.6 +
    0.182258 * speedMetersPerMinute +
    0.000104 * speedMetersPerMinute ** 2
  );
}

/** Share of VO2 max a runner can hold for a race lasting this many minutes. */
export function sustainableVo2Fraction(minutes: number): number {
  return (
    0.8 +
    0.1894393 * Math.exp(-0.012778 * minutes) +
    0.2989558 * Math.exp(-0.1932605 * minutes)
  );
}

/**
 * Speed (metres per minute) whose running oxygen cost equals the given value.
 * This is the positive root of the Daniels & Gilbert quadratic.
 */
export function speedForOxygenCost(oxygenCost: number): number | null {
  if (!Number.isFinite(oxygenCost)) return null;
  const a = 0.000104;
  const b = 0.182258;
  const c = -(4.6 + oxygenCost);
  const discriminant = b * b - 4 * a * c;
  if (discriminant < 0) return null;
  const speed = (-b + Math.sqrt(discriminant)) / (2 * a);
  return Number.isFinite(speed) && speed > 0 ? speed : null;
}

function rawVdot(distanceMeters: number, timeSeconds: number): number {
  const minutes = timeSeconds / 60;
  const speed = distanceMeters / minutes;
  const vo2 = runningOxygenCost(speed);
  const fraction = sustainableVo2Fraction(minutes);
  return vo2 / fraction;
}

export const VDOT_DISTANCE_MIN_METERS = 800;
export const VDOT_DISTANCE_MAX_METERS = 100_000;
export const VDOT_TIME_MIN_SECONDS = 60;
export const VDOT_TIME_MAX_SECONDS = 86_400;
export const VDOT_MIN = 15;
export const VDOT_MAX = 90;

/**
 * Estimate VDOT (a race-performance VO2 max) from a race distance and time.
 * Returns null for distances or times outside a usable range.
 */
export function estimateVdot(
  distanceMeters: number,
  timeSeconds: number,
): number | null {
  if (!Number.isFinite(distanceMeters) || !Number.isFinite(timeSeconds)) {
    return null;
  }
  if (
    distanceMeters < VDOT_DISTANCE_MIN_METERS ||
    distanceMeters > VDOT_DISTANCE_MAX_METERS
  ) {
    return null;
  }
  if (
    timeSeconds < VDOT_TIME_MIN_SECONDS ||
    timeSeconds > VDOT_TIME_MAX_SECONDS
  ) {
    return null;
  }
  const vdot = rawVdot(distanceMeters, timeSeconds);
  if (!Number.isFinite(vdot) || vdot < VDOT_MIN || vdot > VDOT_MAX) {
    return null;
  }
  return vdot;
}

/** Pace in seconds per kilometre at a given share of VDOT. */
export function vdotPaceSecondsPerKm(
  vdot: number,
  fraction: number,
): number | null {
  if (
    !Number.isFinite(vdot) ||
    !Number.isFinite(fraction) ||
    vdot <= 0 ||
    fraction <= 0
  ) {
    return null;
  }
  const speed = speedForOxygenCost(vdot * fraction);
  if (speed === null) return null;
  return 60_000 / speed;
}

/** Solve for the race time that matches a VDOT at a set distance. */
function equivalentTimeSeconds(
  vdot: number,
  distanceMeters: number,
): number | null {
  let low = 10;
  let high = 60 * 60 * 48;
  if (rawVdot(distanceMeters, low) < vdot) return null;
  if (rawVdot(distanceMeters, high) > vdot) return null;
  for (let step = 0; step < 70; step += 1) {
    const middle = (low + high) / 2;
    if (rawVdot(distanceMeters, middle) > vdot) low = middle;
    else high = middle;
  }
  const result = (low + high) / 2;
  return Number.isFinite(result) ? result : null;
}

export type TrainingPaceZoneId =
  | "easy"
  | "steady"
  | "threshold"
  | "interval"
  | "speed";

export type TrainingPaceZone = {
  id: TrainingPaceZoneId;
  name: string;
  /** Zone number 1–5 for the shared zone colours. */
  zone: number;
  /** Slower end of the band, as a whole percent of VDOT. */
  percentLow: number;
  /** Faster end of the band, as a whole percent of VDOT. */
  percentHigh: number;
  /** Faster pace in the band, in seconds per kilometre. */
  fastSecondsPerKm: number;
  /** Slower pace in the band, in seconds per kilometre. */
  slowSecondsPerKm: number;
  /** How the pace should feel. */
  effort: string;
  /** A session idea that uses the pace. */
  session: string;
};

export type RaceEquivalent = {
  id: "5k" | "10k" | "half" | "marathon";
  label: string;
  distanceMeters: number;
  timeSeconds: number;
};

export type TrainingPacesResult = {
  vdot: number;
  distanceMeters: number;
  timeSeconds: number;
  racePaceSecondsPerKm: number;
  zones: TrainingPaceZone[];
  equivalents: RaceEquivalent[];
};

const TRAINING_PACE_BANDS: readonly {
  id: TrainingPaceZoneId;
  name: string;
  zone: number;
  percentLow: number;
  percentHigh: number;
  effort: string;
  session: string;
}[] = [
  {
    id: "easy",
    name: "Easy / long",
    zone: 1,
    percentLow: 59,
    percentHigh: 74,
    effort: "Conversation pace. This is most of your weekly running.",
    session: "45–75 min easy, then 4 × 20 s strides.",
  },
  {
    id: "steady",
    name: "Sub-threshold",
    zone: 2,
    percentLow: 75,
    percentHigh: 84,
    effort: "Steady and controlled. Close to marathon pace.",
    session: "3 × 10 min steady with 2 min easy jog between.",
  },
  {
    id: "threshold",
    name: "Threshold / tempo",
    zone: 3,
    percentLow: 85,
    percentHigh: 88,
    effort: "Comfortably hard, near the pace you could race for an hour.",
    session: "4 × 6 min at threshold pace with 1 min easy jog.",
  },
  {
    id: "interval",
    name: "Interval / VO₂ max",
    zone: 4,
    percentLow: 95,
    percentHigh: 100,
    effort: "Hard but smooth, like a race that lasts 10 to 12 minutes.",
    session: "5 × 3 min at interval pace with 2–3 min easy jog.",
  },
  {
    id: "speed",
    name: "Speed endurance",
    zone: 5,
    percentLow: 105,
    percentHigh: 110,
    effort: "Fast and relaxed, with full recovery between reps.",
    session: "8 × 20 s fast with 60 s easy, or 8 × 200 m relaxed fast.",
  },
];

const RACE_EQUIVALENT_TARGETS: readonly {
  id: RaceEquivalent["id"];
  label: string;
  meters: number;
}[] = [
  { id: "5k", label: "5K", meters: 5_000 },
  { id: "10k", label: "10K", meters: 10_000 },
  { id: "half", label: "Half marathon", meters: 21_097.5 },
  { id: "marathon", label: "Marathon", meters: 42_195 },
];

/**
 * Build VDOT-based training pace bands, suggested sessions, and equivalent
 * race times from a recent race performance.
 */
export function getTrainingPaces(
  distanceMeters: number,
  timeSeconds: number,
): TrainingPacesResult | null {
  const vdot = estimateVdot(distanceMeters, timeSeconds);
  if (vdot === null) return null;

  const zones: TrainingPaceZone[] = [];
  for (const band of TRAINING_PACE_BANDS) {
    const fast = vdotPaceSecondsPerKm(vdot, band.percentHigh / 100);
    const slow = vdotPaceSecondsPerKm(vdot, band.percentLow / 100);
    if (fast === null || slow === null) continue;
    zones.push({
      id: band.id,
      name: band.name,
      zone: band.zone,
      percentLow: band.percentLow,
      percentHigh: band.percentHigh,
      fastSecondsPerKm: fast,
      slowSecondsPerKm: slow,
      effort: band.effort,
      session: band.session,
    });
  }
  if (zones.length !== TRAINING_PACE_BANDS.length) return null;

  const equivalents: RaceEquivalent[] = [];
  for (const target of RACE_EQUIVALENT_TARGETS) {
    const time = equivalentTimeSeconds(vdot, target.meters);
    if (time === null) return null;
    equivalents.push({
      id: target.id,
      label: target.label,
      distanceMeters: target.meters,
      timeSeconds: time,
    });
  }

  return {
    vdot,
    distanceMeters,
    timeSeconds,
    racePaceSecondsPerKm: timeSeconds / (distanceMeters / METERS_PER_KM),
    zones,
    equivalents,
  };
}

/* -------------------------------------------------------------------------- */
/* Grade-adjusted pace                                                        */
/* -------------------------------------------------------------------------- */

export type GradeAdjustedResult = {
  actualPaceSecondsPerKm: number;
  gapSecondsPerKm: number;
  flatEquivalentSeconds: number;
  elevationGainMeters: number;
  /** Extra oxygen cost of the climb as a percent of the flat running cost. */
  extraOxygenPercent: number;
  /** Seconds per km the hills cost at this pace. Zero on a flat run. */
  paceDeltaSecondsPerKm: number;
  isFlat: boolean;
};

/** Upper effort limit for GAP and calorie estimates, in ml of O2/kg/min. */
export const MAX_EFFORT_VO2 = 120;

/** Pace range for the grade-adjusted pace model, in metres per minute. */
export const GAP_SPEED_MIN_METERS_PER_MINUTE = 40;
export const GAP_SPEED_MAX_METERS_PER_MINUTE = 720;

/**
 * Convert a hilly run into its flat-ground equivalent (grade-adjusted pace).
 * The climb costs 1.31 ml of oxygen per kg per metre climbed. On looped or
 * out-and-back routes, 45% of that cost is credited back for the descent
 * unless `uphillOnly` is set.
 */
export function gradeAdjustedPace({
  distanceMeters,
  timeSeconds,
  elevationGainMeters,
  uphillOnly,
}: {
  distanceMeters: number;
  timeSeconds: number;
  elevationGainMeters: number;
  uphillOnly: boolean;
}): GradeAdjustedResult | null {
  if (
    !Number.isFinite(distanceMeters) ||
    !Number.isFinite(timeSeconds) ||
    !Number.isFinite(elevationGainMeters)
  ) {
    return null;
  }
  if (distanceMeters <= 0 || timeSeconds <= 0 || elevationGainMeters < 0) {
    return null;
  }
  if (elevationGainMeters > distanceMeters) return null;

  const minutes = timeSeconds / 60;
  const flatSpeed = distanceMeters / minutes;
  if (
    flatSpeed < GAP_SPEED_MIN_METERS_PER_MINUTE ||
    flatSpeed > GAP_SPEED_MAX_METERS_PER_MINUTE
  ) {
    return null;
  }

  const flatVo2 = runningOxygenCost(flatSpeed);
  if (!Number.isFinite(flatVo2) || flatVo2 <= 0) return null;

  const effectiveClimb =
    elevationGainMeters * (uphillOnly ? 1 : 1 - DOWNHILL_CREDIT);
  const extraRate = (CLIMB_OXYGEN_COST * effectiveClimb) / minutes;
  const effortVo2 = flatVo2 + extraRate;
  if (!Number.isFinite(effortVo2) || effortVo2 > MAX_EFFORT_VO2) return null;

  const flatEquivalentSpeed = speedForOxygenCost(effortVo2);
  if (flatEquivalentSpeed === null) return null;

  const actualPaceSecondsPerKm = 60_000 / flatSpeed;
  const gapSecondsPerKm = 60_000 / flatEquivalentSpeed;

  return {
    actualPaceSecondsPerKm,
    gapSecondsPerKm,
    flatEquivalentSeconds: (distanceMeters / flatEquivalentSpeed) * 60,
    elevationGainMeters,
    extraOxygenPercent: (extraRate / flatVo2) * 100,
    paceDeltaSecondsPerKm: actualPaceSecondsPerKm - gapSecondsPerKm,
    isFlat: effectiveClimb === 0,
  };
}

/* -------------------------------------------------------------------------- */
/* Track splits                                                               */
/* -------------------------------------------------------------------------- */

/**
 * Lap lengths by lane on a standard 400 m track, measured to World Athletics
 * rules (lane 1 is 400 m, each outer lane adds about 7.67 m).
 */
export const TRACK_LANES = [
  { lane: 1, lapMeters: 400 },
  { lane: 2, lapMeters: 407.67 },
  { lane: 3, lapMeters: 415.33 },
  { lane: 4, lapMeters: 423 },
  { lane: 5, lapMeters: 430.66 },
  { lane: 6, lapMeters: 438.33 },
  { lane: 7, lapMeters: 445.99 },
  { lane: 8, lapMeters: 453.66 },
] as const;

export type TrackLane = (typeof TRACK_LANES)[number]["lane"];

/** Maximum rows returned by `buildTrackSplits`. */
export const TRACK_SPLIT_ROW_LIMIT = 60;
export const TRACK_DISTANCE_MIN_METERS = 10;
export const TRACK_DISTANCE_MAX_METERS = 100_000;
export const TRACK_TIME_MAX_SECONDS = 172_800;

export function trackLapMeters(lane: number): number | null {
  if (!Number.isInteger(lane)) return null;
  const entry = TRACK_LANES.find((item) => item.lane === lane);
  return entry ? entry.lapMeters : null;
}

export type TrackSplitRow = {
  lap: number;
  /** Distance covered on this lap. The last lap can be shorter. */
  distanceMeters: number;
  cumulativeMeters: number;
  lapSeconds: number;
  elapsedSeconds: number;
  isPartial: boolean;
};

export type TrackSplitsResult = {
  lane: TrackLane;
  /** Full lap length for the chosen lane. */
  lapMeters: number;
  /** Distance as a fractional number of laps. */
  laps: number;
  distanceMeters: number;
  timeSeconds: number;
  /** Time per 400 m at the overall pace. */
  split400Seconds: number;
  /** Time for one full lap in the chosen lane at the overall pace. */
  lapSeconds: number;
  rows: TrackSplitRow[];
  /** True when the distance needs more rows than the row limit. */
  truncated: boolean;
};

export function buildTrackSplits(
  distanceMeters: number,
  timeSeconds: number,
  lane: number,
): TrackSplitsResult | null {
  const lapMeters = trackLapMeters(lane);
  if (lapMeters === null) return null;
  if (!Number.isFinite(distanceMeters) || !Number.isFinite(timeSeconds)) {
    return null;
  }
  if (
    distanceMeters < TRACK_DISTANCE_MIN_METERS ||
    distanceMeters > TRACK_DISTANCE_MAX_METERS ||
    timeSeconds <= 0 ||
    timeSeconds > TRACK_TIME_MAX_SECONDS
  ) {
    return null;
  }

  const rows: TrackSplitRow[] = [];
  let covered = 0;
  let elapsed = 0;
  while (
    covered < distanceMeters - 0.001 &&
    rows.length < TRACK_SPLIT_ROW_LIMIT
  ) {
    const remaining = distanceMeters - covered;
    const lapDistance = Math.min(lapMeters, remaining);
    const lapSeconds = (timeSeconds * lapDistance) / distanceMeters;
    covered += lapDistance;
    const isFinal = covered >= distanceMeters - 0.001;
    elapsed = isFinal ? timeSeconds : elapsed + lapSeconds;
    rows.push({
      lap: rows.length + 1,
      distanceMeters: lapDistance,
      cumulativeMeters: Math.min(covered, distanceMeters),
      lapSeconds,
      elapsedSeconds: elapsed,
      isPartial: lapDistance < lapMeters - 0.01,
    });
  }

  return {
    lane: lane as TrackLane,
    lapMeters,
    laps: distanceMeters / lapMeters,
    distanceMeters,
    timeSeconds,
    split400Seconds: (timeSeconds * 400) / distanceMeters,
    lapSeconds: (timeSeconds * lapMeters) / distanceMeters,
    rows,
    truncated: covered < distanceMeters - 0.001,
  };
}

/* -------------------------------------------------------------------------- */
/* Pace band                                                                  */
/* -------------------------------------------------------------------------- */

export const PACE_BAND_STRATEGIES = [
  {
    id: "even",
    label: "Even",
    name: "Even pace",
    description: "One steady pace from start to finish.",
  },
  {
    id: "negative",
    label: "Negative",
    name: "Negative split",
    description: "The second half is 2% faster than the first half.",
  },
  {
    id: "positive",
    label: "Positive",
    name: "Positive split",
    description: "The second half is 2% slower than the first half.",
  },
] as const;

export type PaceBandStrategy = (typeof PACE_BAND_STRATEGIES)[number]["id"];

export const PACE_BAND_SPLIT_OPTIONS = [
  { id: "1km", label: "1 km", meters: 1_000 },
  { id: "1mi", label: "1 mile", meters: METERS_PER_MILE },
  { id: "5km", label: "5 km", meters: 5_000 },
  { id: "5mi", label: "5 miles", meters: 5 * METERS_PER_MILE },
] as const;

export type PaceBandSplitId = (typeof PACE_BAND_SPLIT_OPTIONS)[number]["id"];

export const PACE_BAND_DISTANCE_MIN_METERS = 1_000;
export const PACE_BAND_DISTANCE_MAX_METERS = 200_000;
export const PACE_BAND_TIME_MIN_SECONDS = 60;
export const PACE_BAND_TIME_MAX_SECONDS = 604_800;
export const PACE_BAND_MIN_SPLIT_METERS = 100;
export const PACE_BAND_MAX_SPLITS = 90;

export type PaceBandMarkerKind = "split" | "halfway" | "finish";

export type PaceBandMarker = {
  key: string;
  kind: PaceBandMarkerKind;
  distanceMeters: number;
  elapsedSeconds: number;
};

export type PaceBandSplit = {
  index: number;
  /** Length of this split. The last split can be shorter. */
  distanceMeters: number;
  cumulativeMeters: number;
  segmentSeconds: number;
  elapsedSeconds: number;
  paceSecondsPerKm: number;
};

export type PaceBandResult = {
  distanceMeters: number;
  timeSeconds: number;
  splitMeters: number;
  strategy: PaceBandStrategy;
  averagePaceSecondsPerKm: number;
  splits: PaceBandSplit[];
  markers: PaceBandMarker[];
};

/** Split the finish time into two halves for the chosen pacing plan. */
function halfTimes(
  timeSeconds: number,
  strategy: PaceBandStrategy,
): { firstHalf: number; secondHalf: number } {
  if (strategy === "negative") {
    const firstHalf = timeSeconds / 1.98;
    return { firstHalf, secondHalf: timeSeconds - firstHalf };
  }
  if (strategy === "positive") {
    const secondHalf = timeSeconds / 1.98;
    return { firstHalf: timeSeconds - secondHalf, secondHalf };
  }
  return { firstHalf: timeSeconds / 2, secondHalf: timeSeconds / 2 };
}

/** Elapsed time at a distance, with a steady pace inside each half. */
function paceBandElapsed(
  distanceMeters: number,
  totalDistanceMeters: number,
  totalTimeSeconds: number,
  strategy: PaceBandStrategy,
): number {
  const { firstHalf, secondHalf } = halfTimes(totalTimeSeconds, strategy);
  const halfDistance = totalDistanceMeters / 2;
  if (distanceMeters <= halfDistance) {
    return firstHalf * (distanceMeters / halfDistance);
  }
  return (
    firstHalf +
    secondHalf * ((distanceMeters - halfDistance) / (totalDistanceMeters - halfDistance))
  );
}

/**
 * Build printable pace band markers and splits for a race goal. Supports even,
 * negative, and positive pacing plans, plus an optional halfway marker.
 */
export function buildPaceBand({
  distanceMeters,
  timeSeconds,
  splitMeters,
  strategy,
  includeHalfway = true,
}: {
  distanceMeters: number;
  timeSeconds: number;
  splitMeters: number;
  strategy: PaceBandStrategy;
  includeHalfway?: boolean;
}): PaceBandResult | null {
  if (
    !Number.isFinite(distanceMeters) ||
    !Number.isFinite(timeSeconds) ||
    !Number.isFinite(splitMeters)
  ) {
    return null;
  }
  if (
    distanceMeters < PACE_BAND_DISTANCE_MIN_METERS ||
    distanceMeters > PACE_BAND_DISTANCE_MAX_METERS ||
    timeSeconds < PACE_BAND_TIME_MIN_SECONDS ||
    timeSeconds > PACE_BAND_TIME_MAX_SECONDS ||
    splitMeters < PACE_BAND_MIN_SPLIT_METERS
  ) {
    return null;
  }
  const splitCount = Math.ceil(distanceMeters / splitMeters);
  if (splitCount > PACE_BAND_MAX_SPLITS) return null;

  const splits: PaceBandSplit[] = [];
  for (let index = 1; index <= splitCount; index += 1) {
    const start = Math.min(distanceMeters, (index - 1) * splitMeters);
    const end = Math.min(distanceMeters, index * splitMeters);
    const length = end - start;
    if (length <= 0) continue;
    const startElapsed = paceBandElapsed(
      start,
      distanceMeters,
      timeSeconds,
      strategy,
    );
    const endElapsed =
      end >= distanceMeters - 0.001
        ? timeSeconds
        : paceBandElapsed(end, distanceMeters, timeSeconds, strategy);
    const segmentSeconds = endElapsed - startElapsed;
    splits.push({
      index: splits.length + 1,
      distanceMeters: length,
      cumulativeMeters: end,
      segmentSeconds,
      elapsedSeconds: endElapsed,
      paceSecondsPerKm: segmentSeconds / (length / METERS_PER_KM),
    });
  }

  const markers: PaceBandMarker[] = splits.map((split) => ({
    key: `split-${split.index}`,
    kind:
      Math.abs(split.cumulativeMeters - distanceMeters) < 0.5
        ? "finish"
        : "split",
    distanceMeters: split.cumulativeMeters,
    elapsedSeconds: split.elapsedSeconds,
  }));

  if (includeHalfway && distanceMeters >= 2_000) {
    const halfway = distanceMeters / 2;
    const matching = markers.find(
      (marker) => Math.abs(marker.distanceMeters - halfway) < 5,
    );
    if (matching) {
      if (matching.kind !== "finish") matching.kind = "halfway";
    } else {
      markers.push({
        key: "halfway",
        kind: "halfway",
        distanceMeters: halfway,
        elapsedSeconds: paceBandElapsed(
          halfway,
          distanceMeters,
          timeSeconds,
          strategy,
        ),
      });
      markers.sort((a, b) => a.distanceMeters - b.distanceMeters);
    }
  }

  return {
    distanceMeters,
    timeSeconds,
    splitMeters,
    strategy,
    averagePaceSecondsPerKm: timeSeconds / (distanceMeters / METERS_PER_KM),
    splits,
    markers,
  };
}

/* -------------------------------------------------------------------------- */
/* Running calories                                                           */
/* -------------------------------------------------------------------------- */

/**
 * Running MET values from the 2024 Compendium of Physical Activities, keyed
 * by speed in miles per hour. Values between anchors are interpolated.
 */
export const RUNNING_MET_ANCHORS = [
  { mph: 3.7, mets: 3.3 },
  { mph: 4.1, mets: 6.5 },
  { mph: 4.55, mets: 7.8 },
  { mph: 5.1, mets: 8.5 },
  { mph: 5.65, mets: 9.0 },
  { mph: 6.15, mets: 9.3 },
  { mph: 6.7, mets: 10.5 },
  { mph: 7.0, mets: 11.0 },
  { mph: 7.5, mets: 11.8 },
  { mph: 8.0, mets: 12.0 },
  { mph: 8.6, mets: 12.5 },
  { mph: 9.0, mets: 13.0 },
  { mph: 9.45, mets: 14.8 },
  { mph: 10.0, mets: 14.8 },
  { mph: 11.0, mets: 16.8 },
  { mph: 12.0, mets: 18.5 },
  { mph: 13.0, mets: 19.8 },
  { mph: 14.0, mets: 23.0 },
] as const;

/** MET value for running at a speed in km/h (3.3 below the table, 23 above). */
export function runningMets(speedKmh: number): number | null {
  if (!Number.isFinite(speedKmh) || speedKmh <= 0) return null;
  const mph = speedKmh / 1.609344;
  const first = RUNNING_MET_ANCHORS[0];
  const last = RUNNING_MET_ANCHORS[RUNNING_MET_ANCHORS.length - 1];
  if (!first || !last) return null;
  if (mph <= first.mph) return first.mets;
  if (mph >= last.mph) return last.mets;
  for (let index = 1; index < RUNNING_MET_ANCHORS.length; index += 1) {
    const previous = RUNNING_MET_ANCHORS[index - 1];
    const next = RUNNING_MET_ANCHORS[index];
    if (!previous || !next) continue;
    if (mph <= next.mph) {
      const share = (mph - previous.mph) / (next.mph - previous.mph);
      return previous.mets + (next.mets - previous.mets) * share;
    }
  }
  return last.mets;
}

export type RunningCaloriesResult = {
  totalKcal: number;
  flatKcal: number;
  climbKcal: number;
  /** Total burn minus the energy the runner would use at rest. */
  netKcal: number;
  kilojoules: number;
  /** Average gross METs for the whole session, climb included. */
  mets: number;
  flatMets: number;
  durationHours: number;
  speedKmh: number;
  paceSecondsPerKm: number;
  distanceMeters: number;
  timeSeconds: number;
};

export const CALORIE_WEIGHT_MIN_KG = 25;
export const CALORIE_WEIGHT_MAX_KG = 300;
export const CALORIE_DISTANCE_MIN_METERS = 100;
export const CALORIE_DISTANCE_MAX_METERS = 500_000;
export const CALORIE_TIME_MIN_SECONDS = 30;
export const CALORIE_TIME_MAX_SECONDS = 172_800;
export const RUNNING_SPEED_MIN_KMH = 4;
export const RUNNING_SPEED_MAX_KMH = 30;

/**
 * Estimate running energy use from weight, pace, and elevation gain. Flat
 * running uses the 2024 Compendium MET values; climbing adds the same Dill
 * oxygen cost used by the GAP calculator.
 */
export function runningCalories({
  weightKg,
  distanceMeters,
  timeSeconds,
  elevationGainMeters = 0,
  uphillOnly = false,
}: {
  weightKg: number;
  distanceMeters: number;
  timeSeconds: number;
  elevationGainMeters?: number;
  uphillOnly?: boolean;
}): RunningCaloriesResult | null {
  if (
    !Number.isFinite(weightKg) ||
    !Number.isFinite(distanceMeters) ||
    !Number.isFinite(timeSeconds) ||
    !Number.isFinite(elevationGainMeters)
  ) {
    return null;
  }
  if (weightKg < CALORIE_WEIGHT_MIN_KG || weightKg > CALORIE_WEIGHT_MAX_KG) {
    return null;
  }
  if (
    distanceMeters < CALORIE_DISTANCE_MIN_METERS ||
    distanceMeters > CALORIE_DISTANCE_MAX_METERS
  ) {
    return null;
  }
  if (
    timeSeconds < CALORIE_TIME_MIN_SECONDS ||
    timeSeconds > CALORIE_TIME_MAX_SECONDS
  ) {
    return null;
  }
  if (elevationGainMeters < 0 || elevationGainMeters > distanceMeters) {
    return null;
  }

  const hours = timeSeconds / 3600;
  const speedKmh = distanceMeters / 1_000 / hours;
  if (speedKmh < RUNNING_SPEED_MIN_KMH || speedKmh > RUNNING_SPEED_MAX_KMH) {
    return null;
  }
  const flatMets = runningMets(speedKmh);
  if (flatMets === null) return null;

  const flatKcal = flatMets * weightKg * hours;
  const effectiveClimb =
    elevationGainMeters * (uphillOnly ? 1 : 1 - DOWNHILL_CREDIT);
  // One MET is 3.5 ml of oxygen per kg per minute. Use the same effort
  // ceiling as the GAP calculator so unusual climbs stay in a usable range.
  const effortVo2 =
    flatMets * 3.5 + (CLIMB_OXYGEN_COST * effectiveClimb) / (timeSeconds / 60);
  if (!Number.isFinite(effortVo2) || effortVo2 > MAX_EFFORT_VO2) return null;
  const climbKcal =
    (CLIMB_OXYGEN_COST * effectiveClimb * weightKg * KCAL_PER_LITER_OXYGEN) /
    1_000;
  const totalKcal = flatKcal + climbKcal;
  const restingKcal = weightKg * hours;

  return {
    totalKcal,
    flatKcal,
    climbKcal,
    netKcal: Math.max(0, totalKcal - restingKcal),
    kilojoules: totalKcal * 4.184,
    mets: totalKcal / restingKcal,
    flatMets,
    durationHours: hours,
    speedKmh,
    paceSecondsPerKm: timeSeconds / (distanceMeters / METERS_PER_KM),
    distanceMeters,
    timeSeconds,
  };
}
