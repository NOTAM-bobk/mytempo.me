"use client";

import type { HealthDimension, HealthDimensionId } from "@/lib/health";

const VIEW_WIDTH = 400;
const VIEW_HEIGHT = 332;
const CX = 200;
const CY = 160;
const RADIUS = 102;
const LABEL_RX = 130;
const LABEL_RY = 128;
const GRID_LEVELS = [0.33, 0.66, 1] as const;

type Point = { x: number; y: number };

function axisAngle(index: number): number {
  return ((-90 + index * 60) * Math.PI) / 180;
}

function polar(index: number, radius: number): Point {
  const angle = axisAngle(index);
  return {
    x: CX + Math.cos(angle) * radius,
    y: CY + Math.sin(angle) * radius,
  };
}

function labelLayout(index: number): {
  x: number;
  y: number;
  anchor: "start" | "middle" | "end";
} {
  const angle = axisAngle(index);
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  return {
    x: CX + cos * LABEL_RX,
    y: CY + sin * LABEL_RY + (sin > 0.6 ? 8 : sin < -0.6 ? -4 : 4),
    anchor: Math.abs(cos) < 0.2 ? "middle" : cos > 0 ? "start" : "end",
  };
}

/** Closed Catmull-Rom curve through the points, as a cubic Bezier path. */
function smoothClosedPath(points: readonly Point[]): string {
  const count = points.length;
  const first = points[0];
  if (count < 3 || !first) return "";
  let path = `M ${first.x.toFixed(1)} ${first.y.toFixed(1)}`;
  for (let index = 0; index < count; index += 1) {
    const p0 = points[(index - 1 + count) % count]!;
    const p1 = points[index]!;
    const p2 = points[(index + 1) % count]!;
    const p3 = points[(index + 2) % count]!;
    const c1x = p1.x + (p2.x - p0.x) / 6;
    const c1y = p1.y + (p2.y - p0.y) / 6;
    const c2x = p2.x - (p3.x - p1.x) / 6;
    const c2y = p2.y - (p3.y - p1.y) / 6;
    path += ` C ${c1x.toFixed(1)} ${c1y.toFixed(1)}, ${c2x.toFixed(1)} ${c2y.toFixed(1)}, ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`;
  }
  return `${path} Z`;
}

/**
 * The health shape: six spokes in a fixed order. Each signal with data puts
 * a point on its spoke at its score, and a smooth closed curve joins those
 * points. The fuller the curve, the higher the grade. Missing signals leave
 * their spoke open instead of pulling the shape inward.
 */
export function HealthShape({
  dimensions,
}: {
  dimensions: readonly HealthDimension[];
}) {
  const vertices = dimensions
    .map((item, index) => {
      if (item.score === null) return null;
      const radius = Math.max(8, (item.score / 100) * RADIUS);
      return { id: item.id, point: polar(index, radius) };
    })
    .filter(
      (item): item is { id: HealthDimensionId; point: Point } => item !== null,
    );
  const points = vertices.map((item) => item.point);
  const path = smoothClosedPath(points);
  const description = dimensions
    .map((item) =>
      item.score === null
        ? `${item.label} has no data`
        : `${item.label} ${item.score} out of 100`,
    )
    .join(", ");

  return (
    <svg
      viewBox={`0 0 ${VIEW_WIDTH} ${VIEW_HEIGHT}`}
      role="img"
      aria-label={`Health shape. ${description}.`}
      className="mx-auto block h-auto w-full max-w-[400px] select-none"
    >
      <g aria-hidden="true">
        {GRID_LEVELS.map((level) => (
          <circle
            key={level}
            cx={CX}
            cy={CY}
            r={RADIUS * level}
            fill="none"
            stroke="var(--outline)"
            strokeWidth={1}
          />
        ))}
        {dimensions.map((item, index) => {
          const end = polar(index, RADIUS);
          return (
            <line
              key={item.id}
              x1={CX}
              y1={CY}
              x2={end.x}
              y2={end.y}
              stroke="var(--outline)"
              strokeWidth={1}
            />
          );
        })}

        {path ? (
          <path
            d={path}
            fill="var(--data)"
            fillOpacity={0.16}
            stroke="var(--data)"
            strokeWidth={2.4}
            strokeLinejoin="round"
          />
        ) : points.length === 2 ? (
          <line
            x1={points[0]!.x}
            y1={points[0]!.y}
            x2={points[1]!.x}
            y2={points[1]!.y}
            stroke="var(--data)"
            strokeWidth={2.4}
            strokeLinecap="round"
          />
        ) : null}

        {points.map((point, index) => (
          <circle
            key={vertices[index]?.id ?? index}
            cx={point.x}
            cy={point.y}
            r={4}
            fill="var(--data)"
            stroke="var(--surface)"
            strokeWidth={2}
          />
        ))}

        {dimensions.map((item, index) => {
          const label = labelLayout(index);
          const available = item.score !== null;
          return (
            <g key={item.id}>
              <text
                x={label.x}
                y={label.y}
                textAnchor={label.anchor}
                fill="var(--muted)"
                fontSize={11.5}
                fontWeight={600}
              >
                {item.label}
              </text>
              <text
                x={label.x}
                y={label.y + 14}
                textAnchor={label.anchor}
                fill={available ? "var(--on-surface)" : "var(--faint)"}
                fontSize={available ? 12.5 : 10.5}
                fontWeight={available ? 700 : 500}
                style={{ fontVariantNumeric: "tabular-nums" }}
              >
                {available ? item.score : "No data"}
              </text>
            </g>
          );
        })}
      </g>
    </svg>
  );
}
