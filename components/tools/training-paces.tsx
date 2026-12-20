"use client";

import { useState } from "react";
import { Footprints } from "lucide-react";
import { ToolCard } from "@/components/tools/tool-card";
import { inputClassName } from "@/components/ui/secret-input";
import { useUnitSystem } from "@/hooks/use-unit-system";
import {
  getRaceDistance,
  getTrainingPaces,
  RACE_DISTANCE_OPTIONS,
  VDOT_DISTANCE_MAX_METERS,
  VDOT_DISTANCE_MIN_METERS,
  VDOT_MAX,
  VDOT_MIN,
  VDOT_TIME_MAX_SECONDS,
  VDOT_TIME_MIN_SECONDS,
  type RaceDistanceId,
  type TrainingPaceZone,
} from "@/lib/running-tools";
import {
  getZoneColorClass,
  parseDurationInput,
  parsePositiveInput,
} from "@/lib/tools";
import { formatDuration, formatPace, type UnitSystem } from "@/lib/units";
import { cn } from "@/lib/utils";

const CUSTOM_DISTANCE_UNITS = [
  { value: "km", label: "km", meters: 1_000 },
  { value: "mi", label: "mi", meters: 1_609.344 },
  { value: "m", label: "m", meters: 1 },
] as const;

type CustomDistanceUnit = (typeof CUSTOM_DISTANCE_UNITS)[number]["value"];

function formatPaceRange(
  zone: TrainingPaceZone,
  unitSystem: UnitSystem,
): string {
  const fast = formatPace(zone.fastSecondsPerKm, unitSystem);
  const slow = formatPace(zone.slowSecondsPerKm, unitSystem);
  return `${fast.replace(/ \/(?:km|mi)$/, "")}–${slow}`;
}

export function TrainingPaces() {
  const unitSystem = useUnitSystem();
  const [presetId, setPresetId] = useState<RaceDistanceId | "custom">("5k");
  const [customDistance, setCustomDistance] = useState("5");
  const [customUnit, setCustomUnit] = useState<CustomDistanceUnit>(
    unitSystem === "imperial" ? "mi" : "km",
  );
  const [time, setTime] = useState("20:00");

  const preset = presetId === "custom" ? null : getRaceDistance(presetId);
  const customValue = parsePositiveInput(customDistance);
  const customUnitMeters =
    CUSTOM_DISTANCE_UNITS.find((unit) => unit.value === customUnit)?.meters ??
    1_000;
  const distanceMeters = preset
    ? preset.meters
    : customValue !== null
      ? customValue * customUnitMeters
      : null;
  const timeSeconds = parseDurationInput(time);
  const result =
    distanceMeters !== null && timeSeconds !== null
      ? getTrainingPaces(distanceMeters, timeSeconds)
      : null;

  const distanceLabel = preset
    ? preset.label
    : `${customDistance.trim() || "—"} ${customUnit}`;

  let statusText =
    "Enter a race distance and finish time, like 5 km in 20:00. Estimates work best for races from 3 km to the marathon.";
  if (distanceMeters !== null && timeSeconds !== null && result === null) {
    if (
      distanceMeters < VDOT_DISTANCE_MIN_METERS ||
      distanceMeters > VDOT_DISTANCE_MAX_METERS
    ) {
      statusText = "Enter a race distance from 800 m to 100 km.";
    } else if (
      timeSeconds < VDOT_TIME_MIN_SECONDS ||
      timeSeconds > VDOT_TIME_MAX_SECONDS
    ) {
      statusText = "Enter a finish time from 1:00 to 24:00:00.";
    } else {
      statusText = `That result is outside the VDOT range of ${VDOT_MIN} to ${VDOT_MAX}. Check the distance and time.`;
    }
  }

  return (
    <ToolCard
      icon={Footprints}
      headingId="paces-heading"
      title="Training paces"
      description="Enter a recent race result to get your training pace bands, session ideas, and a VDOT estimate."
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label
            htmlFor="paces-distance"
            className="block text-sm font-medium text-on-surface"
          >
            Race distance
          </label>
          <select
            id="paces-distance"
            value={presetId}
            onChange={(event) =>
              setPresetId(event.target.value as RaceDistanceId | "custom")
            }
            className={cn(inputClassName(), "mt-1.5")}
          >
            {RACE_DISTANCE_OPTIONS.map((option) => (
              <option key={option.id} value={option.id}>
                {option.label}
              </option>
            ))}
            <option value="custom">Custom distance</option>
          </select>
          {presetId === "custom" ? (
            <div className="mt-2 flex gap-2">
              <input
                id="paces-custom-distance"
                type="number"
                inputMode="decimal"
                min="0.1"
                step="any"
                value={customDistance}
                onChange={(event) => setCustomDistance(event.target.value)}
                aria-label="Custom race distance"
                aria-invalid={customValue === null ? true : undefined}
                className={inputClassName(customValue === null)}
              />
              <select
                aria-label="Custom distance unit"
                value={customUnit}
                onChange={(event) =>
                  setCustomUnit(event.target.value as CustomDistanceUnit)
                }
                className={cn(inputClassName(), "w-24 shrink-0")}
              >
                {CUSTOM_DISTANCE_UNITS.map((unit) => (
                  <option key={unit.value} value={unit.value}>
                    {unit.label}
                  </option>
                ))}
              </select>
            </div>
          ) : null}
        </div>
        <div>
          <label
            htmlFor="paces-time"
            className="block text-sm font-medium text-on-surface"
          >
            Finish time
          </label>
          <input
            id="paces-time"
            type="text"
            inputMode="decimal"
            autoComplete="off"
            spellCheck={false}
            placeholder="20:00"
            value={time}
            onChange={(event) => setTime(event.target.value)}
            aria-invalid={timeSeconds === null ? true : undefined}
            aria-describedby="paces-time-hint"
            className={inputClassName(timeSeconds === null, "mt-1.5 tnum")}
          />
          <p id="paces-time-hint" className="mt-1.5 text-xs text-muted">
            h:mm:ss, mm:ss, or minutes. Use a recent race you ran hard.
          </p>
        </div>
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
              <p className="text-xs font-medium text-muted">VDOT estimate</p>
              <p className="display-number tnum mt-1 text-[clamp(2.4rem,8vw,3.25rem)] leading-none text-on-surface">
                {result.vdot.toFixed(1)}
              </p>
            </div>
            <p className="tnum text-sm text-muted">
              {distanceLabel} in {formatDuration(result.timeSeconds)} · race
              pace {formatPace(result.racePaceSecondsPerKm, unitSystem)}
            </p>
          </div>

          <dl className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
            {result.equivalents.map((race) => (
              <div
                key={race.id}
                className="min-w-0 rounded-xl border border-outline bg-surface-muted/45 px-3.5 py-2.5"
              >
                <dt className="text-xs font-medium text-muted">{race.label}</dt>
                <dd className="tnum mt-0.5 text-base font-semibold text-on-surface">
                  {formatDuration(race.timeSeconds)}
                </dd>
              </div>
            ))}
          </dl>

          <h3 className="mt-5 text-sm font-semibold text-on-surface">
            Pace bands
          </h3>
          <ol className="mt-3 grid gap-2.5">
            {result.zones.map((zone) => (
              <li
                key={zone.id}
                className="rounded-xl border border-outline bg-surface-muted/30 px-3.5 py-3"
              >
                <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                  <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5">
                    <span
                      aria-hidden="true"
                      className={cn(
                        "size-2.5 shrink-0 rounded-full",
                        getZoneColorClass(zone.zone),
                      )}
                    />
                    <h4 className="text-sm font-semibold text-on-surface">
                      {zone.name}
                    </h4>
                    <span className="tnum text-xs text-muted">
                      {zone.percentLow}–{zone.percentHigh}% VDOT
                    </span>
                  </div>
                  <p className="tnum text-base font-semibold text-on-surface">
                    {formatPaceRange(zone, unitSystem)}
                  </p>
                </div>
                <p className="mt-1.5 text-xs leading-relaxed text-muted">
                  {zone.effort}{" "}
                  <span className="font-medium text-on-surface">Try:</span>{" "}
                  {zone.session}
                </p>
              </li>
            ))}
          </ol>

          <p className="mt-4 text-xs leading-relaxed text-muted">
            Pace bands come from the Daniels–Gilbert VDOT model. Use them as a
            guide: how you feel, the weather, and the course all change the
            right pace. Estimates are less reliable for races under 3 km.
          </p>
        </div>
      )}
    </ToolCard>
  );
}
