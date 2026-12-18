"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { ChartTooltipCard } from "@/components/fitness/chart-tooltip";
import { formatDayMonth, formatMonthShortYear } from "@/lib/calendar-format";
import {
  formatVolumeAxisTick,
  formatVolumeValue,
  toVolumeChartRows,
  type VolumeChartRow,
  type VolumeMetric,
  type VolumeSeries,
} from "@/lib/fitness";
import { SPORT_GROUPS, type SportGroupId } from "@/lib/sports";
import type { UnitSystem } from "@/lib/units";

export const SPORT_COLOR_VAR: Record<SportGroupId, string> = {
  run: "var(--sport-run)",
  ride: "var(--sport-ride)",
  swim: "var(--sport-swim)",
  strength: "var(--sport-strength)",
  walk: "var(--sport-walk)",
  other: "var(--sport-other)",
};

type VolumeTooltipProps = {
  active?: boolean;
  payload?: ReadonlyArray<{ payload?: VolumeChartRow }>;
  metric: VolumeMetric;
  unitSystem: UnitSystem;
  groups: readonly SportGroupId[];
};

function VolumeTooltip({
  active,
  payload,
  metric,
  unitSystem,
  groups,
}: VolumeTooltipProps) {
  const row = active ? payload?.[0]?.payload : undefined;
  if (!row) return null;
  const items = groups
    .filter((group) => (row[group] ?? 0) > 0)
    .map((group) => ({
      key: group,
      label: SPORT_GROUPS[group].label,
      value: formatVolumeValue(metric, row[group] ?? 0, unitSystem),
      color: SPORT_COLOR_VAR[group],
    }));
  return (
    <ChartTooltipCard
      title={row.fullLabel}
      items={
        items.length > 0
          ? items
          : [{ key: "none", label: "No sessions", value: "—" }]
      }
      footer={`Total ${formatVolumeValue(metric, row.total, unitSystem)}`}
    />
  );
}

export function VolumeChart({
  series,
  metric,
  unitSystem,
}: {
  series: VolumeSeries;
  metric: VolumeMetric;
  unitSystem: UnitSystem;
}) {
  const rows = toVolumeChartRows(series.buckets);
  const tickFormatter = (value: string) =>
    series.granularity === "week"
      ? formatDayMonth(value)
      : formatMonthShortYear(value);

  return (
    <div className="summary-chart h-[280px] w-full sm:h-[300px]">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart
          data={rows}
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
            minTickGap={20}
            tickMargin={8}
          />
          <YAxis
            width={42}
            tickLine={false}
            axisLine={false}
            tick={{ fill: "var(--chart-axis)", fontSize: 11 }}
            tickFormatter={(value: number) =>
              formatVolumeAxisTick(metric, value, unitSystem)
            }
            domain={[0, "auto"]}
          />
          <Tooltip
            cursor={{ fill: "var(--chart-highlight)" }}
            content={
              <VolumeTooltip
                metric={metric}
                unitSystem={unitSystem}
                groups={series.groups}
              />
            }
            wrapperStyle={{ outline: "none" }}
            isAnimationActive={false}
          />
          {series.groups.map((group) => (
            <Bar
              key={group}
              dataKey={group}
              name={SPORT_GROUPS[group].label}
              stackId="sport"
              fill={SPORT_COLOR_VAR[group]}
              maxBarSize={28}
              isAnimationActive={false}
            />
          ))}
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
