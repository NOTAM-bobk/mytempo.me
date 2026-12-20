"use client";

import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceArea,
  ReferenceLine,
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
import {
  WORKLOAD_RATIO_TARGET,
  type WorkloadRatioPoint,
} from "@/lib/fitness";

const loadFormat = new Intl.NumberFormat("en-US");

function formatLoad(value: number): string {
  return loadFormat.format(Math.round(value));
}

type WorkloadTooltipProps = {
  active?: boolean;
  payload?: ReadonlyArray<{ payload?: WorkloadRatioPoint }>;
};

function WorkloadTooltip({ active, payload }: WorkloadTooltipProps) {
  const point = active ? payload?.[0]?.payload : undefined;
  if (!point) return null;
  return (
    <ChartTooltipCard
      title={formatDayShort(point.date, true)}
      subtitle="7-day load vs 4-week weekly average"
      items={[
        {
          key: "ratio",
          label: "Load ratio",
          value: point.ratio === null ? "—" : `${point.ratio.toFixed(2)}×`,
          color: "var(--chart-ctl)",
        },
        {
          key: "acute",
          label: "7-day load",
          value: formatLoad(point.acuteLoad),
        },
        {
          key: "chronic",
          label: "4-week weekly avg",
          value:
            point.chronicWeeklyLoad === null
              ? "—"
              : formatLoad(point.chronicWeeklyLoad),
        },
      ]}
    />
  );
}

export function WorkloadRatioChart({
  points,
}: {
  points: readonly WorkloadRatioPoint[];
}) {
  const first = points[0];
  const last = points[points.length - 1];
  if (!first || !last) return null;

  const multiYear = last.timeMs - first.timeMs > 366 * 86_400_000;
  const showDots = points.length <= 31;
  const domainStart =
    first.timeMs === last.timeMs ? first.timeMs - 86_400_000 : first.timeMs;
  const tickFormatter = (value: number) => {
    const key = utcMsToDateKey(value);
    return multiYear ? formatMonthShortYear(key) : formatDayMonth(key);
  };
  let maxRatio = 0;
  for (const point of points) {
    if (point.ratio !== null && point.ratio > maxRatio) maxRatio = point.ratio;
  }
  const yMax = Math.max(
    1.6,
    Math.ceil(maxRatio * 1.15 * 2) / 2,
  );

  return (
    <div className="summary-chart h-[260px] w-full sm:h-[280px]">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart
          data={[...points]}
          margin={{ top: 12, right: 10, bottom: 0, left: -8 }}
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
            domain={[domainStart, last.timeMs]}
            tickLine={false}
            axisLine={false}
            tick={{ fill: "var(--chart-axis)", fontSize: 11 }}
            tickFormatter={tickFormatter}
            minTickGap={28}
            tickMargin={8}
          />
          <YAxis
            width={40}
            tickLine={false}
            axisLine={false}
            tick={{ fill: "var(--chart-axis)", fontSize: 11 }}
            tickFormatter={(value: number) =>
              `${value.toFixed(value % 1 === 0 ? 0 : 1)}×`
            }
            domain={[0, yMax]}
            allowDecimals
          />
          <ReferenceArea
            y1={WORKLOAD_RATIO_TARGET.min}
            y2={WORKLOAD_RATIO_TARGET.max}
            fill="var(--chart-form-positive)"
            fillOpacity={0.14}
            stroke="none"
          />
          <ReferenceLine
            y={1}
            stroke="var(--outline-strong)"
            strokeDasharray="3 4"
          />
          <Tooltip
            cursor={{
              stroke: "var(--chart-cursor)",
              strokeDasharray: "3 3",
              strokeWidth: 1,
            }}
            content={<WorkloadTooltip />}
            wrapperStyle={{ outline: "none" }}
            isAnimationActive={false}
          />
          <Line
            type="monotone"
            dataKey="ratio"
            name="Load ratio"
            stroke="var(--chart-ctl)"
            strokeWidth={2.25}
            dot={
              showDots
                ? { r: 2.2, fill: "var(--chart-ctl)", strokeWidth: 0 }
                : false
            }
            activeDot={{ r: 3.5, strokeWidth: 0 }}
            connectNulls
            isAnimationActive={false}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
