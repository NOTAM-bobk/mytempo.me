"use client";

import { useState } from "react";
import { Milestone, Printer } from "lucide-react";
import { ToolCard } from "@/components/tools/tool-card";
import { buttonClassName } from "@/components/ui/button";
import { inputClassName } from "@/components/ui/secret-input";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { useUnitSystem } from "@/hooks/use-unit-system";
import {
  buildPaceBand,
  getRaceDistance,
  PACE_BAND_DISTANCE_MAX_METERS,
  PACE_BAND_DISTANCE_MIN_METERS,
  PACE_BAND_MAX_SPLITS,
  PACE_BAND_SPLIT_OPTIONS,
  PACE_BAND_STRATEGIES,
  PACE_BAND_TIME_MAX_SECONDS,
  PACE_BAND_TIME_MIN_SECONDS,
  type PaceBandSplitId,
  type PaceBandStrategy,
} from "@/lib/running-tools";
import { parseDurationInput, parsePositiveInput } from "@/lib/tools";
import {
  formatDistanceShort,
  formatDuration,
  formatPace,
  METERS_PER_MILE,
} from "@/lib/units";
import { cn } from "@/lib/utils";

const BAND_PRESET_IDS = ["5k", "10k", "10mi", "half", "marathon"] as const;
const BAND_PRESETS = BAND_PRESET_IDS.map((id) => getRaceDistance(id));

type BandPresetId = (typeof BAND_PRESET_IDS)[number] | "custom";

export function PaceBand() {
  const unitSystem = useUnitSystem();
  const [presetId, setPresetId] = useState<BandPresetId>("marathon");
  const [customDistance, setCustomDistance] = useState(
    unitSystem === "imperial" ? "10" : "15",
  );
  const [customUnit, setCustomUnit] = useState<"km" | "mi">(
    unitSystem === "imperial" ? "mi" : "km",
  );
  const [time, setTime] = useState("4:00:00");
  const [splitId, setSplitId] = useState<PaceBandSplitId>(
    unitSystem === "imperial" ? "5mi" : "5km",
  );
  const [strategy, setStrategy] = useState<PaceBandStrategy>("even");
  const [includeHalfway, setIncludeHalfway] = useState(true);
  const [title, setTitle] = useState("");
  const [message, setMessage] = useState("");

  const preset =
    presetId === "custom"
      ? null
      : BAND_PRESETS.find((option) => option.id === presetId) ?? null;
  const customValue = parsePositiveInput(customDistance);
  const distanceMeters = preset
    ? preset.meters
    : customValue !== null
      ? customValue * (customUnit === "mi" ? METERS_PER_MILE : 1_000)
      : null;
  const timeSeconds = parseDurationInput(time);
  const splitOption =
    PACE_BAND_SPLIT_OPTIONS.find((option) => option.id === splitId) ??
    PACE_BAND_SPLIT_OPTIONS[0];
  const result =
    distanceMeters !== null && timeSeconds !== null
      ? buildPaceBand({
          distanceMeters,
          timeSeconds,
          splitMeters: splitOption.meters,
          strategy,
          includeHalfway,
        })
      : null;
  const tooManySplits =
    distanceMeters !== null &&
    timeSeconds !== null &&
    Math.ceil(distanceMeters / splitOption.meters) > PACE_BAND_MAX_SPLITS;
  let statusText =
    "Enter a race distance and goal time, like a marathon in 4:00:00.";
  if (distanceMeters !== null && timeSeconds !== null && result === null) {
    if (
      distanceMeters < PACE_BAND_DISTANCE_MIN_METERS ||
      distanceMeters > PACE_BAND_DISTANCE_MAX_METERS
    ) {
      statusText = "Enter a race distance from 1 km to 200 km.";
    } else if (
      timeSeconds < PACE_BAND_TIME_MIN_SECONDS ||
      timeSeconds > PACE_BAND_TIME_MAX_SECONDS
    ) {
      statusText = "Enter a goal time from 1:00 to 7 days.";
    } else if (tooManySplits) {
      statusText = `That distance needs more than ${PACE_BAND_MAX_SPLITS} markers. Choose a longer split or a shorter race.`;
    } else {
      statusText =
        "Check the race distance, goal time, and split. Then try again.";
    }
  }

  const strategyMeta =
    PACE_BAND_STRATEGIES.find((item) => item.id === strategy) ??
    PACE_BAND_STRATEGIES[0];
  const distanceShort = result
    ? formatDistanceShort(result.distanceMeters, unitSystem)
    : "";
  const bandTitle = result
    ? title.trim() ||
      `${preset ? preset.label : distanceShort} pace band`
    : "";

  return (
    <ToolCard
      icon={Milestone}
      headingId="band-heading"
      title="Pace band"
      description="Plan your race splits and make a printable pace band to wear on race day."
    >
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <div>
          <label
            htmlFor="band-distance"
            className="block text-sm font-medium text-on-surface"
          >
            Race distance
          </label>
          <select
            id="band-distance"
            value={presetId}
            onChange={(event) =>
              setPresetId(event.target.value as BandPresetId)
            }
            className={cn(inputClassName(), "mt-1.5")}
          >
            {BAND_PRESETS.map((option) => (
              <option key={option.id} value={option.id}>
                {option.label}
              </option>
            ))}
            <option value="custom">Custom distance</option>
          </select>
          {presetId === "custom" ? (
            <div className="mt-2 flex gap-2">
              <input
                id="band-custom-distance"
                type="number"
                inputMode="decimal"
                min="1"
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
                  setCustomUnit(event.target.value === "mi" ? "mi" : "km")
                }
                className={cn(inputClassName(), "w-20 shrink-0")}
              >
                <option value="km">km</option>
                <option value="mi">mi</option>
              </select>
            </div>
          ) : null}
        </div>

        <div>
          <label
            htmlFor="band-time"
            className="block text-sm font-medium text-on-surface"
          >
            Goal finish time
          </label>
          <input
            id="band-time"
            type="text"
            inputMode="decimal"
            autoComplete="off"
            spellCheck={false}
            placeholder="4:00:00"
            value={time}
            onChange={(event) => setTime(event.target.value)}
            aria-invalid={timeSeconds === null ? true : undefined}
            aria-describedby="band-time-hint"
            className={inputClassName(timeSeconds === null, "mt-1.5 tnum")}
          />
          <p id="band-time-hint" className="mt-1.5 text-xs text-muted">
            h:mm:ss, mm:ss, or minutes.
          </p>
        </div>

        <div>
          <label
            htmlFor="band-split"
            className="block text-sm font-medium text-on-surface"
          >
            Band markers
          </label>
          <select
            id="band-split"
            value={splitId}
            onChange={(event) =>
              setSplitId(event.target.value as PaceBandSplitId)
            }
            className={cn(inputClassName(), "mt-1.5")}
          >
            {PACE_BAND_SPLIT_OPTIONS.map((option) => (
              <option key={option.id} value={option.id}>
                Every {option.label}
              </option>
            ))}
          </select>
          <p className="mt-1.5 text-xs text-muted">
            The finish is always shown, even on a partial last split.
          </p>
        </div>
      </div>

      <div className="mt-4">
        <span
          id="band-strategy-label"
          className="block text-sm font-medium text-on-surface"
        >
          Pacing plan
        </span>
        <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-2">
          <SegmentedControl
            name="band-strategy"
            value={strategy}
            options={PACE_BAND_STRATEGIES.map((item) => ({
              value: item.id,
              label: item.label,
            }))}
            onChange={setStrategy}
            labelledBy="band-strategy-label"
          />
          <label className="flex cursor-pointer items-center gap-2 text-sm text-on-surface">
            <input
              type="checkbox"
              checked={includeHalfway}
              onChange={(event) => setIncludeHalfway(event.target.checked)}
              className="size-4 accent-[var(--primary)]"
            />
            Halfway marker
          </label>
        </div>
        <p className="mt-2 text-xs text-muted">{strategyMeta.description}</p>
      </div>

      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <div>
          <label
            htmlFor="band-title"
            className="block text-sm font-medium text-on-surface"
          >
            Band title (optional)
          </label>
          <input
            id="band-title"
            type="text"
            autoComplete="off"
            maxLength={24}
            placeholder="e.g. Spring Marathon"
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            className={cn(inputClassName(), "mt-1.5")}
          />
        </div>
        <div>
          <label
            htmlFor="band-message"
            className="block text-sm font-medium text-on-surface"
          >
            Message (optional)
          </label>
          <input
            id="band-message"
            type="text"
            autoComplete="off"
            maxLength={60}
            placeholder="e.g. Trust the plan. Finish strong."
            value={message}
            onChange={(event) => setMessage(event.target.value)}
            className={cn(inputClassName(), "mt-1.5")}
          />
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
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="tnum text-sm text-muted">
              <span className="font-semibold text-on-surface">
                {strategyMeta.name}
              </span>{" "}
              · {distanceShort} · goal {formatDuration(result.timeSeconds)} ·{" "}
              {formatPace(result.averagePaceSecondsPerKm, unitSystem)} average
            </p>
            <button
              type="button"
              onClick={() => window.print()}
              className={buttonClassName({ variant: "outline", size: "sm" })}
            >
              <Printer aria-hidden="true" className="size-4" />
              Print pace band
            </button>
          </div>

          <div className="pace-band-print mt-4">
            <div className="pace-band overflow-hidden rounded-2xl border border-outline-strong bg-on-surface text-surface shadow-panel">
              <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-1 px-4 py-3.5 sm:px-5">
                <div className="min-w-0">
                  <p className="text-[0.68rem] font-medium tracking-wide opacity-70">
                    Pace band
                  </p>
                  <p className="display-title truncate text-lg leading-tight">
                    {bandTitle}
                  </p>
                </div>
                <p className="tnum text-xs leading-relaxed opacity-85 sm:text-right">
                  {distanceShort} · Goal {formatDuration(result.timeSeconds)}
                  <br />
                  {formatPace(result.averagePaceSecondsPerKm, unitSystem)}{" "}
                  average
                </p>
              </div>
              <ol className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4">
                {result.markers.map((marker) => {
                  const finish = marker.kind === "finish";
                  return (
                    <li
                      key={marker.key}
                      className={cn(
                        "border-b border-r border-surface/20 px-4 py-3",
                        finish
                          ? "bg-primary text-on-primary"
                          : "bg-on-surface text-surface",
                      )}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <p className="tnum text-xs font-medium opacity-85">
                          {finish
                            ? "Finish"
                            : formatDistanceShort(
                                marker.distanceMeters,
                                unitSystem,
                              )}
                        </p>
                        {marker.kind === "halfway" ? (
                          <span className="rounded-full border border-current px-1.5 py-0.5 text-[0.62rem] font-medium leading-none opacity-80">
                            Halfway
                          </span>
                        ) : null}
                        {finish ? (
                          <span className="tnum text-xs opacity-85">
                            {formatDistanceShort(
                              marker.distanceMeters,
                              unitSystem,
                            )}
                          </span>
                        ) : null}
                      </div>
                      <p className="display-number tnum mt-1.5 text-[1.4rem] leading-none">
                        {formatDuration(marker.elapsedSeconds)}
                      </p>
                    </li>
                  );
                })}
              </ol>
              {message.trim() ? (
                <p className="border-t border-surface/20 px-4 py-2.5 text-center text-xs opacity-85 sm:px-5">
                  {message.trim()}
                </p>
              ) : null}
            </div>
          </div>

          <h3 className="mt-5 text-sm font-semibold text-on-surface">Splits</h3>
          <div className="mt-3 max-h-80 overflow-y-auto rounded-lg border border-outline">
            <table className="w-full border-collapse text-left text-sm">
              <caption className="sr-only">
                Pace band splits for {distanceShort} in{" "}
                {formatDuration(result.timeSeconds)}
              </caption>
              <thead className="sticky top-0 bg-surface-muted text-xs text-muted">
                <tr>
                  <th scope="col" className="px-3 py-2 font-medium">
                    Distance
                  </th>
                  <th
                    scope="col"
                    className="hidden px-3 py-2 text-right font-medium sm:table-cell"
                  >
                    Split
                  </th>
                  <th scope="col" className="px-3 py-2 text-right font-medium">
                    Elapsed
                  </th>
                  <th scope="col" className="px-3 py-2 text-right font-medium">
                    Pace
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline">
                {result.splits.map((split) => (
                  <tr
                    key={split.index}
                    className={cn(
                      split.index % 2 === 1
                        ? "bg-surface"
                        : "bg-surface-muted/35",
                    )}
                  >
                    <th
                      scope="row"
                      className="tnum px-3 py-2 font-medium text-on-surface"
                    >
                      {formatDistanceShort(split.cumulativeMeters, unitSystem)}
                    </th>
                    <td className="tnum hidden px-3 py-2 text-right text-muted sm:table-cell">
                      {formatDuration(split.segmentSeconds)}
                    </td>
                    <td className="tnum px-3 py-2 text-right font-semibold text-on-surface">
                      {formatDuration(split.elapsedSeconds)}
                    </td>
                    <td className="tnum px-3 py-2 text-right text-muted">
                      {formatPace(split.paceSecondsPerKm, unitSystem)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-3 text-xs leading-relaxed text-muted">
            Markers show the time to reach each distance. Print the band, cut it
            out, and wear it on race day. Each pacing plan keeps a steady pace
            within each half.
          </p>
        </div>
      )}
    </ToolCard>
  );
}
