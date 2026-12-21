"use client";

import { useState } from "react";
import { Flame } from "lucide-react";
import { ToolCard } from "@/components/tools/tool-card";
import { inputClassName } from "@/components/ui/secret-input";
import { useUnitSystem } from "@/hooks/use-unit-system";
import {
  CALORIE_DISTANCE_MAX_METERS,
  CALORIE_DISTANCE_MIN_METERS,
  CALORIE_TIME_MAX_SECONDS,
  CALORIE_TIME_MIN_SECONDS,
  CALORIE_WEIGHT_MAX_KG,
  CALORIE_WEIGHT_MIN_KG,
  RUNNING_SPEED_MAX_KMH,
  RUNNING_SPEED_MIN_KMH,
  runningCalories,
} from "@/lib/running-tools";
import {
  parseDurationInput,
  parseNonNegativeInput,
  parsePositiveInput,
} from "@/lib/tools";
import {
  formatDistanceShort,
  formatDuration,
  formatPace,
  METERS_PER_FOOT,
  METERS_PER_MILE,
  POUNDS_PER_KG,
} from "@/lib/units";
import { cn } from "@/lib/utils";

const wholeNumber = new Intl.NumberFormat("en-US");

export function CalorieCalculator() {
  const unitSystem = useUnitSystem();
  const imperial = unitSystem === "imperial";
  const [weight, setWeight] = useState(imperial ? "154" : "70");
  const [weightUnit, setWeightUnit] = useState<"kg" | "lb">(
    imperial ? "lb" : "kg",
  );
  const [distance, setDistance] = useState(imperial ? "6.2" : "10");
  const [distanceUnit, setDistanceUnit] = useState<"km" | "mi">(
    imperial ? "mi" : "km",
  );
  const [time, setTime] = useState("45:00");
  const [gain, setGain] = useState("0");
  const [gainUnit, setGainUnit] = useState<"m" | "ft">(imperial ? "ft" : "m");
  const [uphillOnly, setUphillOnly] = useState(false);

  const weightValue = parsePositiveInput(weight);
  const weightKg =
    weightValue !== null
      ? weightUnit === "lb"
        ? weightValue / POUNDS_PER_KG
        : weightValue
      : null;
  const distanceValue = parsePositiveInput(distance);
  const distanceMeters =
    distanceValue !== null
      ? distanceValue * (distanceUnit === "mi" ? METERS_PER_MILE : 1_000)
      : null;
  const timeSeconds = parseDurationInput(time);
  const gainValue = parseNonNegativeInput(gain);
  const gainMeters =
    gainValue !== null
      ? gainValue * (gainUnit === "ft" ? METERS_PER_FOOT : 1)
      : null;

  const result =
    weightKg !== null &&
    distanceMeters !== null &&
    timeSeconds !== null &&
    gainMeters !== null
      ? runningCalories({
          weightKg,
          distanceMeters,
          timeSeconds,
          elevationGainMeters: gainMeters,
          uphillOnly,
        })
      : null;

  let statusText = "Enter a weight, a distance, and a duration like 45:00.";
  if (
    weightKg !== null &&
    distanceMeters !== null &&
    timeSeconds !== null &&
    gainMeters !== null &&
    result === null
  ) {
    const speedKmh = distanceMeters / 1_000 / (timeSeconds / 3_600);
    if (weightKg < CALORIE_WEIGHT_MIN_KG || weightKg > CALORIE_WEIGHT_MAX_KG) {
      statusText = "Weight must be between 25 and 300 kg (55 and 661 lb).";
    } else if (
      distanceMeters < CALORIE_DISTANCE_MIN_METERS ||
      distanceMeters > CALORIE_DISTANCE_MAX_METERS
    ) {
      statusText = "Distance must be between 0.1 and 500 km (0.06 and 311 mi).";
    } else if (
      timeSeconds < CALORIE_TIME_MIN_SECONDS ||
      timeSeconds > CALORIE_TIME_MAX_SECONDS
    ) {
      statusText = "Duration must be between 0:30 and 48:00:00.";
    } else if (gainMeters > distanceMeters) {
      statusText = "The climb cannot be larger than the run distance.";
    } else if (
      speedKmh < RUNNING_SPEED_MIN_KMH ||
      speedKmh > RUNNING_SPEED_MAX_KMH
    ) {
      statusText = "Pace must be between 2:00 and 15:00 per km (4 and 30 km/h).";
    } else {
      statusText =
        "The climb is too large for this pace. Lower the climb or check the duration.";
    }
  }

  return (
    <ToolCard
      icon={Flame}
      headingId="calories-heading"
      title="Running calories"
      description="Estimate the energy you burn on a run from your weight, pace, and climbing."
    >
      <div className="grid gap-4 sm:grid-cols-3">
        <div>
          <label
            htmlFor="calories-weight"
            className="block text-sm font-medium text-on-surface"
          >
            Weight
          </label>
          <div className="mt-1.5 flex gap-2">
            <input
              id="calories-weight"
              type="number"
              inputMode="decimal"
              min="1"
              step="any"
              value={weight}
              onChange={(event) => setWeight(event.target.value)}
              aria-invalid={weightValue === null ? true : undefined}
              className={inputClassName(weightValue === null)}
            />
            <select
              aria-label="Weight unit"
              value={weightUnit}
              onChange={(event) =>
                setWeightUnit(event.target.value === "lb" ? "lb" : "kg")
              }
              className={cn(inputClassName(), "w-20 shrink-0")}
            >
              <option value="kg">kg</option>
              <option value="lb">lb</option>
            </select>
          </div>
        </div>

        <div>
          <label
            htmlFor="calories-distance"
            className="block text-sm font-medium text-on-surface"
          >
            Distance
          </label>
          <div className="mt-1.5 flex gap-2">
            <input
              id="calories-distance"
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
            htmlFor="calories-time"
            className="block text-sm font-medium text-on-surface"
          >
            Duration
          </label>
          <input
            id="calories-time"
            type="text"
            inputMode="decimal"
            autoComplete="off"
            spellCheck={false}
            placeholder="45:00"
            value={time}
            onChange={(event) => setTime(event.target.value)}
            aria-invalid={timeSeconds === null ? true : undefined}
            aria-describedby="calories-time-hint"
            className={inputClassName(timeSeconds === null, "mt-1.5 tnum")}
          />
          <p id="calories-time-hint" className="mt-1.5 text-xs text-muted">
            h:mm:ss, mm:ss, or minutes.
          </p>
        </div>
      </div>

      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <div>
          <label
            htmlFor="calories-gain"
            className="block text-sm font-medium text-on-surface"
          >
            Elevation gain (optional)
          </label>
          <div className="mt-1.5 flex gap-2">
            <input
              id="calories-gain"
              type="number"
              inputMode="decimal"
              min="0"
              step="any"
              value={gain}
              onChange={(event) => setGain(event.target.value)}
              aria-invalid={gainValue === null ? true : undefined}
              aria-describedby="calories-gain-hint"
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
          <p id="calories-gain-hint" className="mt-1.5 text-xs text-muted">
            Total climb. Leave at 0 for a flat run.
          </p>
        </div>

        <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-outline bg-surface-muted/40 px-3.5 py-3 sm:self-start sm:mt-7">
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
              Turn on for hill reps or a treadmill climb. Leave it off for
              looped hills.
            </span>
          </span>
        </label>
      </div>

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
                Calories burned
              </p>
              <p className="display-number tnum mt-1 text-[clamp(2.4rem,8vw,3.25rem)] leading-none text-on-surface">
                {wholeNumber.format(Math.round(result.totalKcal))}{" "}
                <span className="text-base font-medium text-muted">kcal</span>
              </p>
            </div>
            <p className="tnum text-sm text-muted">
              {formatDistanceShort(result.distanceMeters, unitSystem)} in{" "}
              {formatDuration(result.timeSeconds)} ·{" "}
              {formatPace(result.paceSecondsPerKm, unitSystem)}
            </p>
          </div>

          <dl className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="min-w-0 rounded-xl border border-outline bg-surface-muted/45 px-3.5 py-3">
              <dt className="text-xs font-medium text-muted">Net calories</dt>
              <dd className="tnum mt-1 text-base font-semibold text-on-surface">
                {wholeNumber.format(Math.round(result.netKcal))} kcal
              </dd>
            </div>
            <div className="min-w-0 rounded-xl border border-outline bg-surface-muted/45 px-3.5 py-3">
              <dt className="text-xs font-medium text-muted">Energy</dt>
              <dd className="tnum mt-1 text-base font-semibold text-on-surface">
                {wholeNumber.format(Math.round(result.kilojoules))} kJ
              </dd>
            </div>
            <div className="min-w-0 rounded-xl border border-outline bg-surface-muted/45 px-3.5 py-3">
              <dt className="text-xs font-medium text-muted">
                Average effort
              </dt>
              <dd className="tnum mt-1 text-base font-semibold text-on-surface">
                {result.mets.toFixed(1)} METs
              </dd>
            </div>
            <div className="min-w-0 rounded-xl border border-outline bg-surface-muted/45 px-3.5 py-3">
              <dt className="text-xs font-medium text-muted">Per hour</dt>
              <dd className="tnum mt-1 text-base font-semibold text-on-surface">
                {wholeNumber.format(
                  Math.round(result.totalKcal / result.durationHours),
                )}{" "}
                kcal
              </dd>
            </div>
          </dl>

          {result.climbKcal >= 0.5 ? (
            <p className="tnum mt-3 text-sm text-muted">
              About {wholeNumber.format(Math.round(result.climbKcal))} kcal of
              the total comes from the climb.
            </p>
          ) : null}

          <p className="mt-3 text-xs leading-relaxed text-muted">
            Flat running uses the 2024 Compendium of Physical Activities MET
            values for your pace. Climbing adds 1.31 ml of oxygen per kilogram
            per metre, with a 45% credit for downhill when uphill only is off.
            Net calories leave out what you would burn at rest. Real burn
            varies with age, fitness, and terrain.
          </p>
        </div>
      )}
    </ToolCard>
  );
}
