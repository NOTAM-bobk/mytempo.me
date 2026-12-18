"use client";

import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from "react";
import uPlot from "uplot";
import "uplot/dist/uPlot.min.css";
import { RotateCcw, X } from "lucide-react";
import {
  SegmentedControl,
  type SegmentedOption,
} from "@/components/ui/segmented-control";
import {
  buildDistanceAxis,
  seriesHasValues,
} from "@/lib/activity-analysis";
import {
  formatCadence,
  formatStreamSpeed,
} from "@/lib/activity-detail";
import type { ActivityStreams } from "@/lib/intervals/types";
import type { SportGroupId } from "@/lib/sports";
import {
  formatDistance,
  formatDuration,
  formatElevation,
  formatSpeed,
  formatTemperature,
  type UnitSystem,
} from "@/lib/units";

type XMode = "time" | "distance";
type PanelId =
  | "power"
  | "heartrate"
  | "speed"
  | "cadence"
  | "elevation"
  | "temp";

type ChartPanel = {
  id: PanelId;
  title: string;
  unit: string;
  colorVar: string;
  values: (number | null)[];
  formatAxis: (value: number) => string;
  formatReadout: (index: number) => string;
  scaleDir: 1 | -1;
  summary: string | null;
};

const numberFormat = new Intl.NumberFormat("en-US");
const METERS_PER_MILE = 1_609.344;
const FEET_PER_METER = 3.280_839_895;

function readCssVar(name: string): string {
  if (typeof window === "undefined") return "#6b8f8c";
  const value = getComputedStyle(document.documentElement)
    .getPropertyValue(name)
    .trim();
  return value || "#6b8f8c";
}

function formatPaceTick(seconds: number): string {
  const total = Math.max(0, Math.round(seconds));
  const minutes = Math.floor(total / 60);
  const secs = total % 60;
  return `${minutes}:${String(secs).padStart(2, "0")}`;
}

function formatElapsedTick(seconds: number, span: number): string {
  const total = Math.max(0, Math.round(seconds));
  if (span >= 3_600) {
    const hours = Math.floor(total / 3_600);
    const minutes = Math.floor((total % 3_600) / 60);
    return `${hours}:${String(minutes).padStart(2, "0")}`;
  }
  const minutes = Math.floor(total / 60);
  const secs = total % 60;
  return `${minutes}:${String(secs).padStart(2, "0")}`;
}

function formatDistanceTick(value: number, span: number): string {
  if (span < 2) return value.toFixed(2).replace(/\.?0+$/, "");
  if (span < 10) return value.toFixed(1).replace(/\.0$/, "");
  return String(Math.round(value));
}

function summarizeSeries(
  label: string,
  values: readonly (number | null)[],
  format: (value: number) => string,
): string | null {
  let min = Infinity;
  let max = -Infinity;
  let sum = 0;
  let count = 0;
  for (const value of values) {
    if (typeof value !== "number" || !Number.isFinite(value)) continue;
    min = Math.min(min, value);
    max = Math.max(max, value);
    sum += value;
    count += 1;
  }
  if (count === 0) return null;
  return `${label} ranges from ${format(min)} to ${format(max)}, average ${format(sum / count)}`;
}

function buildPanels(
  streams: ActivityStreams,
  group: SportGroupId,
  unitSystem: UnitSystem,
): ChartPanel[] {
  const panels: ChartPanel[] = [];
  const count = streams.time.length;

  if (seriesHasValues(streams.watts)) {
    const values = streams.watts.slice(0, count);
    panels.push({
      id: "power",
      title: "Power",
      unit: "W",
      colorVar: "--chart-power",
      values,
      formatAxis: (value) => String(Math.round(value)),
      formatReadout: (index) => {
        const value = streams.watts[index];
        return typeof value === "number" ? `${Math.round(value)} W` : "—";
      },
      scaleDir: 1,
      summary: summarizeSeries("Power", values, (value) => `${Math.round(value)} W`),
    });
  }

  if (seriesHasValues(streams.heartrate)) {
    const values = streams.heartrate.slice(0, count);
    panels.push({
      id: "heartrate",
      title: "Heart rate",
      unit: "bpm",
      colorVar: "--chart-hr",
      values,
      formatAxis: (value) => String(Math.round(value)),
      formatReadout: (index) => {
        const value = streams.heartrate[index];
        return typeof value === "number" ? `${Math.round(value)} bpm` : "—";
      },
      scaleDir: 1,
      summary: summarizeSeries(
        "Heart rate",
        values,
        (value) => `${Math.round(value)} bpm`,
      ),
    });
  }

  if (seriesHasValues(streams.speed)) {
    const isPace = group === "run" || group === "walk" || group === "swim";
    if (isPace) {
      const isSwim = group === "swim";
      const factor = isSwim
        ? unitSystem === "imperial"
          ? 100 / 109.361_33
          : 1
        : unitSystem === "imperial"
          ? METERS_PER_MILE / 1_000
          : 1;
      const values = streams.speed.slice(0, count).map((speed) => {
        if (typeof speed !== "number" || speed <= 0) return null;
        return (isSwim ? 100 / speed : 1_000 / speed) * factor;
      });
      const unit = isSwim
        ? unitSystem === "imperial"
          ? "min/100yd"
          : "min/100m"
        : unitSystem === "imperial"
          ? "min/mi"
          : "min/km";
      panels.push({
        id: "speed",
        title: "Pace",
        unit,
        colorVar: "--chart-pace",
        values,
        formatAxis: formatPaceTick,
        formatReadout: (index) =>
          formatStreamSpeed(streams.speed[index] ?? null, group, unitSystem) ??
          "—",
        scaleDir: -1,
        summary: summarizeSeries("Pace", values, formatPaceTick),
      });
    } else {
      const factor = unitSystem === "imperial" ? 1 / 1.609_344 : 1;
      const values = streams.speed.slice(0, count).map((speed) =>
        typeof speed === "number" ? speed * 3.6 * factor : null,
      );
      const unit = unitSystem === "imperial" ? "mph" : "km/h";
      panels.push({
        id: "speed",
        title: "Speed",
        unit,
        colorVar: "--chart-pace",
        values,
        formatAxis: (value) => String(Math.round(value)),
        formatReadout: (index) => {
          const speed = streams.speed[index];
          return typeof speed === "number"
            ? formatSpeed(speed, unitSystem)
            : "—";
        },
        scaleDir: 1,
        summary: summarizeSeries(
          "Speed",
          values,
          (value) => `${Math.round(value)} ${unit}`,
        ),
      });
    }
  }

  if (seriesHasValues(streams.cadence)) {
    const isStep = group === "run" || group === "walk";
    const values = streams.cadence.slice(0, count).map((cadence) =>
      typeof cadence === "number" ? (isStep ? cadence * 2 : cadence) : null,
    );
    const unit = isStep || group === "swim" ? "spm" : "rpm";
    panels.push({
      id: "cadence",
      title: "Cadence",
      unit,
      colorVar: "--chart-cadence",
      values,
      formatAxis: (value) => String(Math.round(value)),
      formatReadout: (index) =>
        formatCadence(streams.cadence[index] ?? null, group) ?? "—",
      scaleDir: 1,
      summary: summarizeSeries(
        "Cadence",
        values,
        (value) => `${Math.round(value)} ${unit}`,
      ),
    });
  }

  if (seriesHasValues(streams.altitude)) {
    const factor = unitSystem === "imperial" ? FEET_PER_METER : 1;
    const values = streams.altitude.slice(0, count).map((altitude) =>
      typeof altitude === "number" ? altitude * factor : null,
    );
    const unit = unitSystem === "imperial" ? "ft" : "m";
    panels.push({
      id: "elevation",
      title: "Elevation",
      unit,
      colorVar: "--chart-elevation",
      values,
      formatAxis: (value) => numberFormat.format(Math.round(value)),
      formatReadout: (index) => {
        const altitude = streams.altitude[index];
        return typeof altitude === "number"
          ? formatElevation(altitude, unitSystem)
          : "—";
      },
      scaleDir: 1,
      summary: summarizeSeries(
        "Elevation",
        values,
        (value) => `${numberFormat.format(Math.round(value))} ${unit}`,
      ),
    });
  }

  if (seriesHasValues(streams.temp)) {
    const values = streams.temp.slice(0, count).map((temp) =>
      typeof temp === "number"
        ? unitSystem === "imperial"
          ? temp * 1.8 + 32
          : temp
        : null,
    );
    const unit = unitSystem === "imperial" ? "°F" : "°C";
    panels.push({
      id: "temp",
      title: "Temperature",
      unit,
      colorVar: "--chart-temp",
      values,
      formatAxis: (value) => `${Math.round(value)}°`,
      formatReadout: (index) => {
        const temp = streams.temp[index];
        return typeof temp === "number"
          ? formatTemperature(temp, unitSystem)
          : "—";
      },
      scaleDir: 1,
      summary: summarizeSeries(
        "Temperature",
        values,
        (value) => `${Math.round(value)}${unit}`,
      ),
    });
  }

  return panels;
}

export function ActivityChart({
  streams,
  group,
  unitSystem,
  syncKey,
  cursorIndex,
  onCursorIndexChange,
  highlightRange,
  highlightLabel,
  onClearHighlight,
}: {
  streams: ActivityStreams;
  group: SportGroupId;
  unitSystem: UnitSystem;
  syncKey: string;
  cursorIndex: number | null;
  onCursorIndexChange: (index: number | null) => void;
  highlightRange: [number, number] | null;
  highlightLabel?: string | null;
  onClearHighlight?: () => void;
}) {
  const [xMode, setXMode] = useState<XMode>("time");
  const summaryId = useId();
  const xAxisLabelId = useId();

  const distanceAxis = useMemo(() => buildDistanceAxis(streams), [streams]);
  const xDistance = useMemo(
    () =>
      distanceAxis
        ? distanceAxis.map((meters) =>
            unitSystem === "imperial" ? meters / METERS_PER_MILE : meters / 1_000,
          )
        : null,
    [distanceAxis, unitSystem],
  );
  const effectiveMode: XMode =
    xMode === "distance" && xDistance ? "distance" : "time";
  const xValues = useMemo(
    () =>
      effectiveMode === "distance" && xDistance ? xDistance : streams.time,
    [effectiveMode, streams.time, xDistance],
  );
  const panels = useMemo(
    () => buildPanels(streams, group, unitSystem),
    [group, streams, unitSystem],
  );

  const fullMin = xValues[0] ?? 0;
  const fullMax = xValues[xValues.length - 1] ?? 1;
  const hasEnoughData = xValues.length >= 2;

  const zoomKey = `${effectiveMode}|${unitSystem}`;
  const [zoomState, setZoomState] = useState<{
    key: string;
    range: { min: number; max: number } | null;
  }>({ key: zoomKey, range: null });
  const zoom = zoomState.key === zoomKey ? zoomState.range : null;

  const containerRef = useRef<HTMLDivElement>(null);
  const panelElsRef = useRef<Array<HTMLDivElement | null>>([]);
  const chartsRef = useRef<uPlot[]>([]);
  const zoomRef = useRef<{ min: number; max: number } | null>(null);
  const applyingRef = useRef(false);
  const highlightRef = useRef<{ range: [number, number] | null }>({
    range: null,
  });

  const highlightFrom = highlightRange ? highlightRange[0] : null;
  const highlightTo = highlightRange ? highlightRange[1] : null;

  const applyZoom = useCallback(
    (range: { min: number; max: number } | null, source?: uPlot) => {
      const minFull = fullMin;
      const maxFull = fullMax;
      const fullSpan = maxFull - minFull;
      if (!(fullSpan > 0)) return;

      let next: { min: number; max: number } | null = null;
      if (range) {
        let min = Math.max(minFull, Math.min(maxFull, range.min));
        let max = Math.max(minFull, Math.min(maxFull, range.max));
        if (max < min) {
          const swap = min;
          min = max;
          max = swap;
        }
        const minSpan = Math.max(fullSpan * 0.005, 1e-6);
        if (max - min < minSpan) {
          const center = (min + max) / 2;
          min = center - minSpan / 2;
          max = center + minSpan / 2;
          if (min < minFull) {
            min = minFull;
            max = minFull + minSpan;
          }
          if (max > maxFull) {
            max = maxFull;
            min = maxFull - minSpan;
          }
        }
        next = max - min >= fullSpan * 0.999 ? null : { min, max };
      }

      zoomRef.current = next;
      setZoomState({ key: zoomKey, range: next });
      applyingRef.current = true;
      for (const chart of chartsRef.current) {
        if (chart === source && next) continue;
        if (next) chart.setScale("x", { min: next.min, max: next.max });
        else chart.setScale("x", { min: minFull, max: maxFull });
      }
      applyingRef.current = false;
    },
    [fullMax, fullMin, zoomKey],
  );

  const handleScaleChange = useCallback(
    (chart: uPlot) => {
      if (applyingRef.current) return;
      const scale = chart.scales.x;
      if (!scale || scale.min == null || scale.max == null) return;
      const current = zoomRef.current ?? { min: fullMin, max: fullMax };
      const epsilon = Math.max((fullMax - fullMin) * 1e-6, 1e-9);
      if (
        Math.abs(scale.min - current.min) <= epsilon &&
        Math.abs(scale.max - current.max) <= epsilon
      ) {
        return;
      }
      applyZoom({ min: scale.min, max: scale.max }, chart);
    },
    [applyZoom, fullMax, fullMin],
  );

  const moveCursorToIndex = useCallback(
    (index: number) => {
      if (xValues.length === 0) return;
      const clamped = Math.max(0, Math.min(xValues.length - 1, index));
      const xValue = xValues[clamped]!;
      for (const chart of chartsRef.current) {
        const plotWidth = chart.over.clientWidth || chart.width;
        const left = Math.max(
          0,
          Math.min(plotWidth, chart.valToPos(xValue, "x", false)),
        );
        chart.setCursor({ left, top: 0 }, true);
      }
    },
    [xValues],
  );

  useEffect(() => {
    const container = containerRef.current;
    if (!container || !hasEnoughData) return;

    zoomRef.current = null;
    const width = Math.max(280, Math.floor(container.clientWidth || 640));
    const height = width < 640 ? 112 : 132;
    const span = Math.max(fullMax - fullMin, 1e-6);
    const charts: uPlot[] = [];
    const cleanups: Array<() => void> = [];

    const setCursorAtValue = (xValue: number) => {
      for (const targetChart of charts) {
        const plotWidth = targetChart.over.clientWidth || targetChart.width;
        const left = Math.max(
          0,
          Math.min(plotWidth, targetChart.valToPos(xValue, "x", false)),
        );
        targetChart.setCursor({ left, top: 0 }, true);
      }
    };

    const xAxisValues = (_self: uPlot, splits: number[]) =>
      splits.map((value) =>
        effectiveMode === "distance"
          ? formatDistanceTick(value, span)
          : formatElapsedTick(value, span),
      );

    const drawHighlight = (chart: uPlot) => {
      const range = highlightRef.current.range;
      if (!range) return;
      const from = Math.max(0, Math.min(xValues.length - 1, range[0]));
      const to = Math.max(0, Math.min(xValues.length - 1, range[1]));
      const startValue = xValues[Math.min(from, to)]!;
      const endValue = xValues[Math.max(from, to)]!;
      const x0 = chart.valToPos(startValue, "x", true);
      const x1 = chart.valToPos(endValue, "x", true);
      const left = Math.min(x0, x1);
      const right = Math.max(x0, x1);
      const { left: boxLeft, top: boxTop, width: boxWidth, height: boxHeight } =
        chart.bbox;
      const ctx = chart.ctx;
      ctx.save();
      ctx.beginPath();
      ctx.rect(boxLeft, boxTop, boxWidth, boxHeight);
      ctx.clip();
      ctx.fillStyle = readCssVar("--chart-highlight");
      ctx.fillRect(left, boxTop, Math.max(2, right - left), boxHeight);
      ctx.strokeStyle = readCssVar("--chart-highlight-strong");
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(left, boxTop);
      ctx.lineTo(left, boxTop + boxHeight);
      ctx.moveTo(right, boxTop);
      ctx.lineTo(right, boxTop + boxHeight);
      ctx.stroke();
      ctx.restore();
    };

    panels.forEach((panel, index) => {
      const target = panelElsRef.current[index];
      if (!target) return;
      const isLast = index === panels.length - 1;
      const options: uPlot.Options = {
        width,
        height,
        padding: [8, 12, 0, 0],
        legend: { show: false },
        cursor: {
          x: true,
          y: false,
          sync: { key: syncKey },
          drag: { x: true, y: false, setScale: true },
          points: { size: 6 },
        },
        scales: {
          x: { time: false },
          y: { dir: panel.scaleDir },
        },
        axes: [
          {
            show: isLast,
            scale: "x",
            side: 2,
            size: isLast ? 30 : 0,
            gap: 6,
            stroke: () => readCssVar("--chart-axis"),
            grid: {
              show: true,
              stroke: () => readCssVar("--chart-grid"),
              width: 1,
            },
            ticks: {
              show: isLast,
              stroke: () => readCssVar("--chart-grid"),
              width: 1,
              size: 4,
            },
            font: "500 11px 'Onest Variable', sans-serif",
            values: isLast ? xAxisValues : [],
          },
          {
            scale: "y",
            side: 3,
            size: 46,
            gap: 6,
            stroke: () => readCssVar("--chart-axis"),
            grid: {
              show: true,
              stroke: () => readCssVar("--chart-grid"),
              width: 1,
            },
            ticks: {
              show: true,
              stroke: () => readCssVar("--chart-grid"),
              width: 1,
              size: 4,
            },
            font: "500 11px 'Onest Variable', sans-serif",
            values: (_self, splits) =>
              splits.map((value) => panel.formatAxis(value)),
          },
        ],
        series: [
          { label: "x" },
          {
            label: panel.title,
            stroke: () => readCssVar(panel.colorVar),
            width: 2,
            points: { show: false },
            spanGaps: false,
          },
        ],
        hooks: {
          setCursor: [
            (chart) => {
              const idx = chart.cursor.idx;
              onCursorIndexChange(typeof idx === "number" ? idx : null);
            },
          ],
          setScale: [
            (chart, key) => {
              if (key === "x") handleScaleChange(chart);
            },
          ],
          draw: [(chart) => drawHighlight(chart)],
        },
      };

      const chart = new uPlot(
        options,
        [xValues, panel.values] as uPlot.AlignedData,
        target,
      );
      charts.push(chart);

      const over = chart.over;
      let pinch: {
        distance: number;
        range: { min: number; max: number };
        anchorX: number;
      } | null = null;

      const onWheel = (event: WheelEvent) => {
        if (event.deltaY === 0) return;
        event.preventDefault();
        const rect = over.getBoundingClientRect();
        const left = Math.max(
          0,
          Math.min(rect.width, event.clientX - rect.left),
        );
        const xValue = chart.posToVal(left, "x");
        const current = zoomRef.current ?? { min: fullMin, max: fullMax };
        const currentSpan = current.max - current.min;
        if (!(currentSpan > 0)) return;
        const factor = Math.exp(event.deltaY * 0.0015);
        const nextSpan = currentSpan * factor;
        const ratio = (xValue - current.min) / currentSpan;
        applyZoom({
          min: xValue - ratio * nextSpan,
          max: xValue + (1 - ratio) * nextSpan,
        });
      };

      const touchDistance = (touches: TouchList) => {
        const first = touches[0];
        const second = touches[1];
        if (!first || !second) return 1;
        return Math.max(
          1,
          Math.hypot(
            first.clientX - second.clientX,
            first.clientY - second.clientY,
          ),
        );
      };

      const onTouchStart = (event: TouchEvent) => {
        if (event.touches.length === 2) {
          const rect = over.getBoundingClientRect();
          const first = event.touches[0]!;
          const second = event.touches[1]!;
          const midX = (first.clientX + second.clientX) / 2 - rect.left;
          const anchorX = chart.posToVal(
            Math.max(0, Math.min(rect.width, midX)),
            "x",
          );
          pinch = {
            distance: touchDistance(event.touches),
            range: zoomRef.current ?? { min: fullMin, max: fullMax },
            anchorX,
          };
          event.preventDefault();
        } else if (event.touches.length === 1) {
          pinch = null;
          const touch = event.touches[0]!;
          const rect = over.getBoundingClientRect();
          const left = Math.max(
            0,
            Math.min(rect.width, touch.clientX - rect.left),
          );
          setCursorAtValue(chart.posToVal(left, "x"));
        }
      };

      const onTouchMove = (event: TouchEvent) => {
        if (event.touches.length === 2 && pinch) {
          event.preventDefault();
          const nextDistance = touchDistance(event.touches);
          const scale = pinch.distance / nextDistance;
          const spanValue =
            (pinch.range.max - pinch.range.min) * scale;
          const ratio =
            (pinch.anchorX - pinch.range.min) /
            (pinch.range.max - pinch.range.min);
          applyZoom({
            min: pinch.anchorX - ratio * spanValue,
            max: pinch.anchorX + (1 - ratio) * spanValue,
          });
        } else if (event.touches.length === 1 && !pinch) {
          const touch = event.touches[0]!;
          const rect = over.getBoundingClientRect();
          const left = Math.max(
            0,
            Math.min(rect.width, touch.clientX - rect.left),
          );
          setCursorAtValue(chart.posToVal(left, "x"));
        }
      };

      const onTouchEnd = (event: TouchEvent) => {
        if (event.touches.length < 2) pinch = null;
      };

      over.addEventListener("wheel", onWheel, { passive: false });
      over.addEventListener("touchstart", onTouchStart, { passive: false });
      over.addEventListener("touchmove", onTouchMove, { passive: false });
      over.addEventListener("touchend", onTouchEnd);
      over.addEventListener("touchcancel", onTouchEnd);
      cleanups.push(() => {
        over.removeEventListener("wheel", onWheel);
        over.removeEventListener("touchstart", onTouchStart);
        over.removeEventListener("touchmove", onTouchMove);
        over.removeEventListener("touchend", onTouchEnd);
        over.removeEventListener("touchcancel", onTouchEnd);
      });
    });

    chartsRef.current = charts;

    let lastWidth = width;
    let lastHeight = height;
    const resizeObserver = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) return;
      const nextWidth = Math.max(
        280,
        Math.floor(entry.contentRect.width || width),
      );
      const nextHeight = nextWidth < 640 ? 112 : 132;
      if (nextWidth === lastWidth && nextHeight === lastHeight) return;
      lastWidth = nextWidth;
      lastHeight = nextHeight;
      for (const chart of chartsRef.current) {
        chart.setSize({ width: nextWidth, height: nextHeight });
      }
    });
    resizeObserver.observe(container);
    cleanups.push(() => resizeObserver.disconnect());

    const themeObserver = new MutationObserver(() => {
      for (const chart of chartsRef.current) chart.redraw(true);
    });
    themeObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-theme"],
    });
    cleanups.push(() => themeObserver.disconnect());

    return () => {
      for (const cleanup of cleanups) cleanup();
      chartsRef.current = [];
      for (const chart of charts) chart.destroy();
    };
  }, [
    applyZoom,
    effectiveMode,
    fullMax,
    fullMin,
    handleScaleChange,
    hasEnoughData,
    onCursorIndexChange,
    panels,
    syncKey,
    xValues,
  ]);

  useEffect(() => {
    highlightRef.current = {
      range:
        highlightFrom !== null && highlightTo !== null
          ? [highlightFrom, highlightTo]
          : null,
    };
    const charts = chartsRef.current.filter(
      (chart) =>
        chart.scales.x?.min != null && chart.scales.x?.max != null,
    );
    if (charts.length === 0) return;
    for (const chart of charts) chart.redraw();
    if (highlightFrom !== null && highlightTo !== null) {
      const index = Math.max(
        0,
        Math.min(xValues.length - 1, Math.min(highlightFrom, highlightTo)),
      );
      const xValue = xValues[index]!;
      for (const chart of charts) {
        const plotWidth = chart.over.clientWidth || chart.width;
        const left = Math.max(
          0,
          Math.min(plotWidth, chart.valToPos(xValue, "x", false)),
        );
        chart.setCursor({ left, top: 0 }, true);
      }
    }
  }, [highlightFrom, highlightTo, xValues]);

  const activeIndex =
    cursorIndex !== null &&
    cursorIndex >= 0 &&
    cursorIndex < streams.time.length
      ? cursorIndex
      : null;
  const readoutTime =
    activeIndex !== null ? formatDuration(streams.time[activeIndex]) : null;
  const readoutDistance =
    activeIndex !== null && distanceAxis
      ? formatDistance(distanceAxis[activeIndex] ?? null, unitSystem)
      : null;

  const modeOptions: readonly SegmentedOption<XMode>[] = xDistance
    ? [
        { value: "time", label: "Time" },
        { value: "distance", label: "Distance" },
      ]
    : [{ value: "time", label: "Time" }];

  function changeMode(next: XMode) {
    if (next === xMode) return;
    setXMode(next);
    onCursorIndexChange(null);
  }

  function handleKeyDown(event: React.KeyboardEvent<HTMLDivElement>) {
    if (
      event.key !== "ArrowLeft" &&
      event.key !== "ArrowRight" &&
      event.key !== "Home" &&
      event.key !== "End"
    ) {
      return;
    }
    event.preventDefault();
    const count = xValues.length;
    if (count === 0) return;
    const base =
      cursorIndex ?? (event.key === "ArrowLeft" ? 1 : 0);
    const next =
      event.key === "Home"
        ? 0
        : event.key === "End"
          ? count - 1
          : event.key === "ArrowLeft"
            ? base - 1
            : base + 1;
    moveCursorToIndex(next);
  }

  if (!hasEnoughData) {
    return (
      <div className="rounded-2xl border border-dashed border-outline px-4 py-6 text-sm text-muted">
        Not enough stream data to draw charts for this activity.
      </div>
    );
  }

  if (panels.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-outline px-4 py-6 text-sm text-muted">
        No chartable stream metrics were recorded for this activity.
      </div>
    );
  }

  const summaryText = panels
    .map((panel) => panel.summary)
    .filter(Boolean)
    .join(". ");

  return (
    <div ref={containerRef} className="activity-chart">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          {xDistance ? (
            <div className="flex items-center gap-2">
              <span
                id={xAxisLabelId}
                className="text-[0.68rem] font-semibold uppercase tracking-[0.12em] text-muted"
              >
                X axis
              </span>
              <SegmentedControl
                name="activityXAxis"
                value={effectiveMode}
                options={modeOptions}
                onChange={changeMode}
                labelledBy={xAxisLabelId}
              />
            </div>
          ) : null}
          {highlightLabel && onClearHighlight ? (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-primary-container py-1 pl-3 pr-1.5 text-xs font-semibold text-on-primary-container">
              Highlighting {highlightLabel}
              <button
                type="button"
                onClick={onClearHighlight}
                aria-label="Clear interval highlight"
                className="grid size-6 place-items-center rounded-full transition-colors hover:bg-primary/15"
              >
                <X aria-hidden="true" className="size-3.5" />
              </button>
            </span>
          ) : null}
        </div>
        <button
          type="button"
          onClick={() => applyZoom(null)}
          disabled={!zoom}
          className="inline-flex h-9 items-center gap-1.5 rounded-full border border-outline px-3.5 text-xs font-semibold text-on-surface transition-colors hover:bg-surface-container disabled:pointer-events-none disabled:opacity-45"
        >
          <RotateCcw aria-hidden="true" className="size-3.5" />
          Reset zoom
        </button>
      </div>

      <p className="mt-2 text-xs leading-relaxed text-muted">
        Scroll or pinch to zoom. Drag across a chart to select a range. Use
        left and right arrow keys to step through values.
      </p>

      <div
        role="status"
        aria-live="polite"
        aria-label="Values at cursor"
        className="sticky top-16 z-20 mt-3 flex flex-wrap items-center gap-x-5 gap-y-2 rounded-2xl border border-outline/70 bg-surface/95 px-4 py-3 shadow-sm backdrop-blur-md md:top-4"
      >
        {activeIndex !== null ? (
          <>
            <span className="inline-flex items-baseline gap-1.5">
              <span className="text-[0.65rem] font-semibold uppercase tracking-[0.1em] text-muted">
                Time
              </span>
              <span className="tnum text-sm font-semibold text-on-surface">
                {readoutTime}
              </span>
            </span>
            {readoutDistance ? (
              <span className="inline-flex items-baseline gap-1.5">
                <span className="text-[0.65rem] font-semibold uppercase tracking-[0.1em] text-muted">
                  Distance
                </span>
                <span className="tnum text-sm font-semibold text-on-surface">
                  {readoutDistance}
                </span>
              </span>
            ) : null}
            {panels.map((panel) => (
              <span
                key={panel.id}
                className="inline-flex items-baseline gap-1.5"
              >
                <span
                  aria-hidden="true"
                  className="chart-dot size-2 self-center rounded-full"
                  data-series={panel.id}
                />
                <span className="text-[0.65rem] font-semibold uppercase tracking-[0.1em] text-muted">
                  {panel.title}
                </span>
                <span className="tnum text-sm font-semibold text-on-surface">
                  {panel.formatReadout(activeIndex)}
                </span>
              </span>
            ))}
          </>
        ) : (
          <p className="text-sm text-muted">
            Hover, tap, or focus the charts and use the arrow keys to inspect
            values at a point.
          </p>
        )}
      </div>

      <p id={summaryId} className="sr-only">
        {summaryText ? `${summaryText}. ` : ""}
        Use left and right arrow keys to move the cursor. Scroll or pinch to
        zoom the time axis.
      </p>

      <div
        role="group"
        tabIndex={0}
        aria-label="Activity stream charts"
        aria-describedby={summaryId}
        onKeyDown={handleKeyDown}
        className="mt-4 space-y-4 rounded-2xl outline-none focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[var(--primary)]"
      >
        {panels.map((panel, index) => (
          <div key={panel.id}>
            <div className="mb-1 flex items-center justify-between gap-2 px-1">
              <div className="flex items-center gap-2">
                <span
                  aria-hidden="true"
                  className="chart-dot size-2.5 rounded-full"
                  data-series={panel.id}
                />
                <span className="text-xs font-semibold text-on-surface">
                  {panel.title}
                </span>
              </div>
              <span className="text-[0.65rem] font-semibold uppercase tracking-[0.1em] text-muted">
                {panel.unit}
              </span>
            </div>
            <div
              ref={(element) => {
                panelElsRef.current[index] = element;
              }}
              className="w-full"
            />
          </div>
        ))}
      </div>
    </div>
  );
}
