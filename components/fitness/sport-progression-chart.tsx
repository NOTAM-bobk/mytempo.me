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
import { SPORT_COLOR_VAR } from "@/components/fitness/volume-chart";
import { formatDayMonth, formatMonthShortYear } from "@/lib/calendar-format";
import {
  formatSportPerformance,
  formatSportPerformanceTick,
  formatSportVolume,
  formatSportVolumeAxis,
  type SportProgression,
  type SportProgressionPoint,
} from "@/lib/progression";
import type { UnitSystem } from "@/lib/units";

type SportTooltipProps = {
  active?: boolean;
  payload?: ReadonlyArray<{ payload?: SportProgressionPoint }>;
  progression: SportProgression;
  unitSystem: UnitSystem;
};

function SportTooltip({
  active,
  payload,
  progression,
  unitSystem,
}: SportTooltipProps) {
  const point = active ? payload?.[0]?.payload : undefined;
  if (!point) return null;
  const items = [
    {
      key: "volume",
      label: progression.volumeKind === "distance" ? "Distance" : "Time",
      value: formatSportVolume(
        progression.volumeKind,
        point.volume,
        unitSystem,
      ),
      color: SPORT_COLOR_VAR[progression.group],
    },
  ];
  if (progression.metric && point.performance !== null) {
    items.push({
      key: "performance",
      label: progression.metricLabel,
      value: formatSportPerformance(
        progression.metric,
        point.performance,
        unitSystem,
      ),
      color: "var(--chart-ctl)",
    });
  }
  return (
    <ChartTooltipCard
      title={point.fullLabel}
      items={items}
      footer={`${point.sessions} ${point.sessions === 1 ? "session" : "sessions"}`}
    />
  );
}

export function SportProgressionChart({
  progression,
  unitSystem,
}: {
  progression: SportProgression;
  unitSystem: UnitSystem;
}) {
  const volumeLabel =
    progression.volumeKind === "distance" ? "Distance" : "Time";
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
            yAxisId="volume"
            width={44}
            tickLine={false}
            axisLine={false}
            tick={{ fill: "var(--chart-axis)", fontSize: 11 }}
            tickFormatter={(value: number) =>
              formatSportVolumeAxis(progression.volumeKind, value, unitSystem)
            }
            domain={[0, "auto"]}
          />
          {progression.metric ? (
            <YAxis
              yAxisId="performance"
              orientation="right"
              width={44}
              reversed={progression.metricBetter === "lower"}
              tickLine={false}
              axisLine={false}
              tick={{ fill: "var(--chart-axis)", fontSize: 11 }}
              tickFormatter={(value: number) =>
                formatSportPerformanceTick(progression.metric, value, unitSystem)
              }
              domain={["auto", "auto"]}
            />
          ) : null}
          <Tooltip
            cursor={{ fill: "var(--chart-highlight)" }}
            content={
              <SportTooltip
                progression={progression}
                unitSystem={unitSystem}
              />
            }
            wrapperStyle={{ outline: "none" }}
            isAnimationActive={false}
          />
          <Bar
            yAxisId="volume"
            dataKey="volume"
            name={volumeLabel}
            fill={SPORT_COLOR_VAR[progression.group]}
            fillOpacity={0.75}
            maxBarSize={28}
            isAnimationActive={false}
          />
          {progression.metric ? (
            <Line
              yAxisId="performance"
              type="monotone"
              dataKey="performance"
              name={progression.metricLabel}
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
          ) : null}
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}
