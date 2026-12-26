"use client";

import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceArea,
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
  HEALTH_GRADE_BANDS,
  type HealthGradeBand,
  type HealthHistory,
  type HealthHistoryPoint,
} from "@/lib/health";

/** How strongly each grade band tints the chart background. */
const BAND_OPACITY: Record<HealthGradeBand["letter"], number> = {
  A: 0.15,
  B: 0.08,
  C: 0.05,
  D: 0.055,
  F: 0.08,
};

function bandFill(band: HealthGradeBand): string {
  if (band.tone === "strong") return "var(--chart-form-positive)";
  if (band.tone === "watch") return "var(--chart-form-negative)";
  return "var(--chart-daily)";
}

type HealthHistoryTooltipProps = {
  active?: boolean;
  payload?: ReadonlyArray<{ payload?: HealthHistoryPoint }>;
};

function HealthHistoryTooltip({ active, payload }: HealthHistoryTooltipProps) {
  const point = active ? payload?.[0]?.payload : undefined;
  if (!point) return null;
  return (
    <ChartTooltipCard
      title={formatDayShort(point.date, true)}
      subtitle={`Grade ${point.grade.letter} · ${point.grade.label}`}
      items={[
        {
          key: "score",
          label: "Overall score",
          value: `${point.score} / 100`,
          color: "var(--chart-ctl)",
        },
      ]}
    />
  );
}

/**
 * Overall health score over time with the grade bands behind it. The right
 * axis marks each band with its letter so the line against the bands shows
 * the grade at a glance.
 */
export function HealthHistoryChart({
  history,
  rangeStartMs,
  rangeEndMs,
}: {
  history: HealthHistory;
  rangeStartMs: number;
  rangeEndMs: number;
}) {
  const points = history.points;
  if (points.length === 0) return null;

  const multiYear = rangeEndMs - rangeStartMs > 366 * 86_400_000;
  const showDots = points.length <= 31;
  const domainStart =
    rangeStartMs === rangeEndMs ? rangeStartMs - 86_400_000 : rangeStartMs;
  const tickFormatter = (value: number) => {
    const key = utcMsToDateKey(value);
    return multiYear ? formatMonthShortYear(key) : formatDayMonth(key);
  };
  return (
    <div className="flex items-stretch">
      <div className="summary-chart h-[260px] min-w-0 flex-1 sm:h-[280px]">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart
            data={[...points]}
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
            domain={[domainStart, rangeEndMs]}
            tickLine={false}
            axisLine={false}
            tick={{ fill: "var(--chart-axis)", fontSize: 11 }}
            tickFormatter={tickFormatter}
            minTickGap={28}
            tickMargin={8}
          />
            <YAxis
              yAxisId="score"
              width={32}
              tickLine={false}
              axisLine={false}
              tick={{ fill: "var(--chart-axis)", fontSize: 11 }}
              tickFormatter={(value: number) => String(Math.round(value))}
              domain={[0, 100]}
              ticks={[0, 25, 50, 75, 100]}
            />
            {HEALTH_GRADE_BANDS.map((band) => (
              <ReferenceArea
                key={band.letter}
                yAxisId="score"
                y1={band.min}
                y2={band.max}
                fill={bandFill(band)}
                fillOpacity={BAND_OPACITY[band.letter]}
                stroke="none"
                ifOverflow="hidden"
              />
            ))}
            <Tooltip
              cursor={{
                stroke: "var(--chart-cursor)",
                strokeDasharray: "3 3",
                strokeWidth: 1,
              }}
              content={<HealthHistoryTooltip />}
              wrapperStyle={{ outline: "none" }}
              isAnimationActive={false}
            />
            <Line
              yAxisId="score"
              type="monotone"
              dataKey="score"
              name="Overall score"
              stroke="var(--chart-ctl)"
              strokeWidth={2.25}
              dot={
                showDots
                  ? { r: 2.2, fill: "var(--chart-ctl)", strokeWidth: 0 }
                  : false
              }
              activeDot={{ r: 3.5, strokeWidth: 0 }}
              isAnimationActive={false}
            />
          </LineChart>
        </ResponsiveContainer>
      </div>
      {/* Grade rail: letters line up with the center of each score band. */}
      <div aria-hidden="true" className="relative w-5 shrink-0">
        {HEALTH_GRADE_BANDS.map((band) => (
          <span
            key={band.letter}
            className="absolute right-0.5 translate-y-1/2 text-[0.65rem] font-semibold leading-none text-muted"
            style={{
              bottom: `calc(30px + (100% - 42px) * ${(band.min + band.max) / 200})`,
            }}
          >
            {band.letter}
          </span>
        ))}
      </div>
    </div>
  );
}
