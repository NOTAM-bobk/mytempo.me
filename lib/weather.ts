/**
 * Weather for activities from the US National Weather Service (NWS) API at
 * api.weather.gov. It is a free US government service with no API key.
 *
 * NWS coverage is the United States and its territories. Station
 * observations cover about the last 7 days. The hourly forecast covers about
 * the next 7 days. Older activities outside that window return a clear
 * "no data" result instead of a guess.
 */

export type WeatherSource = "observation" | "hourly";

export type ActivityWeather = {
  temperatureC: number;
  feelsLikeC: number | null;
  windSpeedMps: number | null;
  windGustMps: number | null;
  windDirectionDeg: number | null;
  humidityPercent: number | null;
  precipitationChancePercent: number | null;
  precipitationMm: number | null;
  summary: string;
  observedAt: string;
  source: WeatherSource;
  stationName: string | null;
  place: string | null;
};

export type WeatherUnavailableReason =
  | "outside_coverage"
  | "no_data"
  | "too_old"
  | "in_future";

export type WeatherLookupResult =
  | { ok: true; weather: ActivityWeather }
  | { ok: false; reason: WeatherUnavailableReason; message: string };

export class WeatherRequestError extends Error {
  status: number;
  code: string;

  constructor(code: string, status: number, message?: string) {
    super(message ?? "Weather data is not available right now.");
    this.name = "WeatherRequestError";
    this.code = code;
    this.status = status;
  }
}

const NWS_BASE_URL = "https://api.weather.gov";
const NWS_USER_AGENT = "mytempo.me weather (https://mytempo.me)";
const NWS_TIMEOUT_MS = 9_000;
/** NWS station observations are kept for about a week. */
export const OBSERVATION_RETENTION_MS = 7 * 24 * 60 * 60 * 1_000;
/** NWS hourly forecasts run about 156 hours ahead. */
export const HOURLY_FORECAST_WINDOW_MS = 168 * 60 * 60 * 1_000;
const OBSERVATION_LOOKAROUND_MS = 2 * 60 * 60 * 1_000;
const MAX_OBSERVATION_GAP_MS = 3 * 60 * 60 * 1_000;
const MAX_STATIONS_TO_TRY = 2;

type FetchLike = typeof fetch;

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function finiteOrNull(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim() !== "") {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return null;
}

/** Read a NWS measurement object such as `{ value: 12.3, unitCode: "wmoUnit:degC" }`. */
function measurement(value: unknown): { value: number | null; unitCode: string } {
  if (!isRecord(value)) return { value: finiteOrNull(value), unitCode: "" };
  return {
    value: finiteOrNull(value.value),
    unitCode: typeof value.unitCode === "string" ? value.unitCode : "",
  };
}

export function isValidCoordinate(latitude: number, longitude: number): boolean {
  return (
    Number.isFinite(latitude) &&
    Number.isFinite(longitude) &&
    latitude >= -90 &&
    latitude <= 90 &&
    longitude >= -180 &&
    longitude <= 180
  );
}

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

export function toCelsius(
  value: number,
  unit: string | null | undefined,
): number {
  const normalized = (unit ?? "").toLowerCase();
  const isFahrenheit =
    normalized === "f" ||
    normalized === "degf" ||
    normalized.includes("degf") ||
    normalized.includes("fahrenheit");
  return isFahrenheit ? ((value - 32) * 5) / 9 : value;
}

const COMPASS_TO_DEGREES: Record<string, number> = {
  N: 0,
  NNE: 22.5,
  NE: 45,
  ENE: 67.5,
  E: 90,
  ESE: 112.5,
  SE: 135,
  SSE: 157.5,
  S: 180,
  SSW: 202.5,
  SW: 225,
  WSW: 247.5,
  W: 270,
  WNW: 292.5,
  NW: 315,
  NNW: 337.5,
};

export function compassToDegrees(direction: string | null | undefined): number | null {
  const key = (direction ?? "").trim().toUpperCase();
  if (!key) return null;
  const degrees = COMPASS_TO_DEGREES[key];
  return degrees === undefined ? null : degrees;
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

/** Short compass label for a wind direction in degrees. */
export function windDirectionLabel(degrees: number | null): string | null {
  if (degrees === null || !Number.isFinite(degrees)) return null;
  const normalized = ((degrees % 360) + 360) % 360;
  return COMPASS_POINTS[Math.round(normalized / 45) % 8] ?? null;
}

/** Parse an NWS wind speed string like "10 mph", "5 to 10 mph", or "15 km/h" into m/s. */
export function parseWindSpeedMps(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) {
    return round1(value / 3.6);
  }
  if (typeof value !== "string") return null;
  const match =
    /(-?\d+(?:\.\d+)?)\s*(mph|km\/h|kph|kt|kts|m\/s)?/i.exec(value.trim());
  if (!match) return null;
  const amount = Number(match[1]);
  if (!Number.isFinite(amount)) return null;
  const unit = (match[2] ?? "mph").toLowerCase();
  if (unit === "mph") return round1(amount * 0.44704);
  if (unit === "km/h" || unit === "kph") return round1(amount / 3.6);
  if (unit === "kt" || unit === "kts") return round1(amount * 0.514444);
  return round1(amount);
}

const ICON_SUMMARIES: Record<string, string> = {
  skc: "Clear",
  clear: "Clear",
  few: "Mostly clear",
  sct: "Partly cloudy",
  bkn: "Mostly cloudy",
  ovc: "Cloudy",
  cloudy: "Cloudy",
  rain: "Rain",
  showers: "Showers",
  rain_showers: "Rain showers",
  tstorm: "Thunderstorms",
  snow: "Snow",
  sleet: "Sleet",
  fog: "Fog",
  wind: "Windy",
  windy: "Windy",
  haze: "Haze",
  smoke: "Smoke",
};

/** Short condition text from a NWS icon URL when no text description is given. */
export function summaryFromIcon(icon: string | null | undefined): string | null {
  if (!icon) return null;
  const path = icon.split("?")[0] ?? "";
  const parts = path.split("/").filter(Boolean);
  // Icons look like .../icons/land/day/sct, with optional ",rain" combos.
  const last = parts[parts.length - 1];
  if (!last) return null;
  const labels = last
    .split(",")
    .map((code) => ICON_SUMMARIES[code.toLowerCase()] ?? null)
    .filter((label): label is string => label !== null);
  if (labels.length === 0) return null;
  return labels.join(", ");
}

function readValue(value: unknown): number | null {
  if (isRecord(value)) return finiteOrNull(value.value);
  return finiteOrNull(value);
}

/** Parse one NWS station observation feature into activity weather. */
export function parseNwsObservation(
  feature: unknown,
): ActivityWeather | null {
  if (!isRecord(feature) || !isRecord(feature.properties)) return null;
  const props = feature.properties;
  const timestamp = typeof props.timestamp === "string" ? props.timestamp : null;
  if (!timestamp) return null;

  const temperature = measurement(props.temperature);
  if (temperature.value === null) return null;
  const temperatureC = round1(toCelsius(temperature.value, temperature.unitCode));

  const windKmh = measurement(props.windSpeed).value;
  const gustKmh = measurement(props.windGust).value;
  const heatIndex = measurement(props.heatIndex).value;
  const windChill = measurement(props.windChill).value;

  let feelsLikeC: number | null = null;
  if (heatIndex !== null && temperatureC >= 26.7) {
    feelsLikeC = round1(toCelsius(heatIndex, temperature.unitCode));
  } else if (windChill !== null && temperatureC <= 10) {
    feelsLikeC = round1(toCelsius(windChill, temperature.unitCode));
  }

  const summary =
    (typeof props.textDescription === "string" && props.textDescription.trim()) ||
    summaryFromIcon(typeof props.icon === "string" ? props.icon : null) ||
    "Observed conditions";

  const precipChance = readValue(props.precipitationLastHour);

  return {
    temperatureC,
    feelsLikeC,
    windSpeedMps: windKmh !== null ? round1(windKmh / 3.6) : null,
    windGustMps: gustKmh !== null ? round1(gustKmh / 3.6) : null,
    windDirectionDeg: finiteOrNull(readValue(props.windDirection)),
    humidityPercent: finiteOrNull(readValue(props.relativeHumidity)),
    precipitationChancePercent: null,
    precipitationMm: precipChance,
    summary,
    observedAt: timestamp,
    source: "observation",
    stationName: null,
    place: null,
  };
}

type NwsHourlyPeriod = {
  startTime?: unknown;
  temperature?: unknown;
  temperatureUnit?: unknown;
  windSpeed?: unknown;
  windDirection?: unknown;
  shortForecast?: unknown;
  probabilityOfPrecipitation?: unknown;
  relativeHumidity?: unknown;
};

/** Parse one NWS hourly forecast period into activity weather. */
export function parseNwsHourlyPeriod(period: unknown): ActivityWeather | null {
  if (!isRecord(period)) return null;
  const value = period as NwsHourlyPeriod;
  const startTime =
    typeof value.startTime === "string" ? value.startTime : null;
  const rawTemperature = finiteOrNull(value.temperature);
  if (!startTime || rawTemperature === null) return null;
  const unit =
    typeof value.temperatureUnit === "string" ? value.temperatureUnit : null;
  const temperatureC = round1(toCelsius(rawTemperature, unit ?? "F"));

  const chance = readValue(value.probabilityOfPrecipitation);
  const humidity = readValue(value.relativeHumidity);
  const direction =
    typeof value.windDirection === "string" ? value.windDirection : null;
  const summary =
    (typeof value.shortForecast === "string" && value.shortForecast.trim()) ||
    "Hourly forecast";

  return {
    temperatureC,
    feelsLikeC: null,
    windSpeedMps: parseWindSpeedMps(value.windSpeed),
    windGustMps: null,
    windDirectionDeg: compassToDegrees(direction),
    humidityPercent: humidity,
    precipitationChancePercent: chance,
    precipitationMm: null,
    summary,
    observedAt: startTime,
    source: "hourly",
    stationName: null,
    place: null,
  };
}

function timeOf(value: string): number | null {
  const ms = Date.parse(value);
  return Number.isFinite(ms) ? ms : null;
}

/** Choose the observation closest to the activity start time. */
export function pickNearestObservation(
  features: readonly unknown[],
  atMs: number,
): ActivityWeather | null {
  let best: ActivityWeather | null = null;
  let bestGap = MAX_OBSERVATION_GAP_MS;
  for (const feature of features) {
    const weather = parseNwsObservation(feature);
    if (!weather) continue;
    const stamp = timeOf(weather.observedAt);
    if (stamp === null) continue;
    const gap = Math.abs(stamp - atMs);
    if (gap <= bestGap) {
      best = weather;
      bestGap = gap;
    }
  }
  return best;
}

/** Choose the hourly forecast period that starts closest to the activity time. */
export function pickNearestHourlyPeriod(
  periods: readonly unknown[],
  atMs: number,
  nowMs: number,
): ActivityWeather | null {
  let best: ActivityWeather | null = null;
  let bestGap = 90 * 60 * 1_000;
  for (const period of periods) {
    const weather = parseNwsHourlyPeriod(period);
    if (!weather) continue;
    const stamp = timeOf(weather.observedAt);
    if (stamp === null || stamp > nowMs + HOURLY_FORECAST_WINDOW_MS) continue;
    const gap = Math.abs(stamp - atMs);
    if (gap <= bestGap) {
      best = weather;
      bestGap = gap;
    }
  }
  return best;
}

type PointsInfo = {
  forecastHourly: string | null;
  observationStations: string | null;
  place: string | null;
};

function parsePoints(body: unknown): PointsInfo | null {
  if (!isRecord(body) || !isRecord(body.properties)) return null;
  const props = body.properties;
  const relative =
    isRecord(props.relativeLocation) &&
    isRecord(props.relativeLocation.properties)
      ? props.relativeLocation.properties
      : null;
  const city =
    relative && typeof relative.city === "string" ? relative.city.trim() : "";
  const state =
    relative && typeof relative.state === "string" ? relative.state.trim() : "";
  const place = [city, state].filter(Boolean).join(", ") || null;
  return {
    forecastHourly:
      typeof props.forecastHourly === "string" ? props.forecastHourly : null,
    observationStations:
      typeof props.observationStations === "string"
        ? props.observationStations
        : null,
    place,
  };
}

type JsonFetchResult =
  | { ok: true; body: unknown }
  | { ok: false; status: number };

function isNwsUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === "https:" && url.hostname === "api.weather.gov";
  } catch {
    return false;
  }
}

async function fetchNwsJson(
  fetchImpl: FetchLike,
  url: string,
): Promise<JsonFetchResult> {
  if (!isNwsUrl(url)) {
    throw new WeatherRequestError("upstream", 502);
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), NWS_TIMEOUT_MS);
  try {
    const response = await fetchImpl(url, {
      headers: {
        Accept: "application/geo+json, application/json",
        "User-Agent": NWS_USER_AGENT,
      },
      cache: "no-store",
      redirect: "error",
      signal: controller.signal,
    });
    if (!response.ok) {
      await response.body?.cancel().catch(() => {});
      return { ok: false, status: response.status };
    }
    try {
      return { ok: true, body: (await response.json()) as unknown };
    } catch {
      throw new WeatherRequestError("invalid_response", 502);
    }
  } catch (error) {
    if (error instanceof WeatherRequestError) throw error;
    throw new WeatherRequestError("network", 502);
  } finally {
    clearTimeout(timer);
  }
}

function stationIdFromUrl(url: string): string | null {
  if (!isNwsUrl(url)) return null;
  const parts = new URL(url).pathname.split("/").filter(Boolean);
  const stationsIndex = parts.indexOf("stations");
  const id = stationsIndex >= 0 ? parts[stationsIndex + 1] : null;
  return id && /^[A-Za-z0-9]{2,10}$/.test(id) ? id.toUpperCase() : null;
}

function stationNameFromFeature(feature: unknown): string | null {
  if (!isRecord(feature) || !isRecord(feature.properties)) return null;
  const name = feature.properties.name;
  return typeof name === "string" && name.trim() ? name.trim() : null;
}

export type WeatherLookupInput = {
  latitude: number;
  longitude: number;
  /** Activity start time. */
  at: Date;
};

export type WeatherLookupOptions = {
  fetchImpl?: FetchLike;
  /** Current time in milliseconds, for tests. */
  nowMs?: number;
};

/**
 * Look up weather for one place and time from the National Weather Service.
 * Returns an observation when one exists near the time, then the hourly
 * forecast when the time is near or ahead. Throws WeatherRequestError when
 * NWS cannot be reached or returns an unexpected response.
 */
export async function fetchActivityWeather(
  input: WeatherLookupInput,
  options: WeatherLookupOptions = {},
): Promise<WeatherLookupResult> {
  if (!isValidCoordinate(input.latitude, input.longitude)) {
    throw new WeatherRequestError("invalid_query", 400);
  }
  const atMs = input.at.getTime();
  if (!Number.isFinite(atMs)) {
    throw new WeatherRequestError("invalid_query", 400);
  }
  const fetchImpl = options.fetchImpl ?? fetch;
  const nowMs = options.nowMs ?? Date.now();

  const pointsUrl = `${NWS_BASE_URL}/points/${input.latitude.toFixed(4)},${input.longitude.toFixed(4)}`;
  const pointsResult = await fetchNwsJson(fetchImpl, pointsUrl);
  if (!pointsResult.ok) {
    if (pointsResult.status === 404) {
      return {
        ok: false,
        reason: "outside_coverage",
        message:
          "Weather data comes from the US National Weather Service. This place is outside its coverage area.",
      };
    }
    throw new WeatherRequestError("upstream", 502);
  }
  const points = parsePoints(pointsResult.body);
  if (!points) throw new WeatherRequestError("invalid_response", 502);

  // 1. Station observations near the activity start (recent activities).
  const canUseObservations =
    atMs <= nowMs + 10 * 60 * 1_000 &&
    atMs >= nowMs - OBSERVATION_RETENTION_MS;
  if (canUseObservations && points.observationStations) {
    const stationsResult = await fetchNwsJson(
      fetchImpl,
      points.observationStations,
    );
    if (stationsResult.ok && isRecord(stationsResult.body)) {
      const features = Array.isArray(stationsResult.body.features)
        ? stationsResult.body.features
        : [];
      let best: ActivityWeather | null = null;
      let bestGap = Number.POSITIVE_INFINITY;
      for (const station of features.slice(0, MAX_STATIONS_TO_TRY)) {
        if (!isRecord(station) || typeof station.id !== "string") continue;
        const stationId = stationIdFromUrl(station.id);
        if (!stationId) continue;
        const startMs = Math.max(
          nowMs - OBSERVATION_RETENTION_MS,
          atMs - OBSERVATION_LOOKAROUND_MS,
        );
        const endMs = Math.min(nowMs, atMs + 60 * 60 * 1_000);
        if (endMs <= startMs) continue;
        const query = new URLSearchParams({
          start: new Date(startMs).toISOString(),
          end: new Date(endMs).toISOString(),
        });
        const obsResult = await fetchNwsJson(
          fetchImpl,
          `${NWS_BASE_URL}/stations/${stationId}/observations?${query.toString()}`,
        );
        if (!obsResult.ok || !isRecord(obsResult.body)) continue;
        const obsFeatures = Array.isArray(obsResult.body.features)
          ? obsResult.body.features
          : [];
        const found = pickNearestObservation(obsFeatures, atMs);
        if (!found) continue;
        const stamp = timeOf(found.observedAt);
        const gap = stamp === null ? Number.POSITIVE_INFINITY : Math.abs(stamp - atMs);
        if (gap < bestGap) {
          const stationName =
            found.stationName ?? stationNameFromFeature(station);
          best = {
            ...found,
            stationName,
            place: points.place,
          };
          bestGap = gap;
        }
      }
      if (best) return { ok: true, weather: best };
    }
  }

  // 2. Hourly forecast for the current or near-future activity time.
  const canUseHourly =
    atMs >= nowMs - 60 * 60 * 1_000 &&
    atMs <= nowMs + HOURLY_FORECAST_WINDOW_MS;
  if (canUseHourly && points.forecastHourly) {
    const hourlyResult = await fetchNwsJson(fetchImpl, points.forecastHourly);
    if (hourlyResult.ok && isRecord(hourlyResult.body)) {
      const props = isRecord(hourlyResult.body.properties)
        ? hourlyResult.body.properties
        : null;
      const periods =
        props && Array.isArray(props.periods) ? props.periods : [];
      const found = pickNearestHourlyPeriod(periods, atMs, nowMs);
      if (found) {
        return {
          ok: true,
          weather: { ...found, place: points.place },
        };
      }
    }
  }

  if (atMs > nowMs + HOURLY_FORECAST_WINDOW_MS) {
    return {
      ok: false,
      reason: "in_future",
      message:
        "The National Weather Service hourly forecast covers about the next 7 days. This activity is further ahead.",
    };
  }
  return {
    ok: false,
    reason: "too_old",
    message:
      "Station observations cover about the last 7 days. The National Weather Service has no weather for this activity time.",
  };
}
