"use client";

import { useId, useState } from "react";
import type { RadarAxis, RadarAxisKey } from "@/lib/progress/types";
import { cn } from "@/lib/utils";

const CX = 180;
const CY = 160;
const RADIUS = 104;
const LABEL_RX = 124;
const LABEL_RY = 126;
const VIEW_WIDTH = 360;
const VIEW_HEIGHT = 320;
const GRID_LEVELS = [0.25, 0.5, 0.75, 1] as const;

function axisAngle(index: number): number {
  return ((-90 + index * 72) * Math.PI) / 180;
}

function axisPoint(
  index: number,
  ratio: number,
): { x: number; y: number } {
  const angle = axisAngle(index);
  return {
    x: CX + Math.cos(angle) * RADIUS * ratio,
    y: CY + Math.sin(angle) * RADIUS * ratio,
  };
}

function labelPosition(index: number): {
  x: number;
  y: number;
  anchor: "start" | "middle" | "end";
} {
  const angle = axisAngle(index);
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const x = CX + cos * LABEL_RX;
  const y = CY + sin * LABEL_RY + (sin > 0.4 ? 10 : sin < -0.4 ? -2 : 4);
  const anchor = Math.abs(cos) < 0.2 ? "middle" : cos > 0 ? "start" : "end";
  return { x, y, anchor };
}

export function formatAxisDelta(delta: number | null): string {
  if (delta === null) return "—";
  if (delta > 0) return `+${delta}`;
  if (delta < 0) return `−${Math.abs(delta)}`;
  return "0";
}

function deltaDescription(axis: RadarAxis): string {
  if (!axis.available) return axis.note ?? "Not enough data yet.";
  if (axis.delta30d === null) {
    return "No 30-day comparison yet.";
  }
  if (axis.delta30d > 0) {
    return `Up ${axis.delta30d} point${axis.delta30d === 1 ? "" : "s"} vs 30 days ago.`;
  }
  if (axis.delta30d < 0) {
    return `Down ${Math.abs(axis.delta30d)} point${
      Math.abs(axis.delta30d) === 1 ? "" : "s"
    } vs 30 days ago.`;
  }
  return "Unchanged vs 30 days ago.";
}

export function RadarChart({ axes }: { axes: readonly RadarAxis[] }) {
  const [activeKey, setActiveKey] = useState<RadarAxisKey | null>(null);
  const descriptionId = useId();

  if (axes.length === 0) {
    return (
      <p className="text-sm text-muted">Not enough data yet to build a profile.</p>
    );
  }

  const activeAxis = axes.find((axis) => axis.key === activeKey) ?? null;
  const dataPoints = axes.map((axis, index) =>
    axisPoint(index, axis.available ? axis.score / 100 : 0),
  );
  const polygonPoints = dataPoints
    .map((point) => `${point.x.toFixed(1)},${point.y.toFixed(1)}`)
    .join(" ");

  return (
    <figure className="m-0">
      <div className="relative mx-auto w-full max-w-[360px]">
        <svg
          viewBox={`0 0 ${VIEW_WIDTH} ${VIEW_HEIGHT}`}
          role="img"
          aria-label="Five-axis athlete profile radar chart"
          aria-describedby={descriptionId}
          className="block h-auto w-full select-none"
        >
          <g aria-hidden="true">
            {GRID_LEVELS.map((level) => {
              const points = axes
                .map((_, index) => {
                  const point = axisPoint(index, level);
                  return `${point.x.toFixed(1)},${point.y.toFixed(1)}`;
                })
                .join(" ");
              return (
                <polygon
                  key={level}
                  points={points}
                  fill="none"
                  stroke="var(--outline)"
                  strokeWidth={1}
                />
              );
            })}
            {axes.map((axis, index) => {
              const end = axisPoint(index, 1);
              return (
                <line
                  key={axis.key}
                  x1={CX}
                  y1={CY}
                  x2={end.x}
                  y2={end.y}
                  stroke="var(--outline)"
                  strokeWidth={1}
                />
              );
            })}
            <polygon
              points={polygonPoints}
              fill="var(--primary)"
              fillOpacity={0.16}
              stroke="var(--primary)"
              strokeWidth={2.2}
              strokeLinejoin="round"
            />
            {axes.map((axis, index) => {
              const point = dataPoints[index]!;
              return (
                <circle
                  key={axis.key}
                  cx={point.x}
                  cy={point.y}
                  r={activeKey === axis.key ? 5.5 : 4}
                  fill={axis.available ? "var(--primary)" : "var(--outline-strong)"}
                  stroke="var(--surface)"
                  strokeWidth={2}
                />
              );
            })}
            {axes.map((axis, index) => {
              const label = labelPosition(index);
              return (
                <text
                  key={axis.key}
                  x={label.x}
                  y={label.y}
                  textAnchor={label.anchor}
                  fill={activeKey === axis.key ? "var(--on-surface)" : "var(--muted)"}
                  fontSize={11.5}
                  fontWeight={600}
                >
                  {axis.label}
                </text>
              );
            })}
            {axes.map((axis, index) => {
              const point = dataPoints[index]!;
              return (
                <circle
                  key={axis.key}
                  cx={point.x}
                  cy={point.y}
                  r={16}
                  fill="transparent"
                  className="cursor-pointer"
                  onMouseEnter={() => setActiveKey(axis.key)}
                  onClick={() => setActiveKey(axis.key)}
                />
              );
            })}
          </g>
        </svg>
      </div>

      <figcaption id={descriptionId} className="sr-only">
        Scores:{" "}
        {axes
          .map(
            (axis) =>
              `${axis.label} ${axis.available ? `${axis.score} out of 100` : "no data"}`,
          )
          .join(", ")}
        .
      </figcaption>

      {activeAxis ? (
        <div
          role="status"
          className="mt-2 rounded-lg border border-outline bg-surface-muted/60 px-3 py-2.5 text-xs"
        >
          <div className="flex items-center justify-between gap-3">
            <span className="font-semibold text-on-surface">
              {activeAxis.label}
            </span>
            <span className="tnum font-semibold text-on-surface">
              {activeAxis.available ? `${activeAxis.score} / 100` : "No data"}
            </span>
          </div>
          <p className="mt-1 leading-relaxed text-muted">
            {deltaDescription(activeAxis)}
          </p>
          <p className="mt-1 leading-relaxed text-muted">
            {activeAxis.explanation}
          </p>
        </div>
      ) : (
        <p className="mt-2 text-center text-xs text-muted">
          Hover, tap, or focus an axis to see how it is scored.
        </p>
      )}

      <ul
        aria-label="Profile axes"
        className="mt-3 grid grid-cols-1 gap-1 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2"
      >
        {axes.map((axis) => {
          const selected = activeKey === axis.key;
          return (
            <li key={axis.key}>
              <button
                type="button"
                onClick={() => setActiveKey(axis.key)}
                onFocus={() => setActiveKey(axis.key)}
                aria-pressed={selected}
                className={cn(
                  "flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs transition-colors duration-150 hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary",
                  selected && "bg-surface-muted",
                )}
              >
                <span className="min-w-0 truncate font-medium text-on-surface">
                  {axis.label}
                </span>
                <span className="tnum flex shrink-0 items-center gap-1.5">
                  <span className="font-semibold text-on-surface">
                    {axis.available ? axis.score : "—"}
                  </span>
                  <span
                    className={cn(
                      "rounded px-1 py-0.5 text-[0.68rem] font-semibold",
                      axis.delta30d === null || axis.delta30d === 0
                        ? "text-muted"
                        : axis.delta30d > 0
                          ? "bg-secondary-container/70 text-on-secondary-container"
                          : "bg-primary-container text-on-primary-container",
                    )}
                  >
                    {formatAxisDelta(axis.delta30d)}
                  </span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </figure>
  );
}
