"use client";

import { useMemo, useState } from "react";
import { ArrowUpRight, LineChart as LineChartIcon } from "lucide-react";
import { EmptyPanel } from "@/components/fitness/empty-panel";
import { SectionError } from "@/components/fitness/section-error";
import { CurveChart } from "@/components/tools/curve-chart";
import { buttonClassName } from "@/components/ui/button";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { Skeleton } from "@/components/ui/skeleton";
import { useAthleteCurves } from "@/hooks/use-tools-data";
import { useTodayKey } from "@/hooks/use-today-key";
import { useUnitSystem } from "@/hooks/use-unit-system";
import type { CurveKind } from "@/lib/intervals/types";
import {
  buildCurveChartData,
  CURVE_RANGE_OPTIONS,
  findCurve,
  formatCurvePeriodRange,
  formatDeltaPercent,
  getCurveBenchmarks,
  getCurvePeriod,
  getPreviousCurvePeriod,
  summarizeCurveChart,
  type CurveBenchmark,
  type CurveRangeId,
} from "@/lib/tools";
import { formatDuration, formatPace, type UnitSystem } from "@/lib/units";
import { cn } from "@/lib/utils";

const CURVE_KIND_OPTIONS: readonly { value: CurveKind; label: string }[] = [
  { value: "power", label: "Power" },
  { value: "pace", label: "Pace" },
];

function CurveResultsSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading curves" className="space-y-4">
      <span className="sr-only">Loading curves...</span>
      <div aria-hidden="true">
        <div className="flex flex-wrap gap-4">
          <Skeleton className="h-4 w-36" rounded="md" />
          <Skeleton className="h-4 w-44" rounded="md" />
        </div>
        <Skeleton className="mt-4 h-[300px] w-full sm:h-[340px]" rounded="2xl" />
        <Skeleton className="mt-4 h-28 w-full" rounded="2xl" />
      </div>
    </div>
  );
}

function BenchmarkValue({
  kind,
  benchmark,
  value,
  unitSystem,
}: {
  kind: CurveKind;
  benchmark: CurveBenchmark;
  value: number;
  unitSystem: UnitSystem;
}) {
  if (kind === "power") return <>{Math.round(value)} W</>;
  const pace = formatPace(value / (benchmark.x / 1000), unitSystem);
  return (
    <>
      <span className="block">{formatDuration(Math.round(value))}</span>
      <span className="block text-[0.65rem] font-normal text-muted">
        {pace}
      </span>
    </>
  );
}

export function CurveExplorer() {
  const today = useTodayKey();
  const unitSystem = useUnitSystem();
  const [kind, setKind] = useState<CurveKind>("power");
  const [rangeId, setRangeId] = useState<CurveRangeId>("90d");
  const [compare, setCompare] = useState(true);

  const primaryPeriod = useMemo(
    () => (today ? getCurvePeriod(rangeId, today) : null),
    [rangeId, today],
  );
  const comparisonPeriod = useMemo(
    () =>
      today && compare && rangeId !== "all"
        ? getPreviousCurvePeriod(rangeId, today)
        : null,
    [compare, rangeId, today],
  );
  const specs = useMemo(() => {
    if (!primaryPeriod) return null;
    return comparisonPeriod
      ? [primaryPeriod.spec, comparisonPeriod.spec]
      : [primaryPeriod.spec];
  }, [comparisonPeriod, primaryPeriod]);

  const query = useAthleteCurves(kind, specs);

  const primaryCurve = useMemo(
    () =>
      primaryPeriod ? findCurve(query.data, primaryPeriod.spec) : null,
    [primaryPeriod, query.data],
  );
  const comparisonCurve = useMemo(
    () =>
      comparisonPeriod
        ? findCurve(query.data, comparisonPeriod.spec)
        : null,
    [comparisonPeriod, query.data],
  );

  function handleRangeChange(next: CurveRangeId) {
    setRangeId(next);
    if (next === "all") setCompare(false);
  }

  const primaryLabel = primaryPeriod?.label ?? "Main period";
  const comparisonLabel = comparisonPeriod?.label ?? "Comparison";
  const primaryColor =
    kind === "power" ? "var(--chart-power)" : "var(--chart-pace)";
  const comparisonColor = "var(--chart-tsb)";

  let content: React.ReactNode;
  if (!today || !primaryPeriod || query.isPending) {
    content = <CurveResultsSkeleton />;
  } else if (query.isError) {
    content = (
      <SectionError
        title="Curves could not load"
        error={query.error}
        onRetry={() => void query.refetch()}
        isRetrying={query.isFetching}
      />
    );
  } else if (!primaryCurve && !comparisonCurve) {
    content = (
      <EmptyPanel
        icon={LineChartIcon}
        title={`No ${kind === "power" ? "power" : "pace"} curve data in this period`}
        body={
          kind === "power"
            ? "Power curves need rides with power data. Try a longer period, or check that your power meter syncs to intervals.icu."
            : "Pace curves need runs with distance data. Try a longer period, or check that your runs sync to intervals.icu."
        }
      >
        <a
          href="https://intervals.icu"
          target="_blank"
          rel="noopener noreferrer"
          className={buttonClassName({ variant: "outline", size: "sm" })}
        >
          Open intervals.icu
          <ArrowUpRight aria-hidden="true" className="size-4" />
        </a>
      </EmptyPanel>
    );
  } else {
    const chartData = buildCurveChartData(
      primaryCurve,
      comparisonCurve,
      kind,
      unitSystem,
    );
    const benchmarks = getCurveBenchmarks(
      primaryCurve,
      comparisonCurve,
      kind,
    );
    const summary = summarizeCurveChart(
      kind,
      primaryCurve,
      comparisonCurve,
      unitSystem,
    );
    const showComparison = comparisonCurve !== null;
    const paceUnit = unitSystem === "imperial" ? "mi" : "km";

    content = (
      <div>
        <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
          <div className="min-w-0">
            <h3 className="text-sm font-semibold text-on-surface">
              {kind === "power" ? "Power curve" : "Pace curve"}
            </h3>
            <p className="mt-0.5 max-w-2xl text-xs leading-relaxed text-muted">
              {kind === "power"
                ? "Best average power by duration, in watts."
                : `Best pace by distance, in min/${paceUnit}. Raw pace, not grade-adjusted.`}
            </p>
          </div>
          <ul
            aria-label="Chart legend"
            className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[0.68rem] text-muted"
          >
            {primaryCurve ? (
              <li className="inline-flex items-center gap-1.5">
                <span
                  aria-hidden="true"
                  className="h-0.5 w-4 rounded-full"
                  style={{ backgroundColor: primaryColor }}
                />
                {primaryLabel}
              </li>
            ) : null}
            {showComparison ? (
              <li className="inline-flex items-center gap-1.5">
                <span
                  aria-hidden="true"
                  className="h-0.5 w-4 border-t-2 border-dashed"
                  style={{ borderColor: comparisonColor }}
                />
                {comparisonLabel}
              </li>
            ) : null}
          </ul>
        </div>

        {!primaryCurve ? (
          <p role="status" className="mt-3 text-xs text-muted">
            No activities in the main period. The comparison period is shown.
          </p>
        ) : null}

        <div className="mt-3">
          <CurveChart
            kind={kind}
            data={chartData}
            primaryLabel={primaryLabel}
            comparisonLabel={comparisonLabel}
            unitSystem={unitSystem}
            showPrimary={primaryCurve !== null}
            showComparison={showComparison}
            ariaLabel={summary}
          />
          <p className="sr-only">{summary}</p>
        </div>

        {comparisonPeriod && compare && !comparisonCurve ? (
          <p role="status" className="mt-3 text-xs text-muted">
            No activities in the comparison period (
            {formatCurvePeriodRange(comparisonPeriod)}).
          </p>
        ) : null}

        {benchmarks.length > 0 ? (
          <div className="mt-5 border-t border-outline pt-4">
            <h3 className="text-sm font-semibold text-on-surface">
              Key efforts
            </h3>
            <p className="mt-0.5 text-xs leading-relaxed text-muted">
              Standard {kind === "power" ? "durations" : "distances"} from the
              main period
              {showComparison ? ", with change versus the comparison period" : ""}.
            </p>
            <div className="mt-3 overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <caption className="sr-only">
                  Key {kind === "power" ? "power" : "pace"} efforts
                </caption>
                <thead>
                  <tr className="border-b border-outline text-[0.62rem] uppercase tracking-[0.1em] text-muted">
                    <th scope="col" className="py-2 pr-2 font-semibold">
                      Effort
                    </th>
                    <th
                      scope="col"
                      className="py-2 pr-2 text-right font-semibold"
                    >
                      {primaryLabel}
                    </th>
                    {showComparison ? (
                      <>
                        <th
                          scope="col"
                          className="py-2 pr-2 text-right font-semibold"
                        >
                          {comparisonLabel}
                        </th>
                        <th
                          scope="col"
                          className="whitespace-nowrap py-2 text-right font-semibold"
                        >
                          Change
                        </th>
                      </>
                    ) : null}
                  </tr>
                </thead>
                <tbody>
                  {benchmarks.map((benchmark) => {
                    const delta = benchmark.deltaPercent;
                    return (
                      <tr
                        key={benchmark.id}
                        className="border-b border-outline/60 last:border-0"
                      >
                        <th
                          scope="row"
                          className="py-2.5 pr-2 font-medium text-on-surface"
                        >
                          {benchmark.label}
                        </th>
                        <td className="tnum py-2.5 pr-2 text-right font-semibold text-on-surface">
                          <BenchmarkValue
                            kind={kind}
                            benchmark={benchmark}
                            value={benchmark.value}
                            unitSystem={unitSystem}
                          />
                        </td>
                        {showComparison ? (
                          <>
                            <td className="tnum py-2.5 pr-2 text-right text-muted">
                              {benchmark.comparisonValue !== null ? (
                                <BenchmarkValue
                                  kind={kind}
                                  benchmark={benchmark}
                                  value={benchmark.comparisonValue}
                                  unitSystem={unitSystem}
                                />
                              ) : (
                                "—"
                              )}
                            </td>
                            <td
                              className={cn(
                                "tnum whitespace-nowrap py-2.5 text-right font-semibold",
                                delta !== null && delta > 0
                                  ? "text-secondary"
                                  : "text-muted",
                              )}
                            >
                              {formatDeltaPercent(delta) ?? "—"}
                            </td>
                          </>
                        ) : null}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            {showComparison ? (
              <p className="mt-2 text-[0.68rem] leading-relaxed text-muted">
                Change compares the main period with the comparison period.
                Positive means more power or faster pace.
              </p>
            ) : null}
          </div>
        ) : null}

        <p className="mt-4 text-[0.68rem] leading-relaxed text-muted">
          Curves come from intervals.icu best-effort data. Power curves use
          rides; pace curves use runs. Pace curves use elapsed time, so stops
          inside an effort count.
        </p>
      </div>
    );
  }

  return (
    <section
      aria-labelledby="curve-explorer-heading"
      className="rounded-[2rem] border border-outline bg-surface p-4 shadow-lift sm:p-6"
    >
      <div className="flex flex-col gap-4">
        <div>
          <p className="text-[0.68rem] font-semibold uppercase tracking-[0.14em] text-secondary">
            Curve explorer
          </p>
          <h2
            id="curve-explorer-heading"
            className="display-title mt-1 text-[1.35rem] text-on-surface"
          >
            Power and pace curves
          </h2>
          <p className="mt-1 max-w-2xl text-sm leading-relaxed text-muted">
            See your best power by duration or best pace by distance, and
            compare two periods.
          </p>
        </div>

        <div className="flex flex-wrap items-end gap-x-5 gap-y-3">
          <div>
            <span
              id="curve-kind-label"
              className="block text-[0.68rem] font-semibold uppercase tracking-[0.12em] text-muted"
            >
              Curve
            </span>
            <SegmentedControl
              className="mt-1.5"
              name="curve-kind"
              value={kind}
              options={CURVE_KIND_OPTIONS}
              onChange={setKind}
              labelledBy="curve-kind-label"
            />
          </div>
          <div>
            <span
              id="curve-range-label"
              className="block text-[0.68rem] font-semibold uppercase tracking-[0.12em] text-muted"
            >
              Period
            </span>
            <SegmentedControl
              className="mt-1.5"
              name="curve-range"
              value={rangeId}
              options={CURVE_RANGE_OPTIONS}
              onChange={handleRangeChange}
              labelledBy="curve-range-label"
            />
          </div>
          <label
            className={cn(
              "inline-flex min-h-9 cursor-pointer select-none items-center gap-2 text-sm font-medium text-on-surface",
              rangeId === "all" && "cursor-not-allowed opacity-60",
            )}
          >
            <input
              type="checkbox"
              checked={compare}
              disabled={rangeId === "all"}
              onChange={(event) => setCompare(event.target.checked)}
              className="size-4 accent-[var(--primary)]"
            />
            Compare previous period
          </label>
        </div>
      </div>

      <div className="mt-5 border-t border-outline pt-5">{content}</div>
    </section>
  );
}
