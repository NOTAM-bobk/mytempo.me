"use client";

import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { ChartTooltipCard } from "@/components/fitness/chart-tooltip";
import type { CurveKind } from "@/lib/intervals/types";
import {
  formatCurveDistance,
  formatPacePerUnit,
  formatPaceTick,
  formatPowerDuration,
  formatPowerDurationTick,
  type CurveChartPoint,
} from "@/lib/tools";
import {
  formatDuration,
  METERS_PER_KM,
  METERS_PER_MILE,
  type UnitSystem,
} from "@/lib/units";

const POWER_TICKS = [1, 10, 60, 300, 1200, 3600, 7200, 14400] as const;
const PACE_STEPS = [10, 15, 20, 30, 45, 60, 90, 120, 180, 300] as const;

function buildPaceAxis(values: readonly number[]): {
  domain: [number, number];
  ticks: number[];
} {
  if (values.length === 0) {
    return { domain: [0, 600], ticks: [0, 300, 600] };
  }
  const min = Math.min(...values);
  const max = Math.max(...values);
  const pad = Math.max((max - min) * 0.08, 5);
  const rawLow = Math.max(0, min - pad);
  const rawHigh = max + pad;
  let step = PACE_STEPS[PACE_STEPS.length - 1]!;
  for (const candidate of PACE_STEPS) {
    const low = Math.floor(rawLow / candidate) * candidate;
    const high = Math.ceil(rawHigh / candidate) * candidate;
    if ((high - low) / candidate <= 4) {
      step = candidate;
      break;
    }
  }
  const low = Math.floor(rawLow / step) * step;
  const high = Math.ceil(rawHigh / step) * step;
  const ticks: number[] = [];
  for (let value = low; value <= high + 1e-6; value += step) {
    ticks.push(value);
  }
  return { domain: [low, high], ticks };
}

type CurveTooltipProps = {
  active?: boolean;
  payload?: ReadonlyArray<{ payload?: CurveChartPoint }>;
  kind: CurveKind;
  primaryLabel: string;
  comparisonLabel: string;
  unitSystem: UnitSystem;
};

function CurveTooltip({
  active,
  payload,
  kind,
  primaryLabel,
  comparisonLabel,
  unitSystem,
}: CurveTooltipProps) {
  const point = active ? payload?.[0]?.payload : undefined;
  if (!point) return null;

  const primaryColor =
    kind === "power" ? "var(--chart-power)" : "var(--chart-pace)";
  const comparisonColor = "var(--chart-tsb)";
  const unitMeters = unitSystem === "imperial" ? METERS_PER_MILE : METERS_PER_KM;
  const title =
    kind === "power"
      ? formatPowerDuration(point.x)
      : formatCurveDistance(point.x * unitMeters, unitSystem);

  const formatValue = (
    value: number | null,
    seconds: number | null,
  ): string => {
    if (value === null) return "—";
    if (kind === "power") return `${Math.round(value)} W`;
    const time = seconds !== null ? ` · ${formatDuration(Math.round(seconds))}` : "";
    return `${formatPacePerUnit(value, unitSystem)}${time}`;
  };

  const items = [
    {
      key: "primary",
      label: primaryLabel,
      value: formatValue(point.primary, point.primarySeconds),
      color: primaryColor,
    },
    ...(point.comparison !== null
      ? [
          {
            key: "comparison",
            label: comparisonLabel,
            value: formatValue(point.comparison, point.comparisonSeconds),
            color: comparisonColor,
          },
        ]
      : []),
  ];

  return (
    <ChartTooltipCard
      title={title}
      subtitle={
        kind === "power" ? "Best average power" : "Best effort pace and time"
      }
      items={items}
    />
  );
}

export function CurveChart({
  kind,
  data,
  primaryLabel,
  comparisonLabel,
  unitSystem,
  showPrimary,
  showComparison,
  ariaLabel,
}: {
  kind: CurveKind;
  data: readonly CurveChartPoint[];
  primaryLabel: string;
  comparisonLabel: string;
  unitSystem: UnitSystem;
  showPrimary: boolean;
  showComparison: boolean;
  ariaLabel: string;
}) {
  const primaryColor =
    kind === "power" ? "var(--chart-power)" : "var(--chart-pace)";
  const comparisonColor = "var(--chart-tsb)";
  const unitMeters = unitSystem === "imperial" ? METERS_PER_MILE : METERS_PER_KM;
  const showDots = data.length < 3;

  const xs = data.map((point) => point.x);
  const minX = xs.length > 0 ? Math.min(...xs) : 0;
  const maxX = xs.length > 0 ? Math.max(...xs) : 1;
  const powerTicks = POWER_TICKS.filter(
    (tick) => tick >= minX && tick <= maxX,
  );
  const ticks =
    powerTicks.length >= 2
      ? [...powerTicks]
      : [Math.max(1, minX), Math.max(2, maxX)];
  const powerValues = data
    .flatMap((point) => [point.primary, point.comparison])
    .filter((value): value is number => value !== null && value > 0);
  const maxPower = powerValues.length > 0 ? Math.max(...powerValues) : 100;
  const powerMax = Math.max(100, Math.ceil((maxPower * 1.1) / 100) * 100);
  const powerAxisTicks = [0, 0.25, 0.5, 0.75, 1].map((fraction) =>
    Math.round(powerMax * fraction),
  );
  const paceAxis = buildPaceAxis(
    data
      .flatMap((point) => [point.primary, point.comparison])
      .filter((value): value is number => value !== null && value > 0),
  );

  return (
    <div className="summary-chart h-[300px] w-full sm:h-[340px]">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart
          data={[...data]}
          margin={{ top: 12, right: 8, bottom: 0, left: -8 }}
          accessibilityLayer
          aria-label={ariaLabel}
        >
          <CartesianGrid
            vertical={false}
            stroke="var(--chart-grid)"
            strokeDasharray="3 6"
          />
          {kind === "power" ? (
            <XAxis
              dataKey="x"
              type="number"
              scale="log"
              domain={["dataMin", "dataMax"]}
              ticks={ticks}
              tickLine={false}
              axisLine={false}
              tick={{ fill: "var(--chart-axis)", fontSize: 10 }}
              tickFormatter={(value: number) => formatPowerDurationTick(value)}
              tickMargin={8}
              minTickGap={12}
            />
          ) : (
            <XAxis
              dataKey="x"
              type="number"
              scale="linear"
              domain={[0, "dataMax"]}
              tickLine={false}
              axisLine={false}
              tick={{ fill: "var(--chart-axis)", fontSize: 10 }}
              tickFormatter={(value: number) =>
                formatCurveDistance(value * unitMeters, unitSystem)
              }
              tickMargin={8}
              minTickGap={28}
            />
          )}
          {kind === "power" ? (
            <YAxis
              width={40}
              tickLine={false}
              axisLine={false}
              tick={{ fill: "var(--chart-axis)", fontSize: 10 }}
              tickFormatter={(value: number) => String(Math.round(value))}
              domain={[0, powerMax]}
              ticks={powerAxisTicks}
              allowDecimals={false}
            />
          ) : (
            <YAxis
              width={40}
              reversed
              tickLine={false}
              axisLine={false}
              tick={{ fill: "var(--chart-axis)", fontSize: 10 }}
              tickFormatter={(value: number) => formatPaceTick(value)}
              domain={paceAxis.domain}
              ticks={paceAxis.ticks}
            />
          )}
          <Tooltip
            cursor={{
              stroke: "var(--chart-cursor)",
              strokeDasharray: "3 3",
              strokeWidth: 1,
            }}
            content={
              <CurveTooltip
                kind={kind}
                primaryLabel={primaryLabel}
                comparisonLabel={comparisonLabel}
                unitSystem={unitSystem}
              />
            }
            wrapperStyle={{ outline: "none" }}
            isAnimationActive={false}
          />
          {showPrimary ? (
            <Line
              type="monotone"
              dataKey="primary"
              name={primaryLabel}
              stroke={primaryColor}
              strokeWidth={2.25}
              dot={
                showDots
                  ? { r: 2.5, strokeWidth: 0, fill: primaryColor }
                  : false
              }
              activeDot={{ r: 3.5, strokeWidth: 0 }}
              connectNulls
              isAnimationActive={false}
            />
          ) : null}
          {showComparison ? (
            <Line
              type="monotone"
              dataKey="comparison"
              name={comparisonLabel}
              stroke={comparisonColor}
              strokeWidth={2}
              strokeDasharray="5 4"
              dot={
                showDots
                  ? { r: 2.5, strokeWidth: 0, fill: comparisonColor }
                  : false
              }
              activeDot={{ r: 3.5, strokeWidth: 0 }}
              connectNulls
              isAnimationActive={false}
            />
          ) : null}
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
