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
import { formatDayShort } from "@/lib/calendar-format";
import { formatHrv, formatSleep } from "@/lib/garmin/summary";
import type { GarminDay } from "@/lib/garmin/types";

type RecoveryPoint = {
  date: string;
  label: string;
  sleepSeconds: number | null;
  sleepHours: number | null;
  hrv: number | null;
};

type RecoveryTooltipProps = {
  active?: boolean;
  payload?: ReadonlyArray<{ payload?: RecoveryPoint }>;
};

function RecoveryTooltip({ active, payload }: RecoveryTooltipProps) {
  const point = active ? payload?.[0]?.payload : undefined;
  if (!point) return null;
  return (
    <ChartTooltipCard
      title={formatDayShort(point.date, true)}
      items={[
        {
          key: "sleep",
          label: "Sleep",
          value: formatSleep(point.sleepSeconds),
          color: "var(--chart-tsb)",
        },
        {
          key: "hrv",
          label: "HRV",
          value: formatHrv(point.hrv),
          color: "var(--chart-ctl)",
        },
      ]}
    />
  );
}

export function RecoveryChart({ days }: { days: readonly GarminDay[] }) {
  const data: RecoveryPoint[] = days.map((day) => ({
    date: day.date,
    label: formatDayShort(day.date),
    sleepSeconds: day.sleepSeconds,
    sleepHours:
      day.sleepSeconds !== null
        ? Math.round((day.sleepSeconds / 3_600) * 10) / 10
        : null,
    hrv: day.hrv,
  }));
  const hasSleep = data.some((point) => point.sleepHours !== null);
  const hasHrv = data.some((point) => point.hrv !== null);
  if (!hasSleep && !hasHrv) return null;

  return (
    <div
      role="img"
      aria-label="Sleep hours and overnight HRV for the selected range"
      className="summary-chart h-[260px] w-full sm:h-[300px]"
    >
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart
          data={data}
          margin={{ top: 10, right: 0, bottom: 0, left: -14 }}
          accessibilityLayer
        >
          <CartesianGrid
            vertical={false}
            stroke="var(--chart-grid)"
            strokeDasharray="3 6"
          />
          <XAxis
            dataKey="label"
            tickLine={false}
            axisLine={false}
            tick={{ fill: "var(--chart-axis)", fontSize: 11 }}
            minTickGap={18}
            tickMargin={8}
          />
          <YAxis
            yAxisId="sleep"
            width={40}
            tickLine={false}
            axisLine={false}
            tick={{ fill: "var(--chart-axis)", fontSize: 11 }}
            tickFormatter={(value: number) => `${value}h`}
            domain={[0, "auto"]}
          />
          {hasHrv ? (
            <YAxis
              yAxisId="hrv"
              orientation="right"
              width={34}
              tickLine={false}
              axisLine={false}
              tick={{ fill: "var(--chart-axis)", fontSize: 11 }}
              domain={["auto", "auto"]}
            />
          ) : null}
          <Tooltip
            cursor={{ fill: "var(--chart-grid)", fillOpacity: 0.45 }}
            content={<RecoveryTooltip />}
          />
          {hasSleep ? (
            <Bar
              yAxisId="sleep"
              dataKey="sleepHours"
              name="Sleep"
              fill="var(--chart-tsb)"
              fillOpacity={0.75}
              radius={[3, 3, 0, 0]}
              maxBarSize={22}
              isAnimationActive={false}
            />
          ) : null}
          {hasHrv ? (
            <Line
              yAxisId="hrv"
              type="monotone"
              dataKey="hrv"
              name="HRV"
              stroke="var(--chart-ctl)"
              strokeWidth={2}
              dot={data.length < 4 ? { r: 2.5, strokeWidth: 0, fill: "var(--chart-ctl)" } : false}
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
