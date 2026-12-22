import { describe, expect, it, vi } from "vitest";
import {
  fetchActivityWeather,
  parseOpenMeteoResponse,
  summaryFromWeatherCode,
  windDirectionLabel,
} from "@/lib/weather";

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

function unix(iso: string): number {
  return Math.floor(Date.parse(iso) / 1_000);
}

function openMeteoBody({
  times,
  temperatures,
  apparent = temperatures,
  humidity = temperatures.map(() => 64),
  precipitation = temperatures.map(() => 0.4),
  precipitationChance = temperatures.map(() => 40),
  windSpeed = temperatures.map(() => 5),
  windGust = temperatures.map(() => 10),
  windDirection = temperatures.map(() => 270),
  weatherCode = temperatures.map(() => 2),
}: {
  times: string[];
  temperatures: (number | null)[];
  apparent?: (number | null)[];
  humidity?: (number | null)[];
  precipitation?: (number | null)[];
  precipitationChance?: (number | null)[];
  windSpeed?: (number | null)[];
  windGust?: (number | null)[];
  windDirection?: (number | null)[];
  weatherCode?: (number | null)[];
}) {
  return {
    latitude: 51.5072,
    longitude: -0.1276,
    timezone: "GMT",
    hourly: {
      time: times.map(unix),
      temperature_2m: temperatures,
      apparent_temperature: apparent,
      relative_humidity_2m: humidity,
      precipitation,
      precipitation_probability: precipitationChance,
      wind_speed_10m: windSpeed,
      wind_gusts_10m: windGust,
      wind_direction_10m: windDirection,
      weather_code: weatherCode,
    },
  };
}

describe("weather helpers", () => {
  it("maps wind directions and WMO weather codes", () => {
    expect(windDirectionLabel(350)).toBe("N");
    expect(windDirectionLabel(135)).toBe("SE");
    expect(windDirectionLabel(225)).toBe("SW");
    expect(windDirectionLabel(null)).toBeNull();
    expect(summaryFromWeatherCode(0)).toBe("Clear sky");
    expect(summaryFromWeatherCode(2)).toBe("Partly cloudy");
    expect(summaryFromWeatherCode(61)).toBe("Light rain");
    expect(summaryFromWeatherCode(95)).toBe("Thunderstorm");
    expect(summaryFromWeatherCode(null)).toBe("Hourly weather");
  });

  it("parses the closest hourly value with all weather fields", () => {
    const body = openMeteoBody({
      times: [
        "2026-12-22T09:00:00Z",
        "2026-12-22T10:00:00Z",
        "2026-12-22T11:00:00Z",
      ],
      temperatures: [6, 7.2, 8],
      apparent: [5, 6.1, 7],
      humidity: [70, 64, 60],
      precipitation: [0, 0.4, 0],
      precipitationChance: [10, 40, 20],
      windSpeed: [4, 5, 6],
      windGust: [8, 10, 11],
      windDirection: [180, 270, 315],
      weatherCode: [1, 2, 3],
    });
    const weather = parseOpenMeteoResponse(
      body,
      Date.parse("2026-12-22T10:05:00Z"),
    );
    expect(weather).not.toBeNull();
    expect(weather!.temperatureC).toBe(7.2);
    expect(weather!.feelsLikeC).toBe(6.1);
    expect(weather!.windSpeedMps).toBe(5);
    expect(weather!.windGustMps).toBe(10);
    expect(weather!.windDirectionDeg).toBe(270);
    expect(weather!.humidityPercent).toBe(64);
    expect(weather!.precipitationChancePercent).toBe(40);
    expect(weather!.precipitationMm).toBe(0.4);
    expect(weather!.summary).toBe("Partly cloudy");
    expect(weather!.observedAt).toBe("2026-12-22T10:00:00.000Z");
    expect(weather!.source).toBe("hourly");
  });

  it("skips hours without a temperature and rejects far-away times", () => {
    const body = openMeteoBody({
      times: [
        "2026-12-22T09:00:00Z",
        "2026-12-22T10:00:00Z",
        "2026-12-22T11:00:00Z",
      ],
      temperatures: [6, null, 8],
    });
    const picked = parseOpenMeteoResponse(
      body,
      Date.parse("2026-12-22T10:05:00Z"),
    );
    expect(picked?.temperatureC).toBe(8);
    expect(picked?.observedAt).toBe("2026-12-22T11:00:00.000Z");
    expect(
      parseOpenMeteoResponse(body, Date.parse("2026-12-23T10:00:00Z")),
    ).toBeNull();
    expect(parseOpenMeteoResponse({}, Date.now())).toBeNull();
  });

  it("keeps null fields from the historical archive", () => {
    const body = openMeteoBody({
      times: ["2026-08-01T10:00:00Z"],
      temperatures: [21.4],
      apparent: [null],
      precipitationChance: [null],
      weatherCode: [null],
    });
    const weather = parseOpenMeteoResponse(
      body,
      Date.parse("2026-08-01T10:10:00Z"),
      "archive",
    );
    expect(weather).not.toBeNull();
    expect(weather!.source).toBe("archive");
    expect(weather!.feelsLikeC).toBeNull();
    expect(weather!.precipitationChancePercent).toBeNull();
    expect(weather!.summary).toBe("Hourly weather");
  });
});

describe("fetchActivityWeather", () => {
  const nowMs = Date.parse("2026-12-22T12:00:00Z");

  it("loads recent weather anywhere in the world from the hourly forecast", async () => {
    const requests: URL[] = [];
    const fetchImpl = vi.fn(async (input: RequestInfo | URL) => {
      const url = new URL(String(input));
      requests.push(url);
      return json(
        openMeteoBody({
          times: [
            "2026-12-22T09:00:00Z",
            "2026-12-22T10:00:00Z",
            "2026-12-22T11:00:00Z",
          ],
          temperatures: [6, 7.2, 8.4],
        }),
      );
    });

    const result = await fetchActivityWeather(
      {
        latitude: 51.5072,
        longitude: -0.1276,
        at: new Date("2026-12-22T10:05:00Z"),
      },
      { fetchImpl: fetchImpl as unknown as typeof fetch, nowMs },
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.weather.temperatureC).toBe(7.2);
    expect(result.weather.windDirectionDeg).toBe(270);
    expect(result.weather.summary).toBe("Partly cloudy");
    expect(result.weather.source).toBe("hourly");
    expect(requests).toHaveLength(1);
    expect(requests[0]!.origin).toBe("https://api.open-meteo.com");
    expect(requests[0]!.pathname).toBe("/v1/forecast");
    expect(requests[0]!.searchParams.get("latitude")).toBe("51.5072");
    expect(requests[0]!.searchParams.get("longitude")).toBe("-0.1276");
    expect(requests[0]!.searchParams.get("start_date")).toBe("2026-12-22");
    expect(requests[0]!.searchParams.get("end_date")).toBe("2026-12-22");
    expect(requests[0]!.searchParams.get("timezone")).toBe("UTC");
    expect(requests[0]!.searchParams.get("timeformat")).toBe("unixtime");
    expect(requests[0]!.searchParams.get("wind_speed_unit")).toBe("ms");
  });

  it("uses the historical archive for older activities", async () => {
    const requests: URL[] = [];
    const fetchImpl = vi.fn(async (input: RequestInfo | URL) => {
      const url = new URL(String(input));
      requests.push(url);
      return json(
        openMeteoBody({
          times: ["2026-08-01T10:00:00Z"],
          temperatures: [21.4],
          precipitationChance: [null],
          weatherCode: [0],
        }),
      );
    });
    const result = await fetchActivityWeather(
      {
        latitude: 51.5072,
        longitude: -0.1276,
        at: new Date("2026-08-01T10:10:00Z"),
      },
      { fetchImpl: fetchImpl as unknown as typeof fetch, nowMs },
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.weather.source).toBe("archive");
    expect(result.weather.summary).toBe("Clear sky");
    expect(requests).toHaveLength(1);
    expect(requests[0]!.origin).toBe("https://archive-api.open-meteo.com");
    expect(requests[0]!.pathname).toBe("/v1/archive");
  });

  it("falls back to the archive when the forecast rejects an older date", async () => {
    const hosts: string[] = [];
    const fetchImpl = vi.fn(async (input: RequestInfo | URL) => {
      const url = new URL(String(input));
      hosts.push(url.origin);
      if (url.origin === "https://api.open-meteo.com") {
        return json({ error: true, reason: "out of range" }, 400);
      }
      return json(
        openMeteoBody({
          times: ["2026-10-20T10:00:00Z"],
          temperatures: [15],
        }),
      );
    });
    const result = await fetchActivityWeather(
      {
        latitude: 40.7128,
        longitude: -74.006,
        at: new Date("2026-10-20T10:05:00Z"),
      },
      { fetchImpl: fetchImpl as unknown as typeof fetch, nowMs },
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.weather.temperatureC).toBe(15);
    expect(result.weather.source).toBe("archive");
    expect(hosts).toEqual([
      "https://api.open-meteo.com",
      "https://archive-api.open-meteo.com",
    ]);
  });

  it("reports activities beyond the forecast window", async () => {
    const fetchImpl = vi.fn(async () => json({}));
    const result = await fetchActivityWeather(
      {
        latitude: 40.6413,
        longitude: -73.7781,
        at: new Date("2027-01-20T10:00:00Z"),
      },
      { fetchImpl: fetchImpl as unknown as typeof fetch, nowMs },
    );
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.reason).toBe("in_future");
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("returns no_data when the forecast has no usable hour", async () => {
    const fetchImpl = vi.fn(async () =>
      json(
        openMeteoBody({
          times: ["2026-12-22T10:00:00Z"],
          temperatures: [null],
        }),
      ),
    );
    const result = await fetchActivityWeather(
      {
        latitude: 40.6413,
        longitude: -73.7781,
        at: new Date("2026-12-22T10:00:00Z"),
      },
      { fetchImpl: fetchImpl as unknown as typeof fetch, nowMs },
    );
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.reason).toBe("no_data");
  });

  it("reports too_old when the archive rejects the date", async () => {
    const fetchImpl = vi.fn(async () => json({ error: true }, 400));
    const result = await fetchActivityWeather(
      {
        latitude: 40.6413,
        longitude: -73.7781,
        at: new Date("2026-06-01T10:00:00Z"),
      },
      { fetchImpl: fetchImpl as unknown as typeof fetch, nowMs: Date.parse("2026-12-22T12:00:00Z") },
    );
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.reason).toBe("too_old");
  });

  it("throws safe errors when Open-Meteo is unreachable or returns 5xx", async () => {
    const offline = vi.fn(async () => {
      throw new TypeError("network down");
    });
    await expect(
      fetchActivityWeather(
        {
          latitude: 40.6413,
          longitude: -73.7781,
          at: new Date(nowMs),
        },
        { fetchImpl: offline as unknown as typeof fetch, nowMs },
      ),
    ).rejects.toMatchObject({ code: "network", status: 502 });

    const failing = vi.fn(async () => json({ error: true }, 503));
    await expect(
      fetchActivityWeather(
        {
          latitude: 40.6413,
          longitude: -73.7781,
          at: new Date(nowMs),
        },
        { fetchImpl: failing as unknown as typeof fetch, nowMs },
      ),
    ).rejects.toMatchObject({ code: "upstream", status: 502 });
  });

  it("rejects invalid coordinates", async () => {
    await expect(
      fetchActivityWeather({
        latitude: 91,
        longitude: 0,
        at: new Date(nowMs),
      }),
    ).rejects.toMatchObject({ code: "invalid_query", status: 400 });
  });
});
