"use client";

import {
  Bar,
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { ChartTooltipCard } from "@/components/fitness/chart-tooltip";
import { formatDayMonth, formatMonthShortYear } from "@/lib/calendar-format";
import type {
  FitnessProgression,
  FitnessProgressionPoint,
} from "@/lib/progression";

type ProgressionTooltipProps = {
  active?: boolean;
  payload?: ReadonlyArray<{ payload?: FitnessProgressionPoint }>;
  trendLabel: string;
};

function ProgressionTooltip({
  active,
  payload,
  trendLabel,
}: ProgressionTooltipProps) {
  const point = active ? payload?.[0]?.payload : undefined;
  if (!point) return null;
  return (
    <ChartTooltipCard
      title={point.fullLabel}
      items={[
        {
          key: "load",
          label: "Training load",
          value: point.load > 0 ? String(Math.round(point.load)) : "—",
          color: "var(--chart-atl)",
        },
        {
          key: "ctl",
          label: "Fitness (CTL)",
          value: point.ctl === null ? "—" : point.ctl.toFixed(1),
          color: "var(--chart-ctl)",
        },
        {
          key: "trend",
          label: trendLabel,
          value: point.ctlTrend === null ? "—" : point.ctlTrend.toFixed(1),
          color: "var(--chart-tsb)",
        },
      ]}
      footer={`${point.sessions} ${point.sessions === 1 ? "session" : "sessions"}`}
    />
  );
}

export function FitnessProgressionChart({
  progression,
}: {
  progression: FitnessProgression;
}) {
  const trendLabel = `${progression.trendWindow}-${
    progression.granularity === "week" ? "week" : "month"
  } average`;
  const tickFormatter = (value: string) =>
    progression.granularity === "week"
      ? formatDayMonth(value)
      : formatMonthShortYear(value);
  const showDots = progression.points.length <= 24;

  return (
    <div className="summary-chart h-[300px] w-full sm:h-[320px]">
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart
          data={progression.points}
          margin={{ top: 8, right: 0, bottom: 0, left: -10 }}
          accessibilityLayer
        >
          <CartesianGrid
            vertical={false}
            stroke="var(--chart-grid)"
            strokeDasharray="3 6"
          />
          <XAxis
            dataKey="key"
            tickLine={false}
            axisLine={false}
            tick={{ fill: "var(--chart-axis)", fontSize: 11 }}
            tickFormatter={tickFormatter}
            interval="preserveStartEnd"
            minTickGap={22}
            tickMargin={8}
          />
          <YAxis
            yAxisId="load"
            width={40}
            tickLine={false}
            axisLine={false}
            tick={{ fill: "var(--chart-axis)", fontSize: 11 }}
            tickFormatter={(value: number) => String(Math.round(value))}
            domain={[0, "auto"]}
            allowDecimals={false}
          />
          <YAxis
            yAxisId="ctl"
            orientation="right"
            width={40}
            tickLine={false}
            axisLine={false}
            tick={{ fill: "var(--chart-axis)", fontSize: 11 }}
            tickFormatter={(value: number) => String(Math.round(value))}
            domain={[
              (dataMin: number) => Math.max(0, Math.floor(dataMin * 0.9)),
              (dataMax: number) => Math.ceil(dataMax * 1.1),
            ]}
            allowDecimals={false}
          />
          <Tooltip
            cursor={{ fill: "var(--chart-highlight)" }}
            content={<ProgressionTooltip trendLabel={trendLabel} />}
            wrapperStyle={{ outline: "none" }}
            isAnimationActive={false}
          />
          <Bar
            yAxisId="load"
            dataKey="load"
            name="Training load"
            fill="var(--chart-atl)"
            fillOpacity={0.35}
            maxBarSize={24}
            isAnimationActive={false}
          />
          <Line
            yAxisId="ctl"
            type="monotone"
            dataKey="ctl"
            name="Fitness (CTL)"
            stroke="var(--chart-ctl)"
            strokeWidth={2.25}
            dot={
              showDots
                ? { r: 2.2, strokeWidth: 0, fill: "var(--chart-ctl)" }
                : false
            }
            activeDot={{ r: 3.5, strokeWidth: 0 }}
            connectNulls
            isAnimationActive={false}
          />
          <Line
            yAxisId="ctl"
            type="monotone"
            dataKey="ctlTrend"
            name={trendLabel}
            stroke="var(--chart-tsb)"
            strokeWidth={1.75}
            strokeDasharray="5 4"
            dot={false}
            activeDot={{ r: 3, strokeWidth: 0 }}
            connectNulls
            isAnimationActive={false}
          />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}
