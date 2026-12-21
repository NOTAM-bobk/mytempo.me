"use client";

import { useState } from "react";
import { Mountain } from "lucide-react";
import { ToolCard } from "@/components/tools/tool-card";
import { inputClassName } from "@/components/ui/secret-input";
import { useUnitSystem } from "@/hooks/use-unit-system";
import {
  GAP_SPEED_MAX_METERS_PER_MINUTE,
  GAP_SPEED_MIN_METERS_PER_MINUTE,
  gradeAdjustedPace,
} from "@/lib/running-tools";
import {
  parseDurationInput,
  parseNonNegativeInput,
  parsePositiveInput,
} from "@/lib/tools";
import {
  formatDuration,
  formatElevation,
  formatPace,
  METERS_PER_FOOT,
  METERS_PER_MILE,
} from "@/lib/units";
import { cn } from "@/lib/utils";

export function GapCalculator() {
  const unitSystem = useUnitSystem();
  const [distance, setDistance] = useState(
    unitSystem === "imperial" ? "6.2" : "10",
  );
  const [distanceUnit, setDistanceUnit] = useState<"km" | "mi">(
    unitSystem === "imperial" ? "mi" : "km",
  );
  const [time, setTime] = useState("50:00");
  const [gain, setGain] = useState(unitSystem === "imperial" ? "328" : "100");
  const [gainUnit, setGainUnit] = useState<"m" | "ft">(
    unitSystem === "imperial" ? "ft" : "m",
  );
  const [uphillOnly, setUphillOnly] = useState(false);

  const distanceValue = parsePositiveInput(distance);
  const timeSeconds = parseDurationInput(time);
  const gainValue = parseNonNegativeInput(gain);
  const distanceMeters =
    distanceValue !== null
      ? distanceValue * (distanceUnit === "mi" ? METERS_PER_MILE : 1_000)
      : null;
  const gainMeters =
    gainValue !== null
      ? gainValue * (gainUnit === "ft" ? METERS_PER_FOOT : 1)
      : null;

  const result =
    distanceMeters !== null && timeSeconds !== null && gainMeters !== null
      ? gradeAdjustedPace({
          distanceMeters,
          timeSeconds,
          elevationGainMeters: gainMeters,
          uphillOnly,
        })
      : null;

  const paceUnit = unitSystem === "imperial" ? "mi" : "km";
  const paceDelta = result
    ? Math.round(
        result.paceDeltaSecondsPerKm *
          (unitSystem === "imperial" ? METERS_PER_MILE / 1_000 : 1),
      )
    : 0;
  const distanceLabel = `${distance.trim() || "—"} ${distanceUnit}`;

  let statusText =
    "Enter a run distance, a finish time like 50:00, and a climb of zero or more.";
  if (
    distanceMeters !== null &&
    timeSeconds !== null &&
    gainMeters !== null &&
    result === null
  ) {
    const speedMetersPerMinute = distanceMeters / (timeSeconds / 60);
    if (gainMeters > distanceMeters) {
      statusText = "The climb cannot be larger than the run distance.";
    } else if (
      speedMetersPerMinute < GAP_SPEED_MIN_METERS_PER_MINUTE ||
      speedMetersPerMinute > GAP_SPEED_MAX_METERS_PER_MINUTE
    ) {
      const fast = formatPace(
        60_000 / GAP_SPEED_MAX_METERS_PER_MINUTE,
        unitSystem,
      );
      const slow = formatPace(
        60_000 / GAP_SPEED_MIN_METERS_PER_MINUTE,
        unitSystem,
      );
      statusText = `Keep the pace between ${fast} and ${slow}.`;
    } else {
      statusText =
        "The climb is too large for this pace. Lower the climb or check the time.";
    }
  }

  return (
    <ToolCard
      icon={Mountain}
      headingId="gap-heading"
      title="Grade-adjusted pace"
      description="See the flat-ground pace and finish time that match the effort of a hilly run."
    >
      <div className="grid gap-4 sm:grid-cols-3">
        <div>
          <label
            htmlFor="gap-distance"
            className="block text-sm font-medium text-on-surface"
          >
            Distance
          </label>
          <div className="mt-1.5 flex gap-2">
            <input
              id="gap-distance"
              type="number"
              inputMode="decimal"
              min="0.1"
              step="any"
              value={distance}
              onChange={(event) => setDistance(event.target.value)}
              aria-invalid={distanceValue === null ? true : undefined}
              className={inputClassName(distanceValue === null)}
            />
            <select
              aria-label="Distance unit"
              value={distanceUnit}
              onChange={(event) =>
                setDistanceUnit(event.target.value === "mi" ? "mi" : "km")
              }
              className={cn(inputClassName(), "w-20 shrink-0")}
            >
              <option value="km">km</option>
              <option value="mi">mi</option>
            </select>
          </div>
        </div>

        <div>
          <label
            htmlFor="gap-time"
            className="block text-sm font-medium text-on-surface"
          >
            Finish time
          </label>
          <input
            id="gap-time"
            type="text"
            inputMode="decimal"
            autoComplete="off"
            spellCheck={false}
            placeholder="50:00"
            value={time}
            onChange={(event) => setTime(event.target.value)}
            aria-invalid={timeSeconds === null ? true : undefined}
            aria-describedby="gap-time-hint"
            className={inputClassName(timeSeconds === null, "mt-1.5 tnum")}
          />
          <p id="gap-time-hint" className="mt-1.5 text-xs text-muted">
            h:mm:ss, mm:ss, or minutes.
          </p>
        </div>

        <div>
          <label
            htmlFor="gap-gain"
            className="block text-sm font-medium text-on-surface"
          >
            Elevation gain
          </label>
          <div className="mt-1.5 flex gap-2">
            <input
              id="gap-gain"
              type="number"
              inputMode="decimal"
              min="0"
              step="any"
              value={gain}
              onChange={(event) => setGain(event.target.value)}
              aria-invalid={gainValue === null ? true : undefined}
              aria-describedby="gap-gain-hint"
              className={inputClassName(gainValue === null)}
            />
            <select
              aria-label="Elevation unit"
              value={gainUnit}
              onChange={(event) =>
                setGainUnit(event.target.value === "ft" ? "ft" : "m")
              }
              className={cn(inputClassName(), "w-20 shrink-0")}
            >
              <option value="m">m</option>
              <option value="ft">ft</option>
            </select>
          </div>
          <p id="gap-gain-hint" className="mt-1.5 text-xs text-muted">
            Total climb, not net elevation. Enter 0 for flat.
          </p>
        </div>
      </div>

      <label className="mt-3 flex cursor-pointer items-start gap-2.5 rounded-xl border border-outline bg-surface-muted/40 px-3.5 py-3">
        <input
          type="checkbox"
          checked={uphillOnly}
          onChange={(event) => setUphillOnly(event.target.checked)}
          className="mt-0.5 size-4 shrink-0 accent-[var(--primary)]"
        />
        <span className="min-w-0">
          <span className="block text-sm font-medium text-on-surface">
            Uphill only
          </span>
          <span className="mt-0.5 block text-xs leading-relaxed text-muted">
            Turn on for hill reps or a treadmill climb. Leave it off for looped
            or out-and-back hills, where the descent gives some time back.
          </span>
        </span>
      </label>

      {result === null ? (
        <p
          role="status"
          className="mt-5 border-t border-outline pt-4 text-sm text-muted"
        >
          {statusText}
        </p>
      ) : (
        <div className="mt-5 border-t border-outline pt-5">
          <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-3">
            <div>
              <p className="text-xs font-medium text-muted">
                Grade-adjusted pace
              </p>
              <p className="display-number tnum mt-1 text-[clamp(2.4rem,8vw,3.25rem)] leading-none text-on-surface">
                {formatPace(result.gapSecondsPerKm, unitSystem)}
              </p>
            </div>
            <span
              className={cn(
                "inline-flex rounded-full px-2.5 py-1 text-xs font-medium leading-none",
                result.isFlat
                  ? "bg-surface-container text-muted"
                  : "bg-secondary-container text-on-secondary-container",
              )}
            >
              {result.isFlat
                ? "Flat course"
                : paceDelta > 0
                  ? `≈ ${paceDelta} s/${paceUnit} faster on flat`
                  : "Nearly flat"}
            </span>
          </div>

          <dl className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="min-w-0 rounded-xl border border-outline bg-surface-muted/45 px-3.5 py-3">
              <dt className="text-xs font-medium text-muted">
                Flat-equivalent time
              </dt>
              <dd className="tnum mt-1 text-base font-semibold text-on-surface">
                {formatDuration(result.flatEquivalentSeconds)}
              </dd>
            </div>
            <div className="min-w-0 rounded-xl border border-outline bg-surface-muted/45 px-3.5 py-3">
              <dt className="text-xs font-medium text-muted">Actual pace</dt>
              <dd className="tnum mt-1 text-base font-semibold text-on-surface">
                {formatPace(result.actualPaceSecondsPerKm, unitSystem)}
              </dd>
            </div>
            <div className="min-w-0 rounded-xl border border-outline bg-surface-muted/45 px-3.5 py-3">
              <dt className="text-xs font-medium text-muted">Climb</dt>
              <dd className="tnum mt-1 text-base font-semibold text-on-surface">
                {formatElevation(result.elevationGainMeters, unitSystem)}
              </dd>
            </div>
            <div className="min-w-0 rounded-xl border border-outline bg-surface-muted/45 px-3.5 py-3">
              <dt className="text-xs font-medium text-muted">Extra effort</dt>
              <dd className="tnum mt-1 text-base font-semibold text-on-surface">
                +{result.extraOxygenPercent.toFixed(1)}%
              </dd>
            </div>
          </dl>

          <p className="mt-4 text-sm leading-relaxed text-muted">
            {result.isFlat
              ? "There is no climb to adjust for, so your grade-adjusted pace matches your actual pace."
              : `The climb adds about ${result.extraOxygenPercent.toFixed(1)}% to the oxygen cost of this run. On flat ground, the same effort would cover ${distanceLabel} in ${formatDuration(result.flatEquivalentSeconds)}.`}
          </p>
          <p className="mt-3 text-xs leading-relaxed text-muted">
            Based on D. B. Dill&apos;s climb cost of 1.31 ml of oxygen per
            kilogram per metre climbed. Downhill running credits 45% of the
            uphill cost unless you select uphill only. Garmin and Strava use
            their own adjustments, so their numbers will differ a little.
          </p>
        </div>
      )}
    </ToolCard>
  );
}
