export type UnitSystem = "metric" | "imperial";

export const METERS_PER_KM = 1_000;
export const METERS_PER_MILE = 1_609.344;
export const METERS_PER_FOOT = 0.3048;
const FEET_PER_METER = 3.280_839_895;
export const POUNDS_PER_KG = 2.204_622_622;

export type UnitProfileHints = {
  measurementPreference?: string | null;
  weightPrefLb?: boolean | null;
  fahrenheit?: boolean | null;
};

const numberFormat = new Intl.NumberFormat("en-US");

function usableNumber(value: number | null | undefined): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

/**
 * Pick a starting unit system from the athlete's intervals.icu profile.
 * Any explicit choice in Settings always wins over this value.
 */
export function inferUnitSystem(hints?: UnitProfileHints | null): UnitSystem {
  const preference = hints?.measurementPreference?.trim().toLowerCase() ?? "";

  if (
    preference.includes("feet") ||
    preference.includes("mile") ||
    preference.includes("imperial") ||
    preference === "ft"
  ) {
    return "imperial";
  }

  if (
    preference.includes("meter") ||
    preference.includes("metre") ||
    preference.includes("metric") ||
    preference.includes("km")
  ) {
    return "metric";
  }

  if (hints?.weightPrefLb === true || hints?.fahrenheit === true) {
    return "imperial";
  }

  return "metric";
}

export function resolveUnitSystem(
  preference: UnitSystem | null | undefined,
  hints?: UnitProfileHints | null,
): UnitSystem {
  return preference ?? inferUnitSystem(hints);
}

/** Distance label for form inputs: km for metric, mi for imperial. */
export function distanceUnitLabel(system: UnitSystem): "km" | "mi" {
  return system === "imperial" ? "mi" : "km";
}

/** Convert a distance typed in display units into metres. */
export function displayDistanceToMeters(
  value: number,
  system: UnitSystem,
): number {
  return system === "imperial" ? value * METERS_PER_MILE : value * METERS_PER_KM;
}

/** Convert metres into a display-unit value for a form input. */
export function metersToDisplayDistance(
  meters: number,
  system: UnitSystem,
): number {
  return system === "imperial" ? meters / METERS_PER_MILE : meters / METERS_PER_KM;
}

export function formatDistance(
  meters: number | null | undefined,
  system: UnitSystem,
): string {
  const value = usableNumber(meters);
  if (value === null || value < 0) return "—";

  if (system === "imperial") {
    return `${(value / METERS_PER_MILE).toFixed(2)} mi`;
  }

  if (value < METERS_PER_KM) {
    return `${numberFormat.format(Math.round(value))} m`;
  }

  return `${(value / METERS_PER_KM).toFixed(2)} km`;
}

export function formatElevation(
  meters: number | null | undefined,
  system: UnitSystem,
): string {
  const value = usableNumber(meters);
  if (value === null) return "—";

  if (system === "imperial") {
    return `${numberFormat.format(Math.round(value * FEET_PER_METER))} ft`;
  }

  return `${numberFormat.format(Math.round(value))} m`;
}

function trimOneDecimal(value: number): string {
  return value.toFixed(1).replace(/\.0$/, "");
}

/** Compact distance for chips and summaries, e.g. "5.2 km" or "10 mi". */
export function formatDistanceShort(
  meters: number | null | undefined,
  system: UnitSystem,
): string {
  const value = usableNumber(meters);
  if (value === null || value < 0) return "—";

  if (system === "imperial") {
    const miles = value / METERS_PER_MILE;
    return `${miles >= 100 ? numberFormat.format(Math.round(miles)) : trimOneDecimal(miles)} mi`;
  }

  if (value < METERS_PER_KM) {
    return `${numberFormat.format(Math.round(value))} m`;
  }
  const km = value / METERS_PER_KM;
  return `${km >= 100 ? numberFormat.format(Math.round(km)) : trimOneDecimal(km)} km`;
}

/** Human summary duration, e.g. "4h 20m", "48m", or "0m". */
export function formatDurationShort(
  seconds: number | null | undefined,
): string {
  const value = usableNumber(seconds);
  if (value === null || value < 0) return "—";

  const total = Math.round(value);
  if (total === 0) return "0m";
  if (total < 60) return `${total}s`;

  const hours = Math.floor(total / 3_600);
  const minutes = Math.floor((total % 3_600) / 60);
  if (hours > 0) {
    return minutes > 0 ? `${hours}h ${minutes}m` : `${hours}h`;
  }
  return `${minutes}m`;
}

export function formatDuration(seconds: number | null | undefined): string {
  const value = usableNumber(seconds);
  if (value === null || value < 0) return "—";

  const total = Math.round(value);
  const hours = Math.floor(total / 3_600);
  const minutes = Math.floor((total % 3_600) / 60);
  const secs = total % 60;

  if (hours > 0) {
    return `${hours}:${String(minutes).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  }

  return `${minutes}:${String(secs).padStart(2, "0")}`;
}

export function formatPace(
  secondsPerKm: number | null | undefined,
  system: UnitSystem,
): string {
  const value = usableNumber(secondsPerKm);
  if (value === null || value <= 0) return "—";

  const converted =
    system === "imperial" ? value * (METERS_PER_MILE / METERS_PER_KM) : value;
  const total = Math.round(converted);
  const minutes = Math.floor(total / 60);
  const secs = total % 60;
  const unit = system === "imperial" ? "mi" : "km";

  return `${minutes}:${String(secs).padStart(2, "0")} /${unit}`;
}

export function formatSwimPace(
  secondsPer100Meters: number | null | undefined,
  system: UnitSystem,
): string {
  const value = usableNumber(secondsPer100Meters);
  if (value === null || value <= 0) return "—";

  const converted =
    system === "imperial" ? value * (100 / 109.361_33) : value;
  const total = Math.round(converted);
  const minutes = Math.floor(total / 60);
  const secs = total % 60;

  return `${minutes}:${String(secs).padStart(2, "0")} /100${system === "imperial" ? "yd" : "m"}`;
}

export function formatSpeed(
  metersPerSecond: number | null | undefined,
  system: UnitSystem,
): string {
  const value = usableNumber(metersPerSecond);
  if (value === null || value < 0) return "—";

  const kmh = value * 3.6;
  if (system === "imperial") {
    return `${(kmh / 1.609_344).toFixed(1)} mph`;
  }

  return `${kmh.toFixed(1)} km/h`;
}

export function formatWeight(
  kilograms: number | null | undefined,
  system: UnitSystem,
): string {
  const value = usableNumber(kilograms);
  if (value === null || value <= 0) return "—";

  if (system === "imperial") {
    return `${(value * POUNDS_PER_KG).toFixed(1)} lb`;
  }

  return `${value.toFixed(1)} kg`;
}

export function formatTemperature(
  celsius: number | null | undefined,
  system: UnitSystem,
): string {
  const value = usableNumber(celsius);
  if (value === null) return "—";

  if (system === "imperial") {
    return `${Math.round(value * 1.8 + 32)}°F`;
  }

  return `${Math.round(value)}°C`;
}
