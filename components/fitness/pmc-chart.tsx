"use client";

import {
  Bar,
  CartesianGrid,
  Cell,
  ComposedChart,
  Line,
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
  describeForm,
  formatSigned,
  shouldDrawPmcFormBars,
  type PmcPoint,
} from "@/lib/fitness";

type PmcTooltipProps = {
  active?: boolean;
  payload?: ReadonlyArray<{ payload?: PmcPoint }>;
};

function PmcTooltip({ active, payload }: PmcTooltipProps) {
  const point = active ? payload?.[0]?.payload : undefined;
  if (!point) return null;
  const form = describeForm(point.form);
  return (
    <ChartTooltipCard
      title={formatDayShort(point.date, true)}
      subtitle={form ? `Form: ${form.label}` : "Form = fitness − fatigue"}
      items={[
        {
          key: "ctl",
          label: "Fitness (CTL)",
          value: point.ctl === null ? "—" : point.ctl.toFixed(1),
          color: "var(--chart-ctl)",
        },
        {
          key: "atl",
          label: "Fatigue (ATL)",
          value: point.atl === null ? "—" : point.atl.toFixed(1),
          color: "var(--chart-atl)",
        },
        {
          key: "form",
          label: "Form (TSB)",
          value: point.form === null ? "—" : formatSigned(point.form),
          color:
            point.form !== null && point.form < 0
              ? "var(--chart-form-negative)"
              : "var(--chart-form-positive)",
        },
      ]}
    />
  );
}

export function PmcChart({
  points,
  rangeStartMs,
  todayMs,
}: {
  points: readonly PmcPoint[];
  rangeStartMs: number;
  todayMs: number;
}) {
  const formBars = shouldDrawPmcFormBars(points.length);
  const showLineDots = points.length < 3;
  const barSize = Math.max(1.5, Math.min(4.5, 520 / Math.max(points.length, 1)));
  const multiYear = todayMs - rangeStartMs > 366 * 86_400_000;
  const domainStart =
    rangeStartMs === todayMs ? rangeStartMs - 86_400_000 : rangeStartMs;
  const tickFormatter = (value: number) => {
    const key = utcMsToDateKey(value);
    return multiYear ? formatMonthShortYear(key) : formatDayMonth(key);
  };

  return (
    <div className="summary-chart h-[300px] w-full sm:h-[320px]">
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart
          data={points}
          margin={{ top: 12, right: 0, bottom: 0, left: -8 }}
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
            domain={[domainStart, todayMs]}
            tickLine={false}
            axisLine={false}
            tick={{ fill: "var(--chart-axis)", fontSize: 11 }}
            tickFormatter={tickFormatter}
            minTickGap={28}
            tickMargin={8}
          />
          <YAxis
            yAxisId="load"
            width={34}
            tickLine={false}
            axisLine={false}
            tick={{ fill: "var(--chart-axis)", fontSize: 11 }}
            tickFormatter={(value: number) => String(Math.round(value))}
            domain={[0, (dataMax: number) => Math.max(10, Math.ceil(dataMax * 1.1))]}
            allowDecimals={false}
          />
          <YAxis
            yAxisId="form"
            orientation="right"
            width={34}
            tickLine={false}
            axisLine={false}
            tick={{ fill: "var(--chart-axis)", fontSize: 11 }}
            tickFormatter={(value: number) => formatSigned(value, 0)}
            domain={[
              (dataMin: number) => Math.min(-10, Math.floor(dataMin * 1.15)),
              (dataMax: number) => Math.max(10, Math.ceil(dataMax * 1.15)),
            ]}
            allowDecimals={false}
          />
          <ReferenceLine
            yAxisId="form"
            y={0}
            stroke="var(--outline-strong)"
            strokeDasharray="2 4"
          />
          <ReferenceLine
            x={todayMs}
            yAxisId="load"
            ifOverflow="visible"
            stroke="var(--primary)"
            strokeDasharray="4 4"
            label={{
              value: "Today",
              position: "insideTopRight",
              fill: "var(--chart-axis)",
              fontSize: 10,
            }}
          />
          <Tooltip
            cursor={{
              stroke: "var(--chart-cursor)",
              strokeDasharray: "3 3",
              strokeWidth: 1,
            }}
            content={<PmcTooltip />}
            wrapperStyle={{ outline: "none" }}
            isAnimationActive={false}
          />
          {formBars ? (
            <Bar
              yAxisId="form"
              dataKey="form"
              name="Form (TSB)"
              barSize={barSize}
              isAnimationActive={false}
            >
              {points.map((point) => (
                <Cell
                  key={point.date}
                  fill={
                    (point.form ?? 0) >= 0
                      ? "var(--chart-form-positive)"
                      : "var(--chart-form-negative)"
                  }
                  fillOpacity={0.32}
                />
              ))}
            </Bar>
          ) : (
            <Line
              yAxisId="form"
              type="monotone"
              dataKey="form"
              name="Form (TSB)"
              stroke="var(--chart-tsb)"
              strokeWidth={1.75}
              strokeDasharray="4 3"
              dot={false}
              activeDot={{ r: 3.5, strokeWidth: 0 }}
              connectNulls
              isAnimationActive={false}
            />
          )}
          <Line
            yAxisId="load"
            type="monotone"
            dataKey="ctl"
            name="Fitness (CTL)"
            stroke="var(--chart-ctl)"
            strokeWidth={2.25}
            dot={
              showLineDots
                ? { r: 2.5, strokeWidth: 0, fill: "var(--chart-ctl)" }
                : false
            }
            activeDot={{ r: 3.5, strokeWidth: 0 }}
            connectNulls
            isAnimationActive={false}
          />
          <Line
            yAxisId="load"
            type="monotone"
            dataKey="atl"
            name="Fatigue (ATL)"
            stroke="var(--chart-atl)"
            strokeWidth={2}
            dot={
              showLineDots
                ? { r: 2.5, strokeWidth: 0, fill: "var(--chart-atl)" }
                : false
            }
            activeDot={{ r: 3.5, strokeWidth: 0 }}
            connectNulls
            isAnimationActive={false}
          />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}
