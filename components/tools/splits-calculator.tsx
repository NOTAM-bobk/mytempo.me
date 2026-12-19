"use client";

import { useMemo, useState } from "react";
import { ListOrdered } from "lucide-react";
import { inputClassName } from "@/components/ui/secret-input";
import { useUnitSystem } from "@/hooks/use-unit-system";
import {
  buildSplits,
  convertDistance,
  formatRaceTime,
  parseDurationInput,
  SPLIT_OPTIONS,
  type SplitOptionId,
} from "@/lib/tools";
import { formatDistanceShort, formatPace } from "@/lib/units";
import { cn } from "@/lib/utils";

function parseDistance(value: string): number | null {
  const parsed = Number(value.trim().replace(",", "."));
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

export function SplitsCalculator() {
  const unitSystem = useUnitSystem();
  const [distance, setDistance] = useState("10");
  const [distanceUnit, setDistanceUnit] = useState<"km" | "mi">(
    unitSystem === "imperial" ? "mi" : "km",
  );
  const [time, setTime] = useState("45:00");
  const [splitId, setSplitId] = useState<SplitOptionId>("1km");

  const distanceValue = parseDistance(distance);
  const timeSeconds = parseDurationInput(time);
  const splitOption =
    SPLIT_OPTIONS.find((option) => option.id === splitId) ?? SPLIT_OPTIONS[1];

  const distanceMeters =
    distanceValue !== null
      ? convertDistance(distanceValue, distanceUnit, "m")
      : null;
  const rows = useMemo(
    () =>
      distanceMeters !== null && timeSeconds !== null
        ? buildSplits(distanceMeters, timeSeconds, splitOption.meters)
        : [],
    [distanceMeters, splitOption.meters, timeSeconds],
  );

  const hasError = distanceValue === null || timeSeconds === null;
  const paceSecondsPerKm =
    distanceMeters && timeSeconds ? (timeSeconds / distanceMeters) * 1000 : null;

  return (
    <section
      aria-labelledby="splits-heading"
      className="rounded-xl border border-outline bg-surface p-4 shadow-panel sm:p-6"
    >
      <div className="flex items-start gap-3">
        <span
          aria-hidden="true"
          className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary-container text-on-primary-container"
        >
          <ListOrdered className="size-5" strokeWidth={1.75} />
        </span>
        <div className="min-w-0">
          <h2
            id="splits-heading"
            className="display-title text-[1.35rem] text-on-surface"
          >
            Splits calculator
          </h2>
          <p className="mt-0.5 text-sm text-muted">
            Turn a distance and a finish time into even splits.
          </p>
        </div>
      </div>

      <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <label
            htmlFor="splits-distance"
            className="block text-sm font-medium text-on-surface"
          >
            Distance
          </label>
          <div className="mt-1.5 flex gap-2">
            <input
              id="splits-distance"
              type="number"
              inputMode="decimal"
              min="0.1"
              step="any"
              value={distance}
              onChange={(event) => setDistance(event.target.value)}
              className={inputClassName(distanceValue === null)}
            />
            <select
              aria-label="Distance unit"
              value={distanceUnit}
              onChange={(event) =>
                setDistanceUnit(event.target.value === "mi" ? "mi" : "km")
              }
              className={cn(inputClassName(), "w-24 shrink-0")}
            >
              <option value="km">km</option>
              <option value="mi">mi</option>
            </select>
          </div>
        </div>

        <div>
          <label
            htmlFor="splits-time"
            className="block text-sm font-medium text-on-surface"
          >
            Finish time
          </label>
          <input
            id="splits-time"
            type="text"
            inputMode="decimal"
            autoComplete="off"
            spellCheck={false}
            placeholder="45:00"
            value={time}
            onChange={(event) => setTime(event.target.value)}
            aria-invalid={timeSeconds === null ? true : undefined}
            aria-describedby="splits-time-hint"
            className={inputClassName(timeSeconds === null, "mt-1.5 tnum")}
          />
          <p id="splits-time-hint" className="mt-1.5 text-xs text-muted">
            h:mm:ss, mm:ss, or minutes.
          </p>
        </div>

        <div>
          <label
            htmlFor="splits-length"
            className="block text-sm font-medium text-on-surface"
          >
            Split length
          </label>
          <select
            id="splits-length"
            value={splitId}
            onChange={(event) =>
              setSplitId(event.target.value as SplitOptionId)
            }
            className={cn(inputClassName(), "mt-1.5")}
          >
            {SPLIT_OPTIONS.map((option) => (
              <option key={option.id} value={option.id}>
                {option.label}
              </option>
            ))}
          </select>
        </div>

        {!hasError && paceSecondsPerKm !== null ? (
          <div className="sm:col-span-2 lg:col-span-1">
            <p className="text-sm font-medium text-muted">Target pace</p>
            <p className="tnum mt-1.5 text-lg font-semibold text-on-surface">
              {formatPace(paceSecondsPerKm, unitSystem)}
            </p>
            <p className="tnum mt-0.5 text-xs text-muted">
              {formatRaceTime(timeSeconds)} for{" "}
              {distanceValue !== null
                ? `${distanceValue} ${distanceUnit}`
                : ""}
            </p>
          </div>
        ) : null}
      </div>

      {hasError ? (
        <p role="status" className="mt-4 text-sm text-muted">
          Enter a distance above zero and a time like 45:00.
        </p>
      ) : (
        <div className="mt-5 border-t border-outline pt-4">
          <div className="overflow-x-auto">
            <div className="max-h-96 overflow-y-auto rounded-lg border border-outline">
              <table className="w-full min-w-[26rem] border-collapse text-left text-sm">
                <caption className="sr-only">
                  Even splits for {distance} {distanceUnit} in{" "}
                  {formatRaceTime(timeSeconds ?? 0)}
                </caption>
                <thead className="sticky top-0 bg-surface-muted text-xs text-muted">
                  <tr>
                    <th scope="col" className="px-3 py-2 font-medium">
                      Split
                    </th>
                    <th scope="col" className="px-3 py-2 font-medium">
                      Distance
                    </th>
                    <th scope="col" className="px-3 py-2 text-right font-medium">
                      Split time
                    </th>
                    <th scope="col" className="px-3 py-2 text-right font-medium">
                      Elapsed
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-outline">
                  {rows.map((row) => (
                    <tr
                      key={row.index}
                      className={cn(
                        row.index % 2 === 1
                          ? "bg-surface"
                          : "bg-surface-muted/35",
                        row.isPartial && "text-muted",
                      )}
                    >
                      <th
                        scope="row"
                        className="tnum px-3 py-2 font-medium text-on-surface"
                      >
                        {row.index}
                      </th>
                      <td className="tnum px-3 py-2 text-muted">
                        {row.isPartial
                          ? formatDistanceShort(row.distanceMeters, unitSystem)
                          : splitOption.label}
                      </td>
                      <td className="tnum px-3 py-2 text-right font-semibold text-on-surface">
                        {formatRaceTime(row.splitSeconds)}
                      </td>
                      <td className="tnum px-3 py-2 text-right text-muted">
                        {formatRaceTime(row.elapsedSeconds)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
          <p className="mt-3 text-xs text-muted">
            Even splits assume the same pace from start to finish. A partial
            last split is marked in metres.
          </p>
        </div>
      )}
    </section>
  );
}
