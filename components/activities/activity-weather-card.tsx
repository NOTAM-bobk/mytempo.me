"use client";

import { CloudSun, Droplets, RefreshCw, Thermometer, Wind } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { useActivityWeather } from "@/hooks/use-activity-detail";
import { formatSpeed, formatTemperature, type UnitSystem } from "@/lib/units";
import { windDirectionLabel } from "@/lib/weather";

function formatClock(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  try {
    return date.toLocaleTimeString(undefined, {
      hour: "numeric",
      minute: "2-digit",
    });
  } catch {
    return "";
  }
}

type WeatherStat = {
  label: string;
  value: string;
};

/** Weather at the activity start from Open-Meteo. */
export function ActivityWeatherCard({
  activityId,
  latitude,
  longitude,
  at,
  unitSystem,
}: {
  activityId: string;
  latitude: number;
  longitude: number;
  at: string;
  unitSystem: UnitSystem;
}) {
  const query = useActivityWeather(activityId, latitude, longitude, at);
  const result = query.data;

  let content: React.ReactNode;
  if (query.isPending) {
    content = (
      <div aria-busy="true" aria-label="Loading weather" className="mt-3">
        <span className="sr-only">Loading weather...</span>
        <div aria-hidden="true" className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          {Array.from({ length: 4 }, (_, index) => (
            <Skeleton key={index} className="h-16" rounded="2xl" />
          ))}
        </div>
      </div>
    );
  } else if (query.isError) {
    content = (
      <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-surface-muted/60 px-3.5 py-3">
        <p className="text-sm text-muted">
          Weather could not load from Open-Meteo.
        </p>
        <button
          type="button"
          onClick={() => void query.refetch()}
          disabled={query.isFetching}
          className="inline-flex items-center gap-1.5 rounded-lg border border-outline-strong bg-surface px-3 py-1.5 text-xs font-semibold text-on-surface transition-colors hover:bg-surface-muted disabled:opacity-60"
        >
          <RefreshCw
            aria-hidden="true"
            className={query.isFetching ? "size-3.5 animate-spin" : "size-3.5"}
          />
          Try again
        </button>
      </div>
    );
  } else if (!result || !result.ok) {
    content = (
      <p className="mt-3 rounded-2xl bg-surface-muted/60 px-3.5 py-3 text-sm leading-relaxed text-muted">
        {result?.message ??
          "Weather is not available for this activity time."}
      </p>
    );
  } else {
    const weather = result.weather;
    const stats: WeatherStat[] = [];
    stats.push({
      label: "Temperature",
      value: formatTemperature(weather.temperatureC, unitSystem),
    });
    if (
      weather.feelsLikeC !== null &&
      Math.abs(weather.feelsLikeC - weather.temperatureC) >= 1
    ) {
      stats.push({
        label: "Feels like",
        value: formatTemperature(weather.feelsLikeC, unitSystem),
      });
    }
    if (weather.windSpeedMps !== null) {
      const direction = windDirectionLabel(weather.windDirectionDeg);
      const gust =
        weather.windGustMps !== null
          ? `gusts ${formatSpeed(weather.windGustMps, unitSystem)}`
          : null;
      stats.push({
        label: "Wind",
        value: [
          formatSpeed(weather.windSpeedMps, unitSystem),
          direction ? `from ${direction}` : null,
          gust,
        ]
          .filter(Boolean)
          .join(" · "),
      });
    }
    if (weather.humidityPercent !== null) {
      stats.push({
        label: "Humidity",
        value: `${Math.round(weather.humidityPercent)}%`,
      });
    }
    if (weather.precipitationChancePercent !== null) {
      stats.push({
        label: "Rain chance",
        value: `${Math.round(weather.precipitationChancePercent)}%`,
      });
    } else if (weather.precipitationMm !== null && weather.precipitationMm > 0) {
      stats.push({
        label: "Rain",
        value: `${weather.precipitationMm.toFixed(1)} mm`,
      });
    }

    const clock = formatClock(weather.observedAt);
    const sourceText =
      weather.source === "archive"
        ? `Historical weather${clock ? ` · ${clock}` : ""}`
        : `Hourly weather${clock ? ` · ${clock}` : ""}`;

    content = (
      <>
        <div className="mt-3 flex flex-wrap items-baseline gap-x-2 gap-y-1">
          <p className="text-sm font-semibold text-on-surface">
            {weather.summary}
          </p>
        </div>
        {stats.length > 0 ? (
          <dl className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-4">
            {stats.map((stat) => {
              const Icon =
                stat.label === "Wind"
                  ? Wind
                  : stat.label === "Humidity" || stat.label === "Rain chance" || stat.label === "Rain"
                    ? Droplets
                    : Thermometer;
              return (
                <div
                  key={stat.label}
                  className="min-w-0 rounded-2xl bg-surface-container/45 px-3.5 py-3"
                >
                  <dt className="flex items-center gap-1.5 truncate text-[0.62rem] font-semibold text-muted">
                    <Icon
                      aria-hidden="true"
                      className="size-3 shrink-0"
                      strokeWidth={1.9}
                    />
                    {stat.label}
                  </dt>
                  <dd className="tnum mt-1 truncate text-[0.9rem] font-semibold text-on-surface">
                    {stat.value}
                  </dd>
                </div>
              );
            })}
          </dl>
        ) : null}
        <p className="mt-2.5 text-[0.68rem] text-muted">
          {sourceText} · Weather data by{" "}
          <a
            href="https://open-meteo.com/"
            target="_blank"
            rel="noopener noreferrer"
            className="underline decoration-outline-strong underline-offset-2 transition-colors hover:text-on-surface"
          >
            Open-Meteo.com
          </a>
        </p>
      </>
    );
  }

  return (
    <section
      aria-labelledby="activity-weather-heading"
      className="rounded-xl border border-outline bg-surface px-4 py-4 shadow-panel sm:px-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2
          id="activity-weather-heading"
          className="flex items-center gap-2 text-sm font-semibold text-on-surface"
        >
          <CloudSun
            aria-hidden="true"
            className="size-4 shrink-0 text-muted"
            strokeWidth={1.9}
          />
          Weather at start
        </h2>
      </div>
      {content}
    </section>
  );
}
