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
import {
  formatDayMonth,
  formatDayShort,
  formatMonthShortYear,
} from "@/lib/calendar-format";
import { utcMsToDateKey } from "@/lib/date-keys";
import type { UnitSystem } from "@/lib/units";
import {
  formatWellnessAxisTick,
  formatWellnessValue,
  getWellnessMetric,
  type WellnessMetricId,
  type WellnessMetricSeries,
  type WellnessTrendPoint,
} from "@/lib/wellness";

type WellnessTooltipProps = {
  active?: boolean;
  payload?: ReadonlyArray<{ payload?: WellnessTrendPoint }>;
  metricId: WellnessMetricId;
  unitSystem: UnitSystem;
};

function WellnessTooltip({
  active,
  payload,
  metricId,
  unitSystem,
}: WellnessTooltipProps) {
  const point = active ? payload?.[0]?.payload : undefined;
  if (!point) return null;
  const definition = getWellnessMetric(metricId);
  return (
    <ChartTooltipCard
      title={formatDayShort(point.date, true)}
      items={[
        {
          key: "daily",
          label: "Daily",
          value:
            point.value === null
              ? "No reading"
              : formatWellnessValue(metricId, point.value, unitSystem),
          color: "var(--chart-daily)",
        },
        {
          key: "rolling",
          label: "7-day average",
          value:
            point.rolling === null
              ? "—"
              : formatWellnessValue(metricId, point.rolling, unitSystem),
          color: definition.color,
        },
      ]}
    />
  );
}

export function WellnessTrendChart({
  series,
  rangeStartMs,
  rangeEndMs,
  unitSystem,
}: {
  series: WellnessMetricSeries;
  rangeStartMs: number;
  rangeEndMs: number;
  unitSystem: UnitSystem;
}) {
  const definition = getWellnessMetric(series.id);
  const multiYear = rangeEndMs - rangeStartMs > 366 * 86_400_000;
  const valueCount = series.points.reduce(
    (count, point) => count + (point.value !== null ? 1 : 0),
    0,
  );
  const showDots = series.points.length <= 200 || valueCount <= 60;
  const tickFormatter = (value: number) => {
    const key = utcMsToDateKey(value);
    return multiYear ? formatMonthShortYear(key) : formatDayMonth(key);
  };
  const domainStart =
    rangeStartMs === rangeEndMs ? rangeStartMs - 86_400_000 : rangeStartMs;

  return (
    <div className="summary-chart h-[190px] w-full">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart
          data={series.points}
          margin={{ top: 10, right: 6, bottom: 0, left: -14 }}
          accessibilityLayer
        >
          <CartesianGrid
            vertical={false}
            stroke="var(--chart-grid)"
            strokeDasharray="3 6"
          />
          <XAxis
            dataKey="timeMs"
            type="number"
            scale="time"
            domain={[domainStart, rangeEndMs]}
            tickLine={false}
            axisLine={false}
            tick={{ fill: "var(--chart-axis)", fontSize: 10 }}
            tickFormatter={tickFormatter}
            minTickGap={26}
            tickMargin={6}
          />
          <YAxis
            width={34}
            tickLine={false}
            axisLine={false}
            tick={{ fill: "var(--chart-axis)", fontSize: 10 }}
            tickFormatter={(value: number) =>
              formatWellnessAxisTick(series.id, value, unitSystem)
            }
            domain={[
              (dataMin: number) => Math.floor(dataMin * 0.98),
              (dataMax: number) => Math.ceil(dataMax * 1.02),
            ]}
          />
          <Tooltip
            cursor={{
              stroke: "var(--chart-cursor)",
              strokeDasharray: "3 3",
              strokeWidth: 1,
            }}
            content={
              <WellnessTooltip metricId={series.id} unitSystem={unitSystem} />
            }
            wrapperStyle={{ outline: "none" }}
            isAnimationActive={false}
          />
          <Line
            type="monotone"
            dataKey="value"
            name="Daily"
            stroke="var(--chart-daily)"
            strokeWidth={1.5}
            dot={
              showDots
                ? { r: 1.8, fill: "var(--chart-daily)", strokeWidth: 0 }
                : false
            }
            activeDot={{ r: 3, strokeWidth: 0 }}
            connectNulls={false}
            isAnimationActive={false}
          />
          <Line
            type="monotone"
            dataKey="rolling"
            name="7-day average"
            stroke={definition.color}
            strokeWidth={2.25}
            dot={false}
            activeDot={{ r: 3.5, strokeWidth: 0 }}
            connectNulls
            isAnimationActive={false}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
