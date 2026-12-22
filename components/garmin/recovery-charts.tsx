"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  ComposedChart,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { ChartTooltipCard } from "@/components/fitness/chart-tooltip";
import { formatDayShort } from "@/lib/calendar-format";
import {
  averageOf,
  formatSleep,
  formatSteps,
} from "@/lib/garmin/summary";
import type { GarminDay } from "@/lib/garmin/types";

const AXIS_TICK = { fill: "var(--chart-axis)", fontSize: 11 } as const;
const GRID_STROKE = "var(--chart-grid)";
const TOOLTIP_CURSOR = { fill: "var(--chart-grid)", fillOpacity: 0.45 } as const;

function toHours(seconds: number | null): number | null {
  return seconds === null ? null : Math.round((seconds / 3_600) * 10) / 10;
}

/* ------------------------------------------------------------------ */
/* Sleep stages                                                        */
/* ------------------------------------------------------------------ */

type SleepStagesPoint = {
  date: string;
  label: string;
  deep: number | null;
  light: number | null;
  rem: number | null;
  awake: number | null;
};

function SleepStagesTooltip({
  active,
  payload,
}: {
  active?: boolean;
  payload?: ReadonlyArray<{ payload?: SleepStagesPoint }>;
}) {
  const point = active ? payload?.[0]?.payload : undefined;
  if (!point) return null;
  const total =
    (point.deep ?? 0) + (point.light ?? 0) + (point.rem ?? 0) + (point.awake ?? 0);
  return (
    <ChartTooltipCard
      title={formatDayShort(point.date, true)}
      items={[
        {
          key: "deep",
          label: "Deep",
          value: point.deep !== null ? `${point.deep}h` : "—",
          color: "var(--chart-ctl)",
        },
        {
          key: "light",
          label: "Light",
          value: point.light !== null ? `${point.light}h` : "—",
          color: "var(--chart-tsb)",
        },
        {
          key: "rem",
          label: "REM",
          value: point.rem !== null ? `${point.rem}h` : "—",
          color: "var(--chart-elevation)",
        },
        {
          key: "awake",
          label: "Awake",
          value: point.awake !== null ? `${point.awake}h` : "—",
          color: "var(--chart-steps)",
        },
      ]}
      footer={
        total > 0
          ? `Tracked ${formatSleep(Math.round(total * 3_600))}`
          : undefined
      }
    />
  );
}

export function SleepStagesChart({ days }: { days: readonly GarminDay[] }) {
  const data: SleepStagesPoint[] = days.map((day) => ({
    date: day.date,
    label: formatDayShort(day.date),
    deep: toHours(day.deepSleepSeconds),
    light: toHours(day.lightSleepSeconds),
    rem: toHours(day.remSleepSeconds),
    awake: toHours(day.awakeSeconds),
  }));
  const hasStages = data.some(
    (point) =>
      point.deep !== null ||
      point.light !== null ||
      point.rem !== null ||
      point.awake !== null,
  );
  if (!hasStages) return null;

  return (
    <div
      role="img"
      aria-label="Sleep stages in hours: deep, light, REM, and awake for each day"
      className="summary-chart h-[240px] w-full sm:h-[260px]"
    >
      <ResponsiveContainer width="100%" height="100%">
        <BarChart
          data={data}
          margin={{ top: 10, right: 0, bottom: 0, left: -14 }}
          accessibilityLayer
        >
          <CartesianGrid
            vertical={false}
            stroke={GRID_STROKE}
            strokeDasharray="3 6"
          />
          <XAxis
            dataKey="label"
            tickLine={false}
            axisLine={false}
            tick={AXIS_TICK}
            minTickGap={18}
            tickMargin={8}
          />
          <YAxis
            width={40}
            tickLine={false}
            axisLine={false}
            tick={AXIS_TICK}
            tickFormatter={(value: number) => `${value}h`}
            domain={[0, "auto"]}
          />
          <Tooltip cursor={TOOLTIP_CURSOR} content={<SleepStagesTooltip />} />
          <Bar
            stackId="sleep"
            dataKey="deep"
            name="Deep"
            fill="var(--chart-ctl)"
            maxBarSize={24}
            isAnimationActive={false}
          />
          <Bar
            stackId="sleep"
            dataKey="light"
            name="Light"
            fill="var(--chart-tsb)"
            maxBarSize={24}
            isAnimationActive={false}
          />
          <Bar
            stackId="sleep"
            dataKey="rem"
            name="REM"
            fill="var(--chart-elevation)"
            maxBarSize={24}
            isAnimationActive={false}
          />
          <Bar
            stackId="sleep"
            dataKey="awake"
            name="Awake"
            fill="var(--chart-steps)"
            radius={[3, 3, 0, 0]}
            maxBarSize={24}
            isAnimationActive={false}
          />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Resting heart rate                                                  */
/* ------------------------------------------------------------------ */

type RestingHrPoint = {
  date: string;
  label: string;
  restingHr: number | null;
};

function RestingHrTooltip({
  active,
  payload,
}: {
  active?: boolean;
  payload?: ReadonlyArray<{ payload?: RestingHrPoint }>;
}) {
  const point = active ? payload?.[0]?.payload : undefined;
  if (!point) return null;
  return (
    <ChartTooltipCard
      title={formatDayShort(point.date, true)}
      items={[
        {
          key: "restingHr",
          label: "Resting HR",
          value:
            point.restingHr !== null ? `${Math.round(point.restingHr)} bpm` : "—",
          color: "var(--chart-hr)",
        },
      ]}
    />
  );
}

export function RestingHrChart({ days }: { days: readonly GarminDay[] }) {
  const data: RestingHrPoint[] = days.map((day) => ({
    date: day.date,
    label: formatDayShort(day.date),
    restingHr: day.restingHeartRate,
  }));
  if (!data.some((point) => point.restingHr !== null)) return null;
  const average = averageOf(days, (day) => day.restingHeartRate);

  return (
    <div
      role="img"
      aria-label="Resting heart rate in beats per minute for the selected range"
      className="summary-chart h-[240px] w-full sm:h-[260px]"
    >
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart
          data={data}
          margin={{ top: 10, right: 0, bottom: 0, left: -14 }}
          accessibilityLayer
        >
          <CartesianGrid
            vertical={false}
            stroke={GRID_STROKE}
            strokeDasharray="3 6"
          />
          <XAxis
            dataKey="label"
            tickLine={false}
            axisLine={false}
            tick={AXIS_TICK}
            minTickGap={18}
            tickMargin={8}
          />
          <YAxis
            width={40}
            tickLine={false}
            axisLine={false}
            tick={AXIS_TICK}
            domain={["dataMin - 4", "dataMax + 4"]}
            allowDecimals={false}
          />
          <Tooltip cursor={TOOLTIP_CURSOR} content={<RestingHrTooltip />} />
          {average !== null ? (
            <ReferenceLine
              y={Math.round(average)}
              stroke="var(--chart-axis)"
              strokeDasharray="4 4"
              label={{
                value: `Avg ${Math.round(average)}`,
                position: "insideTopRight",
                fill: "var(--chart-axis)",
                fontSize: 11,
              }}
            />
          ) : null}
          <Line
            type="monotone"
            dataKey="restingHr"
            name="Resting HR"
            stroke="var(--chart-hr)"
            strokeWidth={2}
            dot={
              data.length < 4
                ? { r: 2.5, strokeWidth: 0, fill: "var(--chart-hr)" }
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

/* ------------------------------------------------------------------ */
/* Body Battery and stress                                             */
/* ------------------------------------------------------------------ */

type BodyStressPoint = {
  date: string;
  label: string;
  battery: number | null;
  stress: number | null;
};

function BodyStressTooltip({
  active,
  payload,
}: {
  active?: boolean;
  payload?: ReadonlyArray<{ payload?: BodyStressPoint }>;
}) {
  const point = active ? payload?.[0]?.payload : undefined;
  if (!point) return null;
  return (
    <ChartTooltipCard
      title={formatDayShort(point.date, true)}
      items={[
        {
          key: "battery",
          label: "Body Battery",
          value: point.battery !== null ? String(Math.round(point.battery)) : "—",
          color: "var(--chart-ctl)",
        },
        {
          key: "stress",
          label: "Stress",
          value: point.stress !== null ? String(Math.round(point.stress)) : "—",
          color: "var(--chart-atl)",
        },
      ]}
    />
  );
}

export function BodyBatteryStressChart({
  days,
}: {
  days: readonly GarminDay[];
}) {
  const data: BodyStressPoint[] = days.map((day) => ({
    date: day.date,
    label: formatDayShort(day.date),
    battery: day.bodyBattery,
    stress: day.stress,
  }));
  const hasBattery = data.some((point) => point.battery !== null);
  const hasStress = data.some((point) => point.stress !== null);
  if (!hasBattery && !hasStress) return null;

  return (
    <div
      role="img"
      aria-label="Body Battery and stress on a 0 to 100 scale for the selected range"
      className="summary-chart h-[240px] w-full sm:h-[260px]"
    >
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart
          data={data}
          margin={{ top: 10, right: 0, bottom: 0, left: -14 }}
          accessibilityLayer
        >
          <CartesianGrid
            vertical={false}
            stroke={GRID_STROKE}
            strokeDasharray="3 6"
          />
          <XAxis
            dataKey="label"
            tickLine={false}
            axisLine={false}
            tick={AXIS_TICK}
            minTickGap={18}
            tickMargin={8}
          />
          <YAxis
            width={36}
            tickLine={false}
            axisLine={false}
            tick={AXIS_TICK}
            domain={[0, 100]}
            ticks={[0, 25, 50, 75, 100]}
          />
          <Tooltip cursor={TOOLTIP_CURSOR} content={<BodyStressTooltip />} />
          {hasBattery ? (
            <Line
              type="monotone"
              dataKey="battery"
              name="Body Battery"
              stroke="var(--chart-ctl)"
              strokeWidth={2}
              dot={
                data.length < 4
                  ? { r: 2.5, strokeWidth: 0, fill: "var(--chart-ctl)" }
                  : false
              }
              activeDot={{ r: 3.5, strokeWidth: 0 }}
              connectNulls
              isAnimationActive={false}
            />
          ) : null}
          {hasStress ? (
            <Line
              type="monotone"
              dataKey="stress"
              name="Stress"
              stroke="var(--chart-atl)"
              strokeWidth={2}
              dot={
                data.length < 4
                  ? { r: 2.5, strokeWidth: 0, fill: "var(--chart-atl)" }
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

/* ------------------------------------------------------------------ */
/* Steps                                                               */
/* ------------------------------------------------------------------ */

type StepsPoint = {
  date: string;
  label: string;
  steps: number | null;
  goal: number | null;
};

function StepsTooltip({
  active,
  payload,
}: {
  active?: boolean;
  payload?: ReadonlyArray<{ payload?: StepsPoint }>;
}) {
  const point = active ? payload?.[0]?.payload : undefined;
  if (!point) return null;
  const percent =
    point.steps !== null && point.goal !== null && point.goal > 0
      ? Math.round((point.steps / point.goal) * 100)
      : null;
  return (
    <ChartTooltipCard
      title={formatDayShort(point.date, true)}
      items={[
        {
          key: "steps",
          label: "Steps",
          value: point.steps !== null ? formatSteps(point.steps) : "—",
          color: "var(--chart-steps)",
        },
        {
          key: "goal",
          label: "Goal",
          value: point.goal !== null ? formatSteps(point.goal) : "—",
          color: "var(--chart-axis)",
        },
      ]}
      footer={percent !== null ? `${percent}% of goal` : undefined}
    />
  );
}

export function StepsChart({ days }: { days: readonly GarminDay[] }) {
  const data: StepsPoint[] = days.map((day) => ({
    date: day.date,
    label: formatDayShort(day.date),
    steps: day.steps,
    goal: day.stepGoal,
  }));
  const hasSteps = data.some((point) => point.steps !== null);
  if (!hasSteps) return null;
  const hasGoal = data.some((point) => point.goal !== null);

  return (
    <div
      role="img"
      aria-label="Daily steps with the step goal for the selected range"
      className="summary-chart h-[240px] w-full sm:h-[260px]"
    >
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart
          data={data}
          margin={{ top: 10, right: 0, bottom: 0, left: -10 }}
          accessibilityLayer
        >
          <CartesianGrid
            vertical={false}
            stroke={GRID_STROKE}
            strokeDasharray="3 6"
          />
          <XAxis
            dataKey="label"
            tickLine={false}
            axisLine={false}
            tick={AXIS_TICK}
            minTickGap={18}
            tickMargin={8}
          />
          <YAxis
            width={36}
            tickLine={false}
            axisLine={false}
            tick={AXIS_TICK}
            tickFormatter={(value: number) =>
              value >= 1_000 ? `${Math.round(value / 1_000)}k` : String(value)
            }
            domain={[0, "auto"]}
          />
          <Tooltip cursor={TOOLTIP_CURSOR} content={<StepsTooltip />} />
          <Bar
            dataKey="steps"
            name="Steps"
            fill="var(--chart-steps)"
            fillOpacity={0.75}
            radius={[3, 3, 0, 0]}
            maxBarSize={22}
            isAnimationActive={false}
          />
          {hasGoal ? (
            <Line
              type="monotone"
              dataKey="goal"
              name="Goal"
              stroke="var(--chart-axis)"
              strokeWidth={1.5}
              strokeDasharray="4 4"
              dot={false}
              activeDot={false}
              connectNulls
              isAnimationActive={false}
            />
          ) : null}
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}
