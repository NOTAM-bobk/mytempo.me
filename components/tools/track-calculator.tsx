"use client";

import { useState } from "react";
import { Flag } from "lucide-react";
import { ToolCard } from "@/components/tools/tool-card";
import { inputClassName } from "@/components/ui/secret-input";
import { useUnitSystem } from "@/hooks/use-unit-system";
import {
  buildTrackSplits,
  TRACK_DISTANCE_MAX_METERS,
  TRACK_DISTANCE_MIN_METERS,
  TRACK_LANES,
  TRACK_TIME_MAX_SECONDS,
  type TrackLane,
} from "@/lib/running-tools";
import { parseDurationInput, parsePositiveInput } from "@/lib/tools";
import {
  formatDistanceShort,
  formatDuration,
  formatPace,
  METERS_PER_MILE,
} from "@/lib/units";
import { cn } from "@/lib/utils";

const DISTANCE_UNITS = [
  { value: "km", label: "km", meters: 1_000 },
  { value: "mi", label: "mi", meters: METERS_PER_MILE },
  { value: "m", label: "m", meters: 1 },
] as const;

type TrackDistanceUnit = (typeof DISTANCE_UNITS)[number]["value"];

const lapCountFormat = new Intl.NumberFormat("en-US", {
  maximumFractionDigits: 2,
});

/* Stadium geometry: straight sides plus two semicircular ends. */
const TRACK_VIEW_WIDTH = 320;
const TRACK_VIEW_HEIGHT = 228;
const TRACK_OUTER = { x: 18, y: 20, width: 284, height: 188 };
const LANE_GAP = 8.8;
const EDGE_INSET = 7;
const LANE_STROKE = 5.6;
const SELECTED_STROKE = 7;

function laneRect(lane: number) {
  const inset = EDGE_INSET + (8 - lane) * LANE_GAP;
  const height = TRACK_OUTER.height - inset * 2;
  return {
    x: TRACK_OUTER.x + inset,
    y: TRACK_OUTER.y + inset,
    width: TRACK_OUTER.width - inset * 2,
    height,
    rx: height / 2,
  };
}

function TrackGraphic({
  lane,
  lapMeters,
  lapFraction,
  lapNumber,
  truncated,
  shownLaps,
}: {
  lane: number;
  lapMeters: number;
  lapFraction: number;
  lapNumber: number;
  truncated: boolean;
  shownLaps: number;
}) {
  const selected = laneRect(lane);
  const infieldInset = EDGE_INSET + 7 * LANE_GAP + LANE_STROKE / 2 + 1.5;
  const infield = {
    x: TRACK_OUTER.x + infieldInset,
    y: TRACK_OUTER.y + infieldInset,
    width: TRACK_OUTER.width - infieldInset * 2,
    height: TRACK_OUTER.height - infieldInset * 2,
  };
  // Two straights (width - height each) plus a full circle of radius height / 2.
  const perimeter =
    2 * (selected.width - selected.height) + Math.PI * selected.height;
  const progress = truncated ? 0 : Math.max(0, Math.min(1, lapFraction));
  const dash = perimeter * progress;
  const startX = selected.x + selected.rx;
  const centerX = TRACK_VIEW_WIDTH / 2;
  const centerY = TRACK_OUTER.y + TRACK_OUTER.height / 2;

  return (
    <div className="rounded-xl border border-outline bg-surface-muted/35 p-3">
      <div
        role="img"
        aria-label={
          truncated
            ? `Track diagram for lane ${lane}: the full run ends on lap ${lapNumber}.`
            : `Track diagram for lane ${lane}: the finish is ${Math.round(progress * 100)} percent of the way around lap ${lapNumber}.`
        }
      >
        <svg
          viewBox={`0 0 ${TRACK_VIEW_WIDTH} ${TRACK_VIEW_HEIGHT}`}
          aria-hidden="true"
          className="mx-auto block h-auto w-full max-w-[21rem]"
        >
          {TRACK_LANES.map((entry) => {
            const rect = laneRect(entry.lane);
            const isSelected = entry.lane === lane;
            return (
              <rect
                key={entry.lane}
                x={rect.x}
                y={rect.y}
                width={rect.width}
                height={rect.height}
                rx={rect.rx}
                fill="none"
                stroke={isSelected ? "var(--surface-strong)" : "var(--outline)"}
                strokeWidth={isSelected ? SELECTED_STROKE : LANE_STROKE}
              />
            );
          })}
          <rect
            x={infield.x}
            y={infield.y}
            width={infield.width}
            height={infield.height}
            rx={infield.height / 2}
            fill="var(--surface)"
            stroke="var(--outline)"
            strokeWidth={1}
          />
          <rect
            x={selected.x}
            y={selected.y}
            width={selected.width}
            height={selected.height}
            rx={selected.rx}
            fill="none"
            stroke="var(--primary)"
            strokeWidth={4.4}
            strokeLinecap="round"
            strokeDasharray={`${dash} ${perimeter + 1}`}
          />
          <line
            x1={startX}
            y1={selected.y - 5}
            x2={startX}
            y2={selected.y + 5}
            stroke="var(--on-surface)"
            strokeWidth={2}
            strokeLinecap="round"
          />
          <text
            x={centerX}
            y={centerY - 1}
            textAnchor="middle"
            fill="var(--on-surface)"
            fontSize="13"
            fontWeight="600"
          >
            Lane {lane}
          </text>
          <text
            x={centerX}
            y={centerY + 13}
            textAnchor="middle"
            fill="var(--muted)"
            fontSize="10"
          >
            {lapMeters.toFixed(lapMeters % 1 === 0 ? 0 : 2)} m lap
          </text>
        </svg>
      </div>
      <p className="mt-1 text-center text-xs text-muted">
        {truncated
          ? `The full run ends on lap ${lapNumber}. The table shows the first ${shownLaps} laps.`
          : lapFraction >= 1
            ? "The finish is back at the start line."
            : `The highlight shows where lap ${lapNumber} ends.`}
      </p>
    </div>
  );
}

export function TrackCalculator() {
  const unitSystem = useUnitSystem();
  const [distance, setDistance] = useState(
    unitSystem === "imperial" ? "3.1" : "5",
  );
  const [distanceUnit, setDistanceUnit] = useState<TrackDistanceUnit>(
    unitSystem === "imperial" ? "mi" : "km",
  );
  const [lane, setLane] = useState<TrackLane>(1);
  const [mode, setMode] = useState<"time" | "pace">("time");
  const [time, setTime] = useState("20:00");
  const [pace, setPace] = useState(unitSystem === "imperial" ? "8:00" : "5:00");
  const [paceUnit, setPaceUnit] = useState<"km" | "mi">(
    unitSystem === "imperial" ? "mi" : "km",
  );

  const distanceValue = parsePositiveInput(distance);
  const distanceUnitMeters =
    DISTANCE_UNITS.find((unit) => unit.value === distanceUnit)?.meters ??
    1_000;
  const distanceMeters =
    distanceValue !== null ? distanceValue * distanceUnitMeters : null;

  const paceSeconds = parseDurationInput(pace);
  let timeSeconds: number | null = null;
  if (mode === "time") {
    timeSeconds = parseDurationInput(time);
  } else if (paceSeconds !== null && distanceMeters !== null) {
    const paceMeters = paceUnit === "mi" ? METERS_PER_MILE : 1_000;
    timeSeconds = paceSeconds * (distanceMeters / paceMeters);
  }

  const result =
    distanceMeters !== null && timeSeconds !== null
      ? buildTrackSplits(distanceMeters, timeSeconds, lane)
      : null;

  const lapsFraction = result ? result.laps % 1 : 0;
  const wholeLaps = result
    ? lapsFraction < 1e-6
      ? 1
      : lapsFraction
    : 1;
  const finishLap = result
    ? lapsFraction < 1e-6
      ? Math.max(1, Math.round(result.laps))
      : Math.floor(result.laps) + 1
    : 1;
  const isOneLap = result ? Math.abs(result.laps - 1) < 0.005 : false;
  const paceDisplay = result
    ? formatPace(
        result.timeSeconds / (result.distanceMeters / 1_000),
        unitSystem,
      )
    : "—";

  let statusText =
    "Enter a distance, a lane, and a time like 20:00 or a pace like 5:00 per km.";
  if (distanceMeters !== null && timeSeconds !== null && result === null) {
    if (
      distanceMeters < TRACK_DISTANCE_MIN_METERS ||
      distanceMeters > TRACK_DISTANCE_MAX_METERS
    ) {
      statusText = "Enter a distance from 10 m to 100 km.";
    } else if (timeSeconds > TRACK_TIME_MAX_SECONDS) {
      statusText = "Total time must be 48:00:00 or less. Use a faster pace.";
    } else {
      statusText = "Check the distance, time, and lane. Then try again.";
    }
  }

  return (
    <ToolCard
      icon={Flag}
      headingId="track-heading"
      title="Track splits"
      description="Turn any distance and time into laps of the track, 400 m splits, and cumulative lap times for your lane."
    >
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <label
            htmlFor="track-distance"
            className="block text-sm font-medium text-on-surface"
          >
            Distance
          </label>
          <div className="mt-1.5 flex gap-2">
            <input
              id="track-distance"
              type="number"
              inputMode="decimal"
              min="0.01"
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
                setDistanceUnit(event.target.value as TrackDistanceUnit)
              }
              className={cn(inputClassName(), "w-20 shrink-0")}
            >
              {DISTANCE_UNITS.map((unit) => (
                <option key={unit.value} value={unit.value}>
                  {unit.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <label
            htmlFor="track-lane"
            className="block text-sm font-medium text-on-surface"
          >
            Lane
          </label>
          <select
            id="track-lane"
            value={lane}
            onChange={(event) =>
              setLane(Number(event.target.value) as TrackLane)
            }
            className={cn(inputClassName(), "mt-1.5")}
          >
            {TRACK_LANES.map((entry) => (
              <option key={entry.lane} value={entry.lane}>
                Lane {entry.lane} · {entry.lapMeters.toFixed(2)} m
              </option>
            ))}
          </select>
        </div>

        <div>
          <label
            htmlFor="track-mode"
            className="block text-sm font-medium text-on-surface"
          >
            Work out time from
          </label>
          <select
            id="track-mode"
            value={mode}
            onChange={(event) =>
              setMode(event.target.value === "pace" ? "pace" : "time")
            }
            className={cn(inputClassName(), "mt-1.5")}
          >
            <option value="time">Total time</option>
            <option value="pace">Pace</option>
          </select>
        </div>

        <div>
          <label
            htmlFor={mode === "time" ? "track-time" : "track-pace"}
            className="block text-sm font-medium text-on-surface"
          >
            {mode === "time" ? "Total time" : "Pace"}
          </label>
          {mode === "time" ? (
            <>
              <input
                id="track-time"
                type="text"
                inputMode="decimal"
                autoComplete="off"
                spellCheck={false}
                placeholder="20:00"
                value={time}
                onChange={(event) => setTime(event.target.value)}
                aria-invalid={timeSeconds === null ? true : undefined}
                aria-describedby="track-time-hint"
                className={inputClassName(timeSeconds === null, "mt-1.5 tnum")}
              />
              <p id="track-time-hint" className="mt-1.5 text-xs text-muted">
                h:mm:ss, mm:ss, or minutes.
              </p>
            </>
          ) : (
            <div className="mt-1.5 flex gap-2">
              <input
                id="track-pace"
                type="text"
                inputMode="decimal"
                autoComplete="off"
                spellCheck={false}
                placeholder="5:00"
                value={pace}
                onChange={(event) => setPace(event.target.value)}
                aria-invalid={paceSeconds === null ? true : undefined}
                className={inputClassName(paceSeconds === null, "tnum")}
              />
              <select
                aria-label="Pace unit"
                value={paceUnit}
                onChange={(event) =>
                  setPaceUnit(event.target.value === "mi" ? "mi" : "km")
                }
                className={cn(inputClassName(), "w-28 shrink-0")}
              >
                <option value="km">per km</option>
                <option value="mi">per mi</option>
              </select>
            </div>
          )}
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
          <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-center">
            <div className="min-w-0">
              <p className="text-xs font-medium text-muted">Laps to run</p>
              <p className="display-number tnum mt-1 text-[clamp(2.4rem,8vw,3.25rem)] leading-none text-on-surface">
                {lapCountFormat.format(result.laps)}{" "}
                <span className="text-base font-medium text-muted">
                  {isOneLap ? "lap" : "laps"}
                </span>
              </p>
              <p className="tnum mt-2 text-sm text-muted">
                Lane {result.lane} · {result.lapMeters.toFixed(2)} m per lap ·{" "}
                {paceDisplay} average pace
              </p>

              <dl className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
                <div className="min-w-0 rounded-xl border border-outline bg-surface-muted/45 px-3.5 py-3">
                  <dt className="text-xs font-medium text-muted">
                    400 m split
                  </dt>
                  <dd className="tnum mt-1 text-base font-semibold text-on-surface">
                    {formatDuration(result.split400Seconds)}
                  </dd>
                </div>
                <div className="min-w-0 rounded-xl border border-outline bg-surface-muted/45 px-3.5 py-3">
                  <dt className="text-xs font-medium text-muted">Lap time</dt>
                  <dd className="tnum mt-1 text-base font-semibold text-on-surface">
                    {formatDuration(result.lapSeconds)}
                  </dd>
                </div>
                <div className="min-w-0 rounded-xl border border-outline bg-surface-muted/45 px-3.5 py-3">
                  <dt className="text-xs font-medium text-muted">Total time</dt>
                  <dd className="tnum mt-1 text-base font-semibold text-on-surface">
                    {formatDuration(result.timeSeconds)}
                  </dd>
                </div>
              </dl>
            </div>

            <TrackGraphic
              lane={result.lane}
              lapMeters={result.lapMeters}
              lapFraction={wholeLaps}
              lapNumber={finishLap}
              truncated={result.truncated}
              shownLaps={result.rows.length}
            />
          </div>

          <div className="mt-5 border-t border-outline pt-4">
            <h3 className="text-sm font-semibold text-on-surface">
              Cumulative splits
            </h3>
            <div className="mt-3 max-h-96 overflow-y-auto rounded-lg border border-outline">
              <table className="w-full border-collapse text-left text-sm">
                <caption className="sr-only">
                  Lap splits for {formatDistanceShort(result.distanceMeters, unitSystem)}{" "}
                  in lane {result.lane}
                </caption>
                <thead className="sticky top-0 bg-surface-muted text-xs text-muted">
                  <tr>
                    <th scope="col" className="px-3 py-2 font-medium">
                      Lap
                    </th>
                    <th scope="col" className="px-3 py-2 font-medium">
                      Lap distance
                    </th>
                    <th
                      scope="col"
                      className="hidden px-3 py-2 font-medium sm:table-cell"
                    >
                      Cumulative
                    </th>
                    <th scope="col" className="px-3 py-2 text-right font-medium">
                      Elapsed
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-outline">
                  {result.rows.map((row) => (
                    <tr
                      key={row.lap}
                      className={cn(
                        row.lap % 2 === 1 ? "bg-surface" : "bg-surface-muted/35",
                        row.isPartial && "text-muted",
                      )}
                    >
                      <th
                        scope="row"
                        className="tnum px-3 py-2 font-medium text-on-surface"
                      >
                        {row.lap}
                      </th>
                      <td className="tnum px-3 py-2 text-muted">
                        {formatDistanceShort(row.distanceMeters, unitSystem)}
                        {row.isPartial ? (
                          <span className="ml-1.5 text-[0.65rem]">partial</span>
                        ) : null}
                      </td>
                      <td className="tnum hidden px-3 py-2 text-muted sm:table-cell">
                        {formatDistanceShort(row.cumulativeMeters, unitSystem)}
                      </td>
                      <td className="tnum px-3 py-2 text-right font-semibold text-on-surface">
                        {formatDuration(row.elapsedSeconds)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="mt-3 text-xs leading-relaxed text-muted">
              Splits assume an even pace. Lane 1 is 400 m; each outer lane adds
              about 7.67 m per lap, so the same distance takes slightly fewer
              laps.
              {result.truncated
                ? ` Showing the first ${result.rows.length} laps. Use a shorter distance to see the finish.`
                : ""}
            </p>
          </div>
        </div>
      )}
    </ToolCard>
  );
}
