/**
 * Weather for activities from Open-Meteo at open-meteo.com. It is a free
 * service with global coverage and no API key. Data is licensed CC BY 4.0,
 * so the activity weather card credits Open-Meteo.
 *
 * The forecast endpoint covers about the last 90 days and the next 15 days.
 * Older activity times use Open-Meteo's historical archive endpoint. When
 * no hourly data exists for the place and time, the lookup returns a short
 * note instead of a guess.
 */

export type WeatherSource = "hourly" | "archive";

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
};

export type WeatherUnavailableReason = "no_data" | "too_old" | "in_future";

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

const OPEN_METEO_FORECAST_URL = "https://api.open-meteo.com/v1/forecast";
const OPEN_METEO_ARCHIVE_URL = "https://archive-api.open-meteo.com/v1/archive";
const OPEN_METEO_USER_AGENT = "zone2.fyi weather (https://zone2.fyi)";
const OPEN_METEO_TIMEOUT_MS = 9_000;
export const FORECAST_PAST_WINDOW_MS = 90 * 24 * 60 * 60 * 1_000;
export const FORECAST_FUTURE_WINDOW_MS = 15 * 24 * 60 * 60 * 1_000;
const MAX_HOURLY_GAP_MS = 90 * 60 * 1_000;
const HOURLY_FIELDS = [
  "temperature_2m",
  "apparent_temperature",
  "relative_humidity_2m",
  "precipitation",
  "precipitation_probability",
  "wind_speed_10m",
  "wind_gusts_10m",
  "wind_direction_10m",
  "weather_code",
].join(",");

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

const WEATHER_CODE_SUMMARIES: Record<number, string> = {
  0: "Clear sky",
  1: "Mainly clear",
  2: "Partly cloudy",
  3: "Overcast",
  45: "Fog",
  48: "Freezing fog",
  51: "Light drizzle",
  53: "Drizzle",
  55: "Heavy drizzle",
  56: "Light freezing drizzle",
  57: "Freezing drizzle",
  61: "Light rain",
  63: "Rain",
  65: "Heavy rain",
  66: "Light freezing rain",
  67: "Freezing rain",
  71: "Light snow",
  73: "Snow",
  75: "Heavy snow",
  77: "Snow grains",
  80: "Light rain showers",
  81: "Rain showers",
  82: "Heavy rain showers",
  85: "Light snow showers",
  86: "Snow showers",
  95: "Thunderstorm",
  96: "Thunderstorm with hail",
  99: "Thunderstorm with heavy hail",
};

/** Short condition text from an Open-Meteo WMO weather code. */
export function summaryFromWeatherCode(code: unknown): string {
  if (typeof code === "number" && Number.isFinite(code)) {
    return WEATHER_CODE_SUMMARIES[Math.round(code)] ?? "Hourly weather";
  }
  return "Hourly weather";
}

function timestampMs(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) {
    return value * 1_000;
  }
  if (typeof value === "string" && value.trim() !== "") {
    const numeric = Number(value);
    if (Number.isFinite(numeric)) return numeric * 1_000;
    const parsed = Date.parse(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return null;
}

/**
 * Parse an Open-Meteo hourly response into the activity weather closest to
 * the activity start time. Returns null when no nearby hour has a value.
 */
export function parseOpenMeteoResponse(
  body: unknown,
  atMs: number,
  source: WeatherSource = "hourly",
): ActivityWeather | null {
  if (!isRecord(body) || !isRecord(body.hourly)) return null;
  const hourly = body.hourly;
  const times = Array.isArray(hourly.time) ? hourly.time : null;
  const temperatures = Array.isArray(hourly.temperature_2m)
    ? hourly.temperature_2m
    : null;
  if (!times || !temperatures) return null;

  let bestIndex = -1;
  let bestTimeMs: number | null = null;
  let bestGap = Number.POSITIVE_INFINITY;
  for (let index = 0; index < times.length; index += 1) {
    const stamp = timestampMs(times[index]);
    const temperature = finiteOrNull(temperatures[index]);
    if (stamp === null || temperature === null) continue;
    const gap = Math.abs(stamp - atMs);
    if (gap <= MAX_HOURLY_GAP_MS && gap < bestGap) {
      bestIndex = index;
      bestTimeMs = stamp;
      bestGap = gap;
    }
  }
  if (bestIndex < 0 || bestTimeMs === null) return null;

  const valueAt = (key: string): number | null => {
    const values = hourly[key];
    return Array.isArray(values) ? finiteOrNull(values[bestIndex]) : null;
  };

  const temperature = finiteOrNull(temperatures[bestIndex]);
  if (temperature === null) return null;
  const feelsLike = valueAt("apparent_temperature");
  const windSpeed = valueAt("wind_speed_10m");
  const windGust = valueAt("wind_gusts_10m");
  const windDirection = valueAt("wind_direction_10m");
  const humidity = valueAt("relative_humidity_2m");
  const precipitation = valueAt("precipitation");
  const precipitationChance = valueAt("precipitation_probability");

  return {
    temperatureC: round1(temperature),
    feelsLikeC: feelsLike === null ? null : round1(feelsLike),
    windSpeedMps: windSpeed === null ? null : round1(windSpeed),
    windGustMps: windGust === null ? null : round1(windGust),
    windDirectionDeg: windDirection === null ? null : round1(windDirection),
    humidityPercent: humidity === null ? null : round1(humidity),
    precipitationChancePercent:
      precipitationChance === null ? null : round1(precipitationChance),
    precipitationMm: precipitation === null ? null : round1(precipitation),
    summary: summaryFromWeatherCode(valueAt("weather_code")),
    observedAt: new Date(bestTimeMs).toISOString(),
    source,
  };
}

type JsonFetchResult =
  | { ok: true; body: unknown }
  | { ok: false; status: number };

function isOpenMeteoUrl(value: string): boolean {
  try {
    const url = new URL(value);
    if (url.protocol !== "https:") return false;
    return (
      (url.hostname === "api.open-meteo.com" &&
        url.pathname === "/v1/forecast") ||
      (url.hostname === "archive-api.open-meteo.com" &&
        url.pathname === "/v1/archive")
    );
  } catch {
    return false;
  }
}

async function fetchOpenMeteoJson(
  fetchImpl: FetchLike,
  url: string,
): Promise<JsonFetchResult> {
  if (!isOpenMeteoUrl(url)) {
    throw new WeatherRequestError("upstream", 502);
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), OPEN_METEO_TIMEOUT_MS);
  try {
    const response = await fetchImpl(url, {
      headers: {
        Accept: "application/json",
        "User-Agent": OPEN_METEO_USER_AGENT,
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

function buildOpenMeteoUrl(
  input: WeatherLookupInput,
  atMs: number,
  archive: boolean,
): string {
  const url = new URL(
    archive ? OPEN_METEO_ARCHIVE_URL : OPEN_METEO_FORECAST_URL,
  );
  const date = new Date(atMs).toISOString().slice(0, 10);
  url.searchParams.set("latitude", input.latitude.toFixed(4));
  url.searchParams.set("longitude", input.longitude.toFixed(4));
  url.searchParams.set("hourly", HOURLY_FIELDS);
  url.searchParams.set("wind_speed_unit", "ms");
  url.searchParams.set("timezone", "UTC");
  url.searchParams.set("timeformat", "unixtime");
  url.searchParams.set("start_date", date);
  url.searchParams.set("end_date", date);
  return url.toString();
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
 * Look up weather for one place and time from Open-Meteo. Recent activity
 * times use the hourly forecast endpoint. Older times use the historical
 * archive endpoint. Throws WeatherRequestError when Open-Meteo cannot be
 * reached or returns an unexpected response.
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

  if (atMs > nowMs + FORECAST_FUTURE_WINDOW_MS) {
    return {
      ok: false,
      reason: "in_future",
      message:
        "Weather forecasts cover about the next 15 days. This activity is further ahead.",
    };
  }

  let archive = atMs < nowMs - FORECAST_PAST_WINDOW_MS;
  let result = await fetchOpenMeteoJson(
    fetchImpl,
    buildOpenMeteoUrl(input, atMs, archive),
  );

  // A date near the forecast window edge can fail there. Older dates can
  // still have values in the historical archive, so try it before giving up.
  if (!result.ok && !archive && result.status === 400 && atMs < nowMs) {
    archive = true;
    result = await fetchOpenMeteoJson(
      fetchImpl,
      buildOpenMeteoUrl(input, atMs, true),
    );
  }

  if (!result.ok) {
    if (result.status === 400) {
      return archive
        ? {
            ok: false,
            reason: "too_old",
            message:
              "Historical weather data is not available for this activity time.",
          }
        : {
            ok: false,
            reason: "no_data",
            message: "Weather data is not available for this activity time.",
          };
    }
    throw new WeatherRequestError("upstream", 502);
  }

  const weather = parseOpenMeteoResponse(
    result.body,
    atMs,
    archive ? "archive" : "hourly",
  );
  if (!weather) {
    return archive
      ? {
          ok: false,
          reason: "too_old",
          message:
            "Historical weather data is not available for this activity time.",
        }
      : {
          ok: false,
          reason: "no_data",
          message: "Weather data is not available for this activity time.",
        };
  }
  return { ok: true, weather };
}
