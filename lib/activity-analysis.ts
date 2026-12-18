import type { ActivityDetail } from "@/lib/intervals/types";
import { getSportGroup, type SportGroupId } from "@/lib/sports";
import {
  formatDistance,
  formatDuration,
  formatElevation,
  formatPace,
  formatSpeed,
  formatSwimPace,
  formatTemperature,
  formatWeight,
  type UnitSystem,
} from "@/lib/units";

export type StatItem = { label: string; value: string; hint?: string };
export type StatGroup = { id: string; title: string; items: StatItem[] };

export type ZoneDistributionId = "power" | "hr" | "pace";

export type ZoneBar = {
  key: string;
  label: string;
  rangeLabel: string | null;
  seconds: number;
  percent: number;
  colorIndex: number;
};

export type ZoneDistribution = {
  id: ZoneDistributionId;
  title: string;
  zones: ZoneBar[];
  totalSeconds: number;
};

const COMPASS_DIRECTIONS = [
  "N",
  "NE",
  "E",
  "SE",
  "S",
  "SW",
  "W",
  "NW",
] as const;

function int(value: number): string {
  return String(Math.round(value));
}

function fixed(value: number, digits = 1): string {
  return value.toFixed(digits);
}

export function formatWindSpeed(
  metersPerSecond: number | null | undefined,
  system: UnitSystem,
): string {
  if (typeof metersPerSecond !== "number" || !Number.isFinite(metersPerSecond)) {
    return "—";
  }
  if (metersPerSecond < 0) return "—";
  if (system === "imperial") {
    return `${Math.round(metersPerSecond * 2.236_936)} mph`;
  }
  return `${Math.round(metersPerSecond * 3.6)} km/h`;
}

export function formatCompassDirection(
  degrees: number | null | undefined,
): string | null {
  if (typeof degrees !== "number" || !Number.isFinite(degrees)) return null;
  const normalized = ((degrees % 360) + 360) % 360;
  const index = Math.round(normalized / 45) % 8;
  return COMPASS_DIRECTIONS[index] ?? null;
}

function cadenceUnitFor(group: SportGroupId): string {
  if (group === "run" || group === "walk") return "spm";
  if (group === "swim") return "strokes/min";
  return "rpm";
}

/** Grouped stat cards for the activity page. Missing values are hidden. */
export function buildActivityStatGroups(
  detail: ActivityDetail,
  unitSystem: UnitSystem,
): StatGroup[] {
  const group = getSportGroup(detail.type);
  const groups: StatGroup[] = [];

  const overview: StatItem[] = [];
  if (detail.distanceMeters !== null) {
    overview.push({
      label: "Distance",
      value: formatDistance(detail.distanceMeters, unitSystem),
    });
  }
  if (detail.movingTimeSeconds !== null) {
    overview.push({
      label: "Moving time",
      value: formatDuration(detail.movingTimeSeconds),
    });
  }
  if (detail.elapsedTimeSeconds !== null) {
    overview.push({
      label: "Elapsed time",
      value: formatDuration(detail.elapsedTimeSeconds),
    });
  }
  if (detail.averageSpeedMps !== null && detail.averageSpeedMps > 0) {
    if (group === "run" || group === "walk") {
      overview.push({
        label: "Avg pace",
        value: formatPace(1000 / detail.averageSpeedMps, unitSystem),
      });
    } else if (group === "swim") {
      overview.push({
        label: "Avg pace",
        value: formatSwimPace(100 / detail.averageSpeedMps, unitSystem),
      });
    } else {
      overview.push({
        label: "Avg speed",
        value: formatSpeed(detail.averageSpeedMps, unitSystem),
      });
    }
  }
  if (detail.maxSpeedMps !== null && detail.maxSpeedMps > 0) {
    if (group === "run" || group === "walk") {
      overview.push({
        label: "Best pace",
        value: formatPace(1000 / detail.maxSpeedMps, unitSystem),
      });
    } else if (group === "swim") {
      overview.push({
        label: "Best pace",
        value: formatSwimPace(100 / detail.maxSpeedMps, unitSystem),
      });
    } else {
      overview.push({
        label: "Max speed",
        value: formatSpeed(detail.maxSpeedMps, unitSystem),
      });
    }
  }
  if (detail.elevationGainMeters !== null) {
    overview.push({
      label: "Elevation gain",
      value: formatElevation(detail.elevationGainMeters, unitSystem),
    });
  }
  if (detail.elevationLossMeters !== null) {
    overview.push({
      label: "Elevation loss",
      value: formatElevation(detail.elevationLossMeters, unitSystem),
    });
  }
  if (detail.calories !== null) {
    overview.push({ label: "Calories", value: `${int(detail.calories)} kcal` });
  }
  if (detail.averageAltitudeMeters !== null) {
    overview.push({
      label: "Avg altitude",
      value: formatElevation(detail.averageAltitudeMeters, unitSystem),
    });
  }
  if (detail.minAltitudeMeters !== null) {
    overview.push({
      label: "Min altitude",
      value: formatElevation(detail.minAltitudeMeters, unitSystem),
    });
  }
  if (detail.maxAltitudeMeters !== null) {
    overview.push({
      label: "Max altitude",
      value: formatElevation(detail.maxAltitudeMeters, unitSystem),
    });
  }
  if (overview.length > 0) {
    groups.push({ id: "overview", title: "Overview", items: overview });
  }

  const heartRate: StatItem[] = [];
  if (detail.averageHeartRate !== null) {
    heartRate.push({
      label: "Avg HR",
      value: `${int(detail.averageHeartRate)} bpm`,
    });
  }
  if (detail.maxHeartRate !== null) {
    heartRate.push({
      label: "Max HR",
      value: `${int(detail.maxHeartRate)} bpm`,
    });
  }
  if (detail.restingHeartRate !== null) {
    heartRate.push({
      label: "Resting HR",
      value: `${int(detail.restingHeartRate)} bpm`,
    });
  }
  if (detail.lthr !== null) {
    heartRate.push({ label: "LTHR", value: `${int(detail.lthr)} bpm` });
  }
  if (detail.decouplingPercent !== null) {
    heartRate.push({
      label: "Decoupling",
      value: `${fixed(detail.decouplingPercent, 1)}%`,
      hint: "aerobic drift",
    });
  }
  if (heartRate.length > 0) {
    groups.push({ id: "heart-rate", title: "Heart rate", items: heartRate });
  }

  const power: StatItem[] = [];
  if (detail.averageWatts !== null) {
    power.push({ label: "Avg power", value: `${int(detail.averageWatts)} W` });
  }
  if (detail.normalizedPowerWatts !== null) {
    power.push({
      label: "Normalized power",
      value: `${int(detail.normalizedPowerWatts)} W`,
    });
  }
  if (detail.intensityPercent !== null) {
    power.push({
      label: "Intensity",
      value: `${int(detail.intensityPercent)}%`,
      hint: `IF ${fixed(detail.intensityPercent / 100, 2)}`,
    });
  }
  if (detail.variabilityIndex !== null) {
    power.push({
      label: "Variability index",
      value: fixed(detail.variabilityIndex, 2),
    });
  }
  if (detail.ftpWatts !== null) {
    power.push({ label: "FTP used", value: `${int(detail.ftpWatts)} W` });
  }
  if (detail.workKj !== null && detail.workKj > 0) {
    power.push({
      label: "Work",
      value: `${detail.workKj >= 100 ? int(detail.workKj) : fixed(detail.workKj, 1)} kJ`,
    });
  }
  if (detail.wattsPerKg !== null && detail.wattsPerKg > 0) {
    power.push({
      label: "Watts per kg",
      value: `${fixed(detail.wattsPerKg, 2)} W/kg`,
    });
  }
  if (detail.efficiencyFactor !== null) {
    power.push({
      label: "Efficiency factor",
      value: fixed(detail.efficiencyFactor, 2),
    });
  }
  if (power.length > 0) {
    groups.push({ id: "power", title: "Power", items: power });
  }

  const cadence: StatItem[] = [];
  if (detail.averageCadence !== null) {
    cadence.push({
      label: "Avg cadence",
      value: `${int(detail.averageCadence)} ${cadenceUnitFor(group)}`,
    });
  }
  if (detail.averageStrideMeters !== null) {
    cadence.push({
      label: "Stride length",
      value: `${fixed(detail.averageStrideMeters, 2)} m`,
    });
  }
  if (detail.groundContactTimeMs !== null) {
    cadence.push({
      label: "Ground contact",
      value: `${int(detail.groundContactTimeMs)} ms`,
    });
  }
  if (detail.verticalOscillationMm !== null) {
    cadence.push({
      label: "Vertical oscillation",
      value: `${int(detail.verticalOscillationMm)} mm`,
    });
  }
  if (detail.verticalRatioPercent !== null) {
    cadence.push({
      label: "Vertical ratio",
      value: `${fixed(detail.verticalRatioPercent, 1)}%`,
    });
  }
  if (detail.stanceTimeBalancePercent !== null) {
    cadence.push({
      label: "Stance balance",
      value: `${fixed(detail.stanceTimeBalancePercent, 1)}%`,
    });
  }
  if (detail.lrBalancePercent !== null) {
    cadence.push({
      label: "L/R balance",
      value: `${fixed(detail.lrBalancePercent, 1)}%`,
    });
  }
  if (cadence.length > 0) {
    groups.push({
      id: "cadence",
      title: "Cadence & running dynamics",
      items: cadence,
    });
  }

  const environment: StatItem[] = [];
  const primaryTemp = detail.averageTempC ?? detail.averageWeatherTempC;
  if (primaryTemp !== null) {
    environment.push({
      label: "Avg temp",
      value: formatTemperature(primaryTemp, unitSystem),
    });
  }
  if (
    detail.averageWeatherTempC !== null &&
    detail.averageTempC !== null &&
    detail.averageWeatherTempC !== detail.averageTempC
  ) {
    environment.push({
      label: "Weather temp",
      value: formatTemperature(detail.averageWeatherTempC, unitSystem),
    });
  }
  if (detail.averageFeelsLikeC !== null) {
    environment.push({
      label: "Feels like",
      value: formatTemperature(detail.averageFeelsLikeC, unitSystem),
    });
  }
  if (detail.minTempC !== null) {
    environment.push({
      label: "Min temp",
      value: formatTemperature(detail.minTempC, unitSystem),
    });
  }
  if (detail.maxTempC !== null) {
    environment.push({
      label: "Max temp",
      value: formatTemperature(detail.maxTempC, unitSystem),
    });
  }
  if (detail.averageWindSpeedMps !== null) {
    environment.push({
      label: "Wind",
      value: formatWindSpeed(detail.averageWindSpeedMps, unitSystem),
    });
  }
  if (detail.averageWindGustMps !== null) {
    environment.push({
      label: "Wind gusts",
      value: formatWindSpeed(detail.averageWindGustMps, unitSystem),
    });
  }
  const windDirection = formatCompassDirection(detail.prevailingWindDeg);
  if (windDirection) {
    environment.push({
      label: "Wind direction",
      value: windDirection,
      hint: "prevailing",
    });
  }
  if (detail.headwindPercent !== null || detail.tailwindPercent !== null) {
    environment.push({
      label: "Head / tailwind",
      value: `${int(detail.headwindPercent ?? 0)}% / ${int(detail.tailwindPercent ?? 0)}%`,
    });
  }
  if (detail.averageCloudsPercent !== null) {
    environment.push({
      label: "Cloud cover",
      value: `${int(detail.averageCloudsPercent)}%`,
    });
  }
  if (environment.length > 0) {
    groups.push({
      id: "environment",
      title: "Environment",
      items: environment,
    });
  }

  const load: StatItem[] = [];
  if (detail.trainingLoad !== null) {
    load.push({
      label: "Training load",
      value:
        detail.trainingLoad > 0
          ? int(detail.trainingLoad)
          : fixed(detail.trainingLoad, 1),
    });
  }
  if (detail.perceivedExertion !== null) {
    load.push({
      label: "Perceived exertion",
      value: `${fixed(detail.perceivedExertion, 1)} / 10`,
    });
  }
  if (detail.feel !== null) {
    load.push({ label: "Feel", value: `${fixed(detail.feel, 0)} / 5` });
  }
  if (detail.compliance !== null) {
    load.push({
      label: "Compliance",
      value: `${int(detail.compliance)}%`,
    });
  }
  if (detail.polarizationIndex !== null) {
    load.push({
      label: "Polarization index",
      value: fixed(detail.polarizationIndex, 2),
    });
  }
  if (detail.strainScore !== null) {
    load.push({
      label: "Strain score",
      value: fixed(detail.strainScore, 1),
    });
  }
  if (detail.trimp !== null) {
    load.push({ label: "TRIMP", value: fixed(detail.trimp, 1) });
  }
  if (detail.weightKg !== null) {
    load.push({
      label: "Weight",
      value: formatWeight(detail.weightKg, unitSystem),
    });
  }
  if (load.length > 0) {
    groups.push({ id: "load", title: "Load & effect", items: load });
  }

  return groups;
}

function normalizeZoneLabel(id: string, index: number): string {
  const match = /^z?(\d+)$/i.exec(id.trim());
  if (match?.[1]) return `Z${match[1]}`;
  return id.trim() || `Z${index + 1}`;
}

function paceFormatter(
  group: SportGroupId,
  unitSystem: UnitSystem,
): { format: (speedMps: number) => string; suffix: string } {
  if (group === "swim") {
    return {
      format: (speedMps) =>
        formatSwimPace(100 / speedMps, unitSystem).split(" ")[0] ?? "",
      suffix: unitSystem === "imperial" ? "/100yd" : "/100m",
    };
  }
  return {
    format: (speedMps) =>
      formatPace(1000 / speedMps, unitSystem).split(" ")[0] ?? "",
    suffix: unitSystem === "imperial" ? "/mi" : "/km",
  };
}

function buildPowerZoneRanges(
  bounds: number[] | null,
  ftpWatts: number | null,
  count: number,
): (string | null)[] {
  if (!bounds || bounds.length < count) return new Array(count).fill(null);
  const labels: (string | null)[] = [];
  let previousPercent: number | null = null;
  for (let index = 0; index < count; index += 1) {
    const percent = bounds[index];
    if (percent === undefined || !Number.isFinite(percent) || percent <= 0) {
      labels.push(null);
      continue;
    }
    if (percent >= 900) {
      if (ftpWatts && previousPercent !== null) {
        labels.push(`> ${Math.round((previousPercent / 100) * ftpWatts) + 1} W`);
      } else if (previousPercent !== null) {
        labels.push(`> ${Math.round(previousPercent)}% FTP`);
      } else {
        labels.push("Open top zone");
      }
      previousPercent = percent;
      continue;
    }
    if (ftpWatts) {
      const upperWatts = Math.round((percent / 100) * ftpWatts);
      labels.push(
        previousPercent === null
          ? `≤ ${upperWatts} W`
          : `${Math.round((previousPercent / 100) * ftpWatts) + 1}–${upperWatts} W`,
      );
    } else {
      labels.push(
        previousPercent === null
          ? `≤ ${Math.round(percent)}% FTP`
          : `${Math.round(previousPercent)}–${Math.round(percent)}% FTP`,
      );
    }
    previousPercent = percent;
  }
  return labels;
}

function buildHrZoneRanges(
  bounds: number[] | null,
  count: number,
): (string | null)[] {
  if (!bounds || bounds.length < count) return new Array(count).fill(null);
  const labels: (string | null)[] = [];
  let previous: number | null = null;
  for (let index = 0; index < count; index += 1) {
    const upper = bounds[index];
    if (upper === undefined || !Number.isFinite(upper) || upper <= 0) {
      labels.push(null);
      continue;
    }
    const upperBpm = Math.round(upper);
    if (previous === null) {
      labels.push(`≤ ${upperBpm} bpm`);
    } else {
      labels.push(`${previous + 1}–${upperBpm} bpm`);
    }
    previous = upperBpm;
  }
  return labels;
}

function buildPaceZoneRanges(
  bounds: number[] | null,
  thresholdPaceMps: number | null,
  count: number,
  group: SportGroupId,
  unitSystem: UnitSystem,
): (string | null)[] {
  if (
    !bounds ||
    bounds.length < count ||
    thresholdPaceMps === null ||
    thresholdPaceMps <= 0
  ) {
    return new Array(count).fill(null);
  }
  const { format, suffix } = paceFormatter(group, unitSystem);
  const labels: (string | null)[] = [];
  let previousSpeed: number | null = null;
  for (let index = 0; index < count; index += 1) {
    const percent = bounds[index];
    if (percent === undefined || !Number.isFinite(percent) || percent <= 0) {
      labels.push(null);
      continue;
    }
    if (percent >= 900) {
      labels.push(
        previousSpeed !== null && previousSpeed > 0
          ? `faster than ${format(previousSpeed)} ${suffix}`
          : "Open top zone",
      );
      continue;
    }
    const upperSpeed = (thresholdPaceMps * percent) / 100;
    if (!(upperSpeed > 0)) {
      labels.push(null);
      continue;
    }
    if (previousSpeed === null || previousSpeed <= 0) {
      labels.push(`slower than ${format(upperSpeed)} ${suffix}`);
    } else {
      labels.push(`${format(upperSpeed)}–${format(previousSpeed)} ${suffix}`);
    }
    previousSpeed = upperSpeed;
  }
  return labels;
}

/**
 * Zone distributions for power, heart rate and pace. Each bar carries time in
 * seconds and percent of the recorded zone time.
 */
export function buildZoneDistributions(
  detail: ActivityDetail,
  unitSystem: UnitSystem,
): ZoneDistribution[] {
  const group = getSportGroup(detail.type);
  const distributions: ZoneDistribution[] = [];

  const powerTimes = detail.powerZoneTimes;
  if (powerTimes && powerTimes.length > 0) {
    const totalSeconds = powerTimes.reduce((sum, zone) => sum + zone.secs, 0);
    if (totalSeconds > 0) {
      const ranges = buildPowerZoneRanges(
        detail.powerZones,
        detail.ftpWatts,
        powerTimes.length,
      );
      const zones: ZoneBar[] = [];
      powerTimes.forEach((zone, index) => {
        if (zone.secs <= 0) return;
        const label = normalizeZoneLabel(zone.id, index);
        zones.push({
          key: `${zone.id}-${index}`,
          label,
          rangeLabel: ranges[index] ?? null,
          seconds: zone.secs,
          percent: (zone.secs / totalSeconds) * 100,
          colorIndex: (index % 7) + 1,
        });
      });
      if (zones.length > 0) {
        distributions.push({
          id: "power",
          title: "Power zones",
          zones,
          totalSeconds,
        });
      }
    }
  }

  const hrTimes = detail.hrZoneTimes;
  if (hrTimes && hrTimes.length > 0) {
    const totalSeconds = hrTimes.reduce((sum, seconds) => sum + seconds, 0);
    if (totalSeconds > 0) {
      const ranges = buildHrZoneRanges(detail.hrZones, hrTimes.length);
      const zones: ZoneBar[] = [];
      hrTimes.forEach((seconds, index) => {
        if (seconds <= 0) return;
        zones.push({
          key: `hr-${index}`,
          label: `Z${index + 1}`,
          rangeLabel: ranges[index] ?? null,
          seconds,
          percent: (seconds / totalSeconds) * 100,
          colorIndex: (index % 7) + 1,
        });
      });
      if (zones.length > 0) {
        distributions.push({
          id: "hr",
          title: "Heart rate zones",
          zones,
          totalSeconds,
        });
      }
    }
  }

  const paceTimes = detail.paceZoneTimes;
  if (paceTimes && paceTimes.length > 0) {
    const totalSeconds = paceTimes.reduce((sum, seconds) => sum + seconds, 0);
    if (totalSeconds > 0) {
      const ranges = buildPaceZoneRanges(
        detail.paceZones,
        detail.thresholdPaceMps,
        paceTimes.length,
        group,
        unitSystem,
      );
      const zones: ZoneBar[] = [];
      paceTimes.forEach((seconds, index) => {
        if (seconds <= 0) return;
        zones.push({
          key: `pace-${index}`,
          label: `Z${index + 1}`,
          rangeLabel: ranges[index] ?? null,
          seconds,
          percent: (seconds / totalSeconds) * 100,
          colorIndex: (index % 7) + 1,
        });
      });
      if (zones.length > 0) {
        distributions.push({
          id: "pace",
          title: "Pace zones",
          zones,
          totalSeconds,
        });
      }
    }
  }

  return distributions;
}

export function formatPercent(percent: number): string {
  if (!Number.isFinite(percent)) return "0%";
  if (percent > 0 && percent < 10) return `${percent.toFixed(1)}%`;
  return `${Math.round(percent)}%`;
}
