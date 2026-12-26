import type {
  ActivityDetail,
  ActivityInterval,
  ActivityStreams,
  ActivitySummary,
  ActivityZoneBucket,
  ActivityZoneSet,
} from "@/lib/intervals/types";
import { getSportGroup, type SportGroupId } from "@/lib/sports";
import {
  formatDistance,
  formatDuration,
  formatElevation,
  formatPace,
  formatSpeed,
  formatSwimPace,
  formatTemperature,
  type UnitSystem,
} from "@/lib/units";

export type DetailStat = {
  label: string;
  value: string;
  hint?: string;
};

export type DetailStatGroup = {
  id: "overview" | "heartRate" | "power" | "form" | "environment" | "load";
  title: string;
  items: DetailStat[];
};

export type StreamMaximums = {
  maxWatts: number | null;
  maxCadence: number | null;
};

function finiteOrNull(value: number | null | undefined): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function positiveOrNull(value: number | null | undefined): number | null {
  const number = finiteOrNull(value);
  return number !== null && number > 0 ? number : null;
}

function speedPaceLabel(
  speedMps: number | null,
  group: SportGroupId,
  unitSystem: UnitSystem,
): string | null {
  const speed = positiveOrNull(speedMps);
  if (speed === null) return null;
  if (group === "swim") return formatSwimPace(100 / speed, unitSystem);
  return formatPace(1000 / speed, unitSystem);
}

function getSpeedMetricLabels(group: SportGroupId): {
  average: string;
  max: string;
} {
  if (group === "run" || group === "walk" || group === "swim") {
    return { average: "Avg pace", max: "Fastest pace" };
  }
  return { average: "Avg speed", max: "Max speed" };
}

function formatSpeedMetric(
  speedMps: number | null,
  group: SportGroupId,
  unitSystem: UnitSystem,
): string | null {
  if (group === "run" || group === "walk" || group === "swim") {
    return speedPaceLabel(speedMps, group, unitSystem);
  }
  const speed = positiveOrNull(speedMps);
  return speed === null ? null : formatSpeed(speed, unitSystem);
}

/** intervals.icu records run cadence in strides/min; display steps/min. */
export function formatCadence(
  cadence: number | null | undefined,
  group: SportGroupId,
): string | null {
  const value = finiteOrNull(cadence);
  if (value === null || value <= 0) return null;
  if (group === "run" || group === "walk") {
    return `${Math.round(value * 2)} spm`;
  }
  if (group === "swim") return `${Math.round(value)} spm`;
  return `${Math.round(value)} rpm`;
}

function getIntensityFactor(percent: number | null): number | null {
  if (percent === null || percent <= 0) return null;
  return percent > 3 ? percent / 100 : percent;
}

const COMPASS_POINTS = [
  "N",
  "NE",
  "E",
  "SE",
  "S",
  "SW",
  "W",
  "NW",
] as const;

export function formatWindDirection(degrees: number | null): string | null {
  const value = finiteOrNull(degrees);
  if (value === null) return null;
  const normalized = ((value % 360) + 360) % 360;
  const index = Math.round(normalized / 45) % 8;
  return `${COMPASS_POINTS[index]} (${Math.round(normalized)}°)`;
}

function formatDecimal(value: number | null, digits: number): string | null {
  const number = finiteOrNull(value);
  return number === null ? null : number.toFixed(digits);
}

function formatRounded(value: number | null, suffix = ""): string | null {
  const number = finiteOrNull(value);
  return number === null ? null : `${Math.round(number)}${suffix}`;
}

function addIfPresent(
  items: DetailStat[],
  label: string,
  value: string | null,
  hint?: string,
): void {
  if (value === null) return;
  items.push(hint ? { label, value, hint } : { label, value });
}

export function buildHeroStats(
  detail: ActivityDetail,
  unitSystem: UnitSystem,
): DetailStat[] {
  const group = getSportGroup(detail.type);
  const items: DetailStat[] = [];

  if (detail.distanceMeters !== null) {
    items.push({
      label: "Distance",
      value: formatDistance(detail.distanceMeters, unitSystem),
    });
  }
  if (detail.movingTimeSeconds !== null) {
    items.push({
      label: "Moving time",
      value: formatDuration(detail.movingTimeSeconds),
    });
  }

  if (detail.averageWatts !== null) {
    items.push({
      label: "Avg power",
      value: `${Math.round(detail.averageWatts)} W`,
    });
  } else if (detail.averageHeartRate !== null) {
    items.push({
      label: "Avg HR",
      value: `${Math.round(detail.averageHeartRate)} bpm`,
    });
  } else {
    const speed = formatSpeedMetric(
      detail.averageSpeedMps,
      group,
      unitSystem,
    );
    if (speed !== null) {
      items.push({
        label:
          group === "run" || group === "walk" || group === "swim"
            ? "Avg pace"
            : "Avg speed",
        value: speed,
      });
    }
  }

  if (detail.trainingLoad !== null) {
    items.push({
      label: "Training load",
      value: String(Math.round(detail.trainingLoad)),
    });
  } else if (detail.elevationGainMeters !== null) {
    items.push({
      label: "Elevation",
      value: formatElevation(detail.elevationGainMeters, unitSystem),
    });
  }

  return items.slice(0, 4);
}

/**
 * Headline numbers for the activity header strip: up to eight of the
 * summary values the activity actually has, in a fixed order.
 */
export function buildHeaderStats(
  detail: ActivityDetail,
  unitSystem: UnitSystem,
): DetailStat[] {
  const group = getSportGroup(detail.type);
  const items: DetailStat[] = [];
  addIfPresent(
    items,
    "Distance",
    detail.distanceMeters !== null
      ? formatDistance(detail.distanceMeters, unitSystem)
      : null,
  );
  addIfPresent(
    items,
    "Moving time",
    detail.movingTimeSeconds !== null
      ? formatDuration(detail.movingTimeSeconds)
      : null,
  );
  addIfPresent(
    items,
    group === "run" || group === "walk" || group === "swim" ? "Pace" : "Speed",
    formatSpeedMetric(detail.averageSpeedMps, group, unitSystem),
  );
  addIfPresent(
    items,
    "Avg HR",
    detail.averageHeartRate !== null
      ? `${Math.round(detail.averageHeartRate)} bpm`
      : null,
  );
  addIfPresent(
    items,
    "Avg power",
    detail.averageWatts !== null ? `${Math.round(detail.averageWatts)} W` : null,
  );
  addIfPresent(
    items,
    "Climbing",
    detail.elevationGainMeters !== null
      ? formatElevation(detail.elevationGainMeters, unitSystem)
      : null,
  );
  addIfPresent(
    items,
    "Intensity",
    detail.intensityPercent !== null && detail.intensityPercent > 0
      ? `${Math.round(
          detail.intensityPercent > 3
            ? detail.intensityPercent
            : detail.intensityPercent * 100,
        )}%`
      : null,
  );
  addIfPresent(items, "Load", formatRounded(detail.trainingLoad));
  return items.slice(0, 8);
}

export function buildStatGroups(
  detail: ActivityDetail,
  unitSystem: UnitSystem,
  streamMaximums: StreamMaximums = { maxWatts: null, maxCadence: null },
): DetailStatGroup[] {
  const group = getSportGroup(detail.type);
  const groups: DetailStatGroup[] = [];

  // Overview
  const overview: DetailStat[] = [];
  addIfPresent(
    overview,
    "Distance",
    detail.distanceMeters !== null
      ? formatDistance(detail.distanceMeters, unitSystem)
      : null,
  );
  addIfPresent(
    overview,
    "Moving time",
    detail.movingTimeSeconds !== null
      ? formatDuration(detail.movingTimeSeconds)
      : null,
  );
  if (
    detail.elapsedTimeSeconds !== null &&
    detail.elapsedTimeSeconds !== detail.movingTimeSeconds
  ) {
    addIfPresent(
      overview,
      "Elapsed time",
      formatDuration(detail.elapsedTimeSeconds),
    );
  }
  const speedLabels = getSpeedMetricLabels(group);
  addIfPresent(
    overview,
    speedLabels.average,
    formatSpeedMetric(detail.averageSpeedMps, group, unitSystem),
  );
  addIfPresent(
    overview,
    speedLabels.max,
    formatSpeedMetric(detail.maxSpeedMps, group, unitSystem),
  );
  addIfPresent(
    overview,
    "Elevation gain",
    detail.elevationGainMeters !== null
      ? formatElevation(detail.elevationGainMeters, unitSystem)
      : null,
  );
  if (detail.elevationGainMeters !== null && detail.elevationLossMeters !== null) {
    addIfPresent(
      overview,
      "Elevation loss",
      formatElevation(detail.elevationLossMeters, unitSystem),
    );
  }
  addIfPresent(
    overview,
    "Calories",
    detail.calories !== null ? `${Math.round(detail.calories)} kcal` : null,
  );
  if (overview.length > 0) {
    groups.push({ id: "overview", title: "Overview", items: overview });
  }

  // Heart rate
  const heartRate: DetailStat[] = [];
  addIfPresent(
    heartRate,
    "Average HR",
    detail.averageHeartRate !== null
      ? `${Math.round(detail.averageHeartRate)} bpm`
      : null,
  );
  addIfPresent(
    heartRate,
    "Max HR",
    detail.maxHeartRate !== null
      ? `${Math.round(detail.maxHeartRate)} bpm`
      : null,
  );
  addIfPresent(
    heartRate,
    "Decoupling",
    detail.decouplingPercent !== null
      ? `${detail.decouplingPercent.toFixed(1)}%`
      : null,
    "Aerobic drift",
  );
  if (heartRate.length > 0) {
    groups.push({ id: "heartRate", title: "Heart rate", items: heartRate });
  }

  // Power
  const power: DetailStat[] = [];
  const maxWatts = detail.maxWatts ?? streamMaximums.maxWatts;
  addIfPresent(
    power,
    "Average power",
    detail.averageWatts !== null
      ? `${Math.round(detail.averageWatts)} W`
      : null,
  );
  addIfPresent(
    power,
    "Max power",
    maxWatts !== null && maxWatts > 0
      ? `${Math.round(maxWatts)} W`
      : null,
  );
  addIfPresent(
    power,
    "Normalized power",
    detail.weightedAverageWatts !== null
      ? `${Math.round(detail.weightedAverageWatts)} W`
      : null,
  );
  const intensityFactor = getIntensityFactor(detail.intensityPercent);
  if (intensityFactor !== null && detail.averageWatts !== null) {
    addIfPresent(
      power,
      "Intensity factor",
      intensityFactor.toFixed(2),
      detail.intensityPercent !== null
        ? `${Math.round(detail.intensityPercent)}% intensity`
        : undefined,
    );
  }
  const variabilityIndex =
    detail.variabilityIndex ??
    (detail.weightedAverageWatts !== null &&
    detail.averageWatts !== null &&
    detail.averageWatts > 0
      ? detail.weightedAverageWatts / detail.averageWatts
      : null);
  addIfPresent(
    power,
    "Variability index",
    variabilityIndex !== null ? variabilityIndex.toFixed(2) : null,
  );
  addIfPresent(
    power,
    "FTP used",
    detail.ftpWatts !== null ? `${Math.round(detail.ftpWatts)} W` : null,
  );
  const joules =
    detail.joules ??
    (detail.averageWatts !== null && detail.movingTimeSeconds !== null
      ? detail.averageWatts * detail.movingTimeSeconds
      : null);
  addIfPresent(
    power,
    "Work",
    joules !== null ? `${Math.round(joules / 1000)} kJ` : null,
  );
  if (
    detail.averageWatts !== null &&
    detail.weightKg !== null
  ) {
    addIfPresent(
      power,
      "Power-to-weight",
      `${(detail.averageWatts / detail.weightKg).toFixed(2)} W/kg`,
    );
  }
  if (power.length > 0) {
    groups.push({ id: "power", title: "Power", items: power });
  }

  // Cadence and running form
  const form: DetailStat[] = [];
  addIfPresent(form, "Avg cadence", formatCadence(detail.averageCadence, group));
  const maxCadence = detail.maxCadence ?? streamMaximums.maxCadence;
  if (maxCadence !== null && maxCadence > 0) {
    addIfPresent(
      form,
      "Max cadence",
      formatCadence(maxCadence, group),
    );
  }
  if (detail.strideLengthMeters !== null) {
    addIfPresent(
      form,
      "Stride length",
      `${Math.round(detail.strideLengthMeters * 100)} cm`,
    );
  }
  addIfPresent(
    form,
    "Ground contact",
    detail.stanceTimeMs !== null
      ? `${Math.round(detail.stanceTimeMs)} ms`
      : null,
  );
  addIfPresent(
    form,
    "Vertical oscillation",
    detail.verticalOscillationMm !== null
      ? `${detail.verticalOscillationMm.toFixed(1)} mm`
      : null,
  );
  addIfPresent(
    form,
    "Vertical ratio",
    detail.verticalRatio !== null
      ? `${detail.verticalRatio.toFixed(1)}%`
      : null,
  );
  addIfPresent(
    form,
    "Stance balance",
    detail.stanceBalancePercent !== null
      ? `${detail.stanceBalancePercent.toFixed(1)}%`
      : null,
    "Left / right",
  );
  addIfPresent(
    form,
    "Leg spring stiffness",
    detail.legSpringStiffness !== null
      ? `${detail.legSpringStiffness.toFixed(1)} kN/m`
      : null,
  );
  addIfPresent(
    form,
    "Impact loading",
    detail.impactLoadingRate !== null
      ? `${detail.impactLoadingRate.toFixed(1)} BW/s`
      : null,
  );
  if (form.length > 0) {
    groups.push({ id: "form", title: "Cadence & form", items: form });
  }

  // Environment
  const environment: DetailStat[] = [];
  addIfPresent(
    environment,
    "Temperature",
    detail.averageTempC !== null
      ? formatTemperature(detail.averageTempC, unitSystem)
      : null,
    detail.averageTempC !== null ? "From device" : undefined,
  );
  addIfPresent(
    environment,
    "Weather temperature",
    detail.averageWeatherTempC !== null
      ? formatTemperature(detail.averageWeatherTempC, unitSystem)
      : null,
  );
  addIfPresent(
    environment,
    "Feels like",
    detail.averageFeelsLikeC !== null
      ? formatTemperature(detail.averageFeelsLikeC, unitSystem)
      : null,
  );
  addIfPresent(
    environment,
    "Average wind",
    detail.averageWindSpeedMps !== null
      ? formatSpeed(detail.averageWindSpeedMps, unitSystem)
      : null,
    detail.averageWindGustMps !== null
      ? `Gusts ${formatSpeed(detail.averageWindGustMps, unitSystem)}`
      : undefined,
  );
  addIfPresent(
    environment,
    "Wind direction",
    formatWindDirection(detail.prevailingWindDeg),
    detail.headwindPercent !== null || detail.tailwindPercent !== null
      ? [
          detail.headwindPercent !== null
            ? `${Math.round(detail.headwindPercent)}% headwind`
            : null,
          detail.tailwindPercent !== null
            ? `${Math.round(detail.tailwindPercent)}% tailwind`
            : null,
        ]
          .filter(Boolean)
          .join(" · ")
      : undefined,
  );
  addIfPresent(
    environment,
    "Cloud cover",
    detail.averageClouds !== null
      ? `${Math.round(detail.averageClouds)}%`
      : null,
  );
  if (detail.maxRain !== null && detail.maxRain > 0) {
    addIfPresent(
      environment,
      "Rain",
      `${detail.maxRain.toFixed(1)} mm`,
    );
  }
  if (detail.maxSnow !== null && detail.maxSnow > 0) {
    addIfPresent(
      environment,
      "Snow",
      `${detail.maxSnow.toFixed(1)} mm`,
    );
  }
  if (environment.length > 0) {
    groups.push({ id: "environment", title: "Environment", items: environment });
  }

  // Load and effect
  const load: DetailStat[] = [];
  addIfPresent(
    load,
    "Training load",
    formatRounded(detail.trainingLoad),
  );
  if (detail.averageWatts === null) {
    addIfPresent(
      load,
      "Intensity",
      detail.intensityPercent !== null
        ? `${Math.round(detail.intensityPercent)}%`
        : null,
      intensityFactor !== null ? `IF ${intensityFactor.toFixed(2)}` : undefined,
    );
  }
  if (detail.efficiencyFactor !== null) {
    addIfPresent(
      load,
      "Efficiency factor",
      detail.efficiencyFactor.toFixed(2),
    );
  }
  addIfPresent(load, "Power load", formatRounded(detail.powerLoad));
  addIfPresent(load, "HR load", formatRounded(detail.hrLoad));
  addIfPresent(load, "Pace load", formatRounded(detail.paceLoad));
  addIfPresent(
    load,
    "TRIMP",
    formatDecimal(detail.trimp, 1),
  );
  addIfPresent(
    load,
    "Strain score",
    formatDecimal(detail.strainScore, 1),
  );
  if (load.length > 0) {
    groups.push({ id: "load", title: "Load & effect", items: load });
  }

  return groups;
}

export function getZoneSetTitle(set: ActivityZoneSet): string {
  if (set.kind === "heartRate") return "Heart rate";
  if (set.kind === "power") return "Power";
  if (set.paceUnit === "swim") return "Swim pace";
  return set.basis === "gap" ? "Pace (grade-adjusted)" : "Pace";
}

export function getZoneSetUnit(set: ActivityZoneSet): string {
  if (set.kind === "heartRate") return "bpm";
  if (set.kind === "power") return "W";
  return "pace";
}

function paceParts(
  speedMps: number,
  unitSystem: UnitSystem,
  group: SportGroupId,
): { text: string; unit: string } | null {
  const speed = positiveOrNull(speedMps);
  if (speed === null) return null;
  const label =
    group === "swim"
      ? formatSwimPace(100 / speed, unitSystem)
      : formatPace(1000 / speed, unitSystem);
  if (label === "—") return null;
  const [text, unit] = label.split(" ");
  if (!text || !unit) return null;
  return { text, unit };
}

/** A short range label for a zone bucket, such as "143–154 bpm" or "< 165 W". */
export function formatZoneRange(
  set: ActivityZoneSet,
  bucket: ActivityZoneBucket,
  unitSystem: UnitSystem,
  group: SportGroupId,
): string | null {
  if (set.kind === "heartRate") {
    if (bucket.lower !== null && bucket.upper !== null) {
      return `${Math.round(bucket.lower)}–${Math.round(bucket.upper)} bpm`;
    }
    if (bucket.upper !== null) return `≤ ${Math.round(bucket.upper)} bpm`;
    if (bucket.lower !== null) return `≥ ${Math.round(bucket.lower)} bpm`;
    return null;
  }
  if (set.kind === "power") {
    if (bucket.lower !== null && bucket.upper !== null) {
      return `${Math.round(bucket.lower)}–${Math.round(bucket.upper)} W`;
    }
    if (bucket.upper !== null) return `< ${Math.round(bucket.upper)} W`;
    if (bucket.lower !== null) return `> ${Math.round(bucket.lower)} W`;
    return null;
  }

  // Pace zones store speeds in m/s, where a higher speed is a faster pace.
  const paceGroup = set.paceUnit === "swim" ? "swim" : group;
  const lower =
    bucket.lower !== null
      ? paceParts(bucket.lower, unitSystem, paceGroup)
      : null;
  const upper =
    bucket.upper !== null
      ? paceParts(bucket.upper, unitSystem, paceGroup)
      : null;
  if (lower && upper) {
    return `${lower.text}–${upper.text} ${upper.unit}`;
  }
  if (upper) return `Slower than ${upper.text} ${upper.unit}`;
  if (lower) return `Faster than ${lower.text} ${lower.unit}`;
  return null;
}

/** Shortest readable label for a speed or pace, used by the stream readout. */
export function formatStreamSpeed(
  speedMps: number | null,
  group: SportGroupId,
  unitSystem: UnitSystem,
): string | null {
  const speed = positiveOrNull(speedMps);
  if (speed === null) return null;
  if (group === "run" || group === "walk") {
    return formatPace(1000 / speed, unitSystem);
  }
  if (group === "swim") return formatSwimPace(100 / speed, unitSystem);
  return formatSpeed(speed, unitSystem);
}

export function getActivityStreamLabel(group: SportGroupId): {
  title: string;
  unit: string;
} {
  if (group === "run" || group === "walk") return { title: "Pace", unit: "min/km" };
  if (group === "swim") return { title: "Pace", unit: "per 100 m" };
  return { title: "Speed", unit: "km/h" };
}

type StartStamp = { stamp: string; id: string };

function startTuple(activity: {
  id: string;
  startDateLocal: string | null;
  startDate?: string | null;
}): StartStamp | null {
  const stamp = activity.startDateLocal ?? activity.startDate ?? null;
  if (!stamp) return null;
  return { stamp, id: activity.id };
}

function compareStamps(a: StartStamp, b: StartStamp): number {
  return a.stamp.localeCompare(b.stamp) || a.id.localeCompare(b.id);
}

/**
 * Pick the closest older and newer activity from the nearby-activities list.
 * Null when the current start time is missing or no neighbour exists.
 */
export function resolveAdjacentActivities(
  around: readonly ActivitySummary[],
  currentId: string,
  currentStartLocal: string | null,
  currentStartUtc: string | null,
): { previous: ActivitySummary | null; next: ActivitySummary | null } {
  const current: StartStamp | null = currentStartLocal
    ? { stamp: currentStartLocal, id: currentId }
    : currentStartUtc
      ? { stamp: currentStartUtc, id: currentId }
      : null;
  if (!current) return { previous: null, next: null };

  let previous: { activity: ActivitySummary; stamp: StartStamp } | null = null;
  let next: { activity: ActivitySummary; stamp: StartStamp } | null = null;

  for (const activity of around) {
    if (activity.id === currentId) continue;
    const stamp = startTuple(activity);
    if (!stamp) continue;
    const order = compareStamps(stamp, current);
    if (order < 0) {
      if (!previous || compareStamps(stamp, previous.stamp) > 0) {
        previous = { activity, stamp };
      }
    } else if (order > 0) {
      if (!next || compareStamps(stamp, next.stamp) < 0) {
        next = { activity, stamp };
      }
    }
  }

  return {
    previous: previous?.activity ?? null,
    next: next?.activity ?? null,
  };
}

export function formatIntervalType(type: string | null): string | null {
  const value = type?.trim();
  if (!value) return null;
  return value
    .toLowerCase()
    .split(/[\s_-]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

/** Human label for an interval row: its own label, then type, then number. */
export function getIntervalName(
  interval: ActivityInterval,
  index: number,
): string {
  const label = interval.label?.trim();
  if (label) return label;
  return formatIntervalType(interval.type) ?? `Interval ${index + 1}`;
}

export function getActivityDescriptionPreview(
  streams: ActivityStreams | null | undefined,
): string | null {
  if (!streams || streams.time.length < 2) return null;
  const duration = streams.time[streams.time.length - 1] ?? 0;
  return duration > 0 ? formatDuration(duration) : null;
}
