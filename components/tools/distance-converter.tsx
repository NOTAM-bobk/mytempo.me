"use client";

import { useState } from "react";
import { ArrowLeftRight } from "lucide-react";
import { inputClassName } from "@/components/ui/secret-input";
import { useUnitSystem } from "@/hooks/use-unit-system";
import {
  convertDistance,
  convertPace,
  DISTANCE_CONVERTER_TARGETS,
  DISTANCE_UNITS,
  parseDurationInput,
  type DistanceUnitId,
} from "@/lib/tools";
import { cn } from "@/lib/utils";

const RESULT_UNITS: Record<
  string,
  { label: string; short: string }
> = Object.fromEntries(
  DISTANCE_UNITS.map((unit) => [unit.id, { label: unit.label, short: unit.shortLabel }]),
);

function formatNumber(value: number): string {
  if (value === 0) return "0";
  const rounded = Number(value.toFixed(value >= 100 ? 2 : 3));
  return new Intl.NumberFormat("en-US", { maximumFractionDigits: 3 }).format(
    rounded,
  );
}

function formatPaceClock(seconds: number): string {
  const total = Math.round(seconds);
  const minutes = Math.floor(total / 60);
  const secs = total % 60;
  return `${minutes}:${String(secs).padStart(2, "0")}`;
}

export function DistanceConverter() {
  const unitSystem = useUnitSystem();
  const defaultUnit: DistanceUnitId = unitSystem === "imperial" ? "mi" : "km";
  const [value, setValue] = useState("10");
  const [fromUnit, setFromUnit] = useState<DistanceUnitId>(defaultUnit);
  const [pace, setPace] = useState("5:00");
  const [paceUnit, setPaceUnit] = useState<"km" | "mi">(
    unitSystem === "imperial" ? "mi" : "km",
  );

  const trimmedValue = value.trim();
  const parsed = Number(trimmedValue.replace(",", "."));
  const distance =
    trimmedValue !== "" && Number.isFinite(parsed) && parsed >= 0
      ? parsed
      : null;
  const paceSeconds = parseDurationInput(pace);
  const otherPaceUnit = paceUnit === "km" ? "mi" : "km";
  const targetPace =
    paceSeconds !== null
      ? convertPace(paceSeconds, paceUnit, otherPaceUnit)
      : null;

  return (
    <section
      aria-labelledby="convert-heading"
      className="rounded-xl border border-outline bg-surface p-4 shadow-panel sm:p-6"
    >
      <div className="flex items-start gap-3">
        <span
          aria-hidden="true"
          className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary-container text-on-primary-container"
        >
          <ArrowLeftRight className="size-5" strokeWidth={1.75} />
        </span>
        <div className="min-w-0">
          <h2
            id="convert-heading"
            className="display-title text-[1.35rem] text-on-surface"
          >
            Distance &amp; pace converter
          </h2>
          <p className="mt-0.5 text-sm text-muted">
            Switch distances between metric and imperial units, and convert
            pace per kilometre to pace per mile.
          </p>
        </div>
      </div>

      <div className="mt-5 grid gap-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div>
          <label
            htmlFor="convert-value"
            className="block text-sm font-medium text-on-surface"
          >
            Distance
          </label>
          <input
            id="convert-value"
            type="number"
            inputMode="decimal"
            min="0"
            step="any"
            value={value}
            onChange={(event) => setValue(event.target.value)}
            aria-invalid={distance === null ? true : undefined}
            className={inputClassName(distance === null, "mt-1.5")}
          />
        </div>
        <div>
          <label
            htmlFor="convert-from"
            className="block text-sm font-medium text-on-surface"
          >
            From unit
          </label>
          <select
            id="convert-from"
            value={fromUnit}
            onChange={(event) =>
              setFromUnit(event.target.value as DistanceUnitId)
            }
            className={cn(inputClassName(), "mt-1.5")}
          >
            {DISTANCE_UNITS.map((unit) => (
              <option key={unit.id} value={unit.id}>
                {unit.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {distance === null ? (
        <p role="status" className="mt-4 text-sm text-muted">
          Enter a distance of zero or more.
        </p>
      ) : (
        <dl className="mt-5 grid grid-cols-2 gap-3 border-t border-outline pt-4 sm:grid-cols-3 lg:grid-cols-5">
          {DISTANCE_CONVERTER_TARGETS.map((target) => {
            const converted = convertDistance(distance, fromUnit, target.id);
            const meta = RESULT_UNITS[target.id];
            const isSource = target.id === fromUnit;
            return (
              <div
                key={target.id}
                className={cn(
                  "min-w-0 rounded-xl border px-3.5 py-3",
                  isSource
                    ? "border-outline-strong bg-surface-muted/60"
                    : "border-outline bg-surface",
                )}
              >
                <dt className="text-xs font-medium text-muted">
                  {meta?.label ?? target.label}
                </dt>
                <dd className="tnum mt-1 break-words text-lg font-semibold text-on-surface">
                  {converted === null ? "—" : formatNumber(converted)}{" "}
                  <span className="text-xs font-medium text-muted">
                    {meta?.short}
                  </span>
                </dd>
              </div>
            );
          })}
        </dl>
      )}

      <div className="mt-6 border-t border-outline pt-5">
        <h3 className="text-sm font-semibold text-on-surface">Pace converter</h3>
        <div className="mt-3 grid gap-4 sm:grid-cols-3">
          <div>
            <label
              htmlFor="convert-pace"
              className="block text-sm font-medium text-on-surface"
            >
              Pace
            </label>
            <input
              id="convert-pace"
              type="text"
              inputMode="decimal"
              autoComplete="off"
              spellCheck={false}
              placeholder="5:00"
              value={pace}
              onChange={(event) => setPace(event.target.value)}
              aria-invalid={paceSeconds === null ? true : undefined}
              className={inputClassName(paceSeconds === null, "mt-1.5 tnum")}
            />
          </div>
          <div>
            <label
              htmlFor="convert-pace-unit"
              className="block text-sm font-medium text-on-surface"
            >
              Pace per
            </label>
            <select
              id="convert-pace-unit"
              value={paceUnit}
              onChange={(event) =>
                setPaceUnit(event.target.value === "mi" ? "mi" : "km")
              }
              className={cn(inputClassName(), "mt-1.5")}
            >
              <option value="km">Kilometre (min/km)</option>
              <option value="mi">Mile (min/mi)</option>
            </select>
          </div>
          <div>
            <p className="text-sm font-medium text-muted">
              {paceUnit === "km" ? "Pace per mile" : "Pace per kilometre"}
            </p>
            {paceSeconds !== null && targetPace !== null ? (
              <p className="tnum mt-1.5 text-lg font-semibold text-on-surface">
                {formatPaceClock(targetPace)} /{otherPaceUnit}
              </p>
            ) : (
              <p className="mt-1.5 text-sm text-muted">
                Enter a pace like 5:00.
              </p>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
