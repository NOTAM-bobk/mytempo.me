import { describe, expect, it, vi } from "vitest";
import {
  compassToDegrees,
  fetchActivityWeather,
  parseNwsHourlyPeriod,
  parseNwsObservation,
  parseWindSpeedMps,
  pickNearestHourlyPeriod,
  pickNearestObservation,
  toCelsius,
  windDirectionLabel,
} from "@/lib/weather";

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

const POINTS = {
  properties: {
    forecastHourly: "https://api.weather.gov/gridpoints/OKX/33,35/forecast/hourly",
    observationStations:
      "https://api.weather.gov/gridpoints/OKX/33,35/stations",
    relativeLocation: {
      properties: { city: "New York", state: "NY" },
    },
  },
};

const STATIONS = {
  features: [
    {
      id: "https://api.weather.gov/stations/KJFK",
      properties: { name: "John F. Kennedy International Airport" },
    },
  ],
};

function observation(timestamp: string, temperatureC: number) {
  return {
    properties: {
      timestamp,
      textDescription: "Partly Cloudy",
      temperature: { value: temperatureC, unitCode: "wmoUnit:degC" },
      windSpeed: { value: 18, unitCode: "wmoUnit:km_h-1" },
      windGust: { value: 36, unitCode: "wmoUnit:km_h-1" },
      windDirection: { value: 270, unitCode: "wmoUnit:degree_(angle)" },
      relativeHumidity: { value: 64, unitCode: "wmoUnit:percent" },
      windChill: { value: temperatureC - 3, unitCode: "wmoUnit:degC" },
      heatIndex: { value: null, unitCode: "wmoUnit:degC" },
      precipitationLastHour: { value: 0.4, unitCode: "wmoUnit:mm" },
    },
  };
}

describe("weather helpers", () => {
  it("converts temperatures and wind speeds", () => {
    expect(toCelsius(50, "F")).toBeCloseTo(10, 5);
    expect(toCelsius(68, "wmoUnit:degF")).toBeCloseTo(20, 5);
    expect(toCelsius(20, "wmoUnit:degC")).toBe(20);
    expect(parseWindSpeedMps("10 mph")).toBeCloseTo(4.5, 1);
    expect(parseWindSpeedMps("5 to 10 mph")).toBeCloseTo(2.2, 1);
    expect(parseWindSpeedMps("18 km/h")).toBeCloseTo(5, 1);
    expect(parseWindSpeedMps("10 kt")).toBeCloseTo(5.1, 1);
    expect(parseWindSpeedMps("calm")).toBeNull();
  });

  it("maps compass directions", () => {
    expect(compassToDegrees("NW")).toBe(315);
    expect(compassToDegrees("s")).toBe(180);
    expect(compassToDegrees("sideways")).toBeNull();
    expect(windDirectionLabel(350)).toBe("N");
    expect(windDirectionLabel(135)).toBe("SE");
    expect(windDirectionLabel(null)).toBeNull();
  });

  it("parses an observation with wind and feels-like temperature", () => {
    const weather = parseNwsObservation(
      observation("2026-12-21T10:00:00+00:00", 8),
    );
    expect(weather).not.toBeNull();
    expect(weather!.temperatureC).toBe(8);
    expect(weather!.feelsLikeC).toBe(5);
    expect(weather!.windSpeedMps).toBe(5);
    expect(weather!.windGustMps).toBe(10);
    expect(weather!.windDirectionDeg).toBe(270);
    expect(weather!.humidityPercent).toBe(64);
    expect(weather!.summary).toBe("Partly Cloudy");
    expect(weather!.source).toBe("observation");
    expect(weather!.precipitationMm).toBe(0.4);
  });

  it("returns null when an observation has no temperature", () => {
    const feature = observation("2026-12-21T10:00:00+00:00", 8);
    feature.properties.temperature.value = null as unknown as number;
    expect(parseNwsObservation(feature)).toBeNull();
  });

  it("parses an hourly forecast period in Fahrenheit", () => {
    const weather = parseNwsHourlyPeriod({
      startTime: "2026-12-21T11:00:00-05:00",
      temperature: 68,
      temperatureUnit: "F",
      windSpeed: "10 mph",
      windDirection: "SW",
      shortForecast: "Mostly Sunny",
      probabilityOfPrecipitation: { value: 40 },
      relativeHumidity: { value: 55 },
    });
    expect(weather).not.toBeNull();
    expect(weather!.temperatureC).toBe(20);
    expect(weather!.windSpeedMps).toBeCloseTo(4.5, 1);
    expect(weather!.windDirectionDeg).toBe(225);
    expect(weather!.precipitationChancePercent).toBe(40);
    expect(weather!.humidityPercent).toBe(55);
    expect(weather!.summary).toBe("Mostly Sunny");
    expect(weather!.source).toBe("hourly");
  });

  it("picks the closest observation within the time window", () => {
    const atMs = Date.parse("2026-12-21T10:05:00Z");
    const features = [
      observation("2026-12-21T04:00:00Z", 2),
      observation("2026-12-21T09:00:00Z", 6),
      observation("2026-12-21T10:00:00Z", 8),
    ];
    const picked = pickNearestObservation(features, atMs);
    expect(picked?.temperatureC).toBe(8);
    expect(
      pickNearestObservation(
        [observation("2026-12-20T20:00:00Z", 2)],
        atMs,
      ),
    ).toBeNull();
  });

  it("picks the closest hourly forecast period", () => {
    const atMs = Date.parse("2026-12-21T11:10:00Z");
    const nowMs = Date.parse("2026-12-21T10:00:00Z");
    const periods = [
      { startTime: "2026-12-21T10:00:00Z", temperature: 50, temperatureUnit: "F" },
      { startTime: "2026-12-21T11:00:00Z", temperature: 54, temperatureUnit: "F" },
      { startTime: "2026-12-21T12:00:00Z", temperature: 57, temperatureUnit: "F" },
    ];
    const picked = pickNearestHourlyPeriod(periods, atMs, nowMs);
    expect(picked?.temperatureC).toBeCloseTo(12.2, 0);
    expect(picked?.observedAt).toBe("2026-12-21T11:00:00Z");
  });
});

describe("fetchActivityWeather", () => {
  const nowMs = Date.parse("2026-12-21T12:00:00Z");

  it("returns the nearest station observation for a recent activity", async () => {
    const requests: string[] = [];
    const fetchImpl = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      requests.push(url);
      if (url.includes("/points/")) return json(POINTS);
      if (url.endsWith("/stations")) return json(STATIONS);
      if (url.includes("/stations/KJFK/observations")) {
        return json({
          features: [
            observation("2026-12-21T09:00:00Z", 6),
            observation("2026-12-21T10:00:00Z", 8),
          ],
        });
      }
      return json({}, 404);
    });

    const result = await fetchActivityWeather(
      {
        latitude: 40.6413,
        longitude: -73.7781,
        at: new Date("2026-12-21T10:05:00Z"),
      },
      { fetchImpl: fetchImpl as unknown as typeof fetch, nowMs },
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.weather.source).toBe("observation");
    expect(result.weather.temperatureC).toBe(8);
    expect(result.weather.stationName).toBe(
      "John F. Kennedy International Airport",
    );
    expect(result.weather.place).toBe("New York, NY");
    expect(requests.some((url) => url.includes("/observations?"))).toBe(true);
  });

  it("falls back to the hourly forecast when no observation exists", async () => {
    const fetchImpl = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("/points/")) return json(POINTS);
      if (url.endsWith("/stations")) return json({ features: [] });
      if (url.includes("/forecast/hourly")) {
        return json({
          properties: {
            periods: [
              {
                startTime: "2026-12-21T10:00:00Z",
                temperature: 46,
                temperatureUnit: "F",
                windSpeed: "8 mph",
                windDirection: "N",
                shortForecast: "Sunny",
                probabilityOfPrecipitation: { value: 10 },
                relativeHumidity: { value: 50 },
              },
            ],
          },
        });
      }
      return json({}, 404);
    });

    const result = await fetchActivityWeather(
      {
        latitude: 40.6413,
        longitude: -73.7781,
        at: new Date("2026-12-21T10:00:00Z"),
      },
      {
        fetchImpl: fetchImpl as unknown as typeof fetch,
        nowMs: Date.parse("2026-12-21T10:30:00Z"),
      },
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.weather.source).toBe("hourly");
    expect(result.weather.summary).toBe("Sunny");
    expect(result.weather.temperatureC).toBeCloseTo(7.8, 1);
    expect(result.weather.place).toBe("New York, NY");
  });

  it("reports places outside National Weather Service coverage", async () => {
    const fetchImpl = vi.fn(async () => json({}, 404));
    const result = await fetchActivityWeather(
      {
        latitude: 51.5072,
        longitude: -0.1276,
        at: new Date(nowMs),
      },
      { fetchImpl: fetchImpl as unknown as typeof fetch, nowMs },
    );
    expect(result).toEqual({
      ok: false,
      reason: "outside_coverage",
      message: expect.stringContaining("National Weather Service"),
    });
  });

  it("reports older activities without calling stations", async () => {
    const fetchImpl = vi.fn(async () => json(POINTS));
    const result = await fetchActivityWeather(
      {
        latitude: 40.6413,
        longitude: -73.7781,
        at: new Date("2026-11-01T10:00:00Z"),
      },
      { fetchImpl: fetchImpl as unknown as typeof fetch, nowMs },
    );
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.reason).toBe("too_old");
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it("reports activities beyond the forecast window", async () => {
    const fetchImpl = vi.fn(async () => json(POINTS));
    const result = await fetchActivityWeather(
      {
        latitude: 40.6413,
        longitude: -73.7781,
        at: new Date("2027-01-15T10:00:00Z"),
      },
      { fetchImpl: fetchImpl as unknown as typeof fetch, nowMs },
    );
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.reason).toBe("in_future");
  });

  it("throws a safe error when NWS is unreachable", async () => {
    const fetchImpl = vi.fn(async () => {
      throw new TypeError("network down");
    });
    await expect(
      fetchActivityWeather(
        {
          latitude: 40.6413,
          longitude: -73.7781,
          at: new Date(nowMs),
        },
        { fetchImpl: fetchImpl as unknown as typeof fetch, nowMs },
      ),
    ).rejects.toMatchObject({ code: "network", status: 502 });
  });
});
