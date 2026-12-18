"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import uPlot from "uplot";
import { RotateCcw, ZoomIn, ZoomOut } from "lucide-react";
import { SegmentedControl } from "@/components/ui/segmented-control";
import type {
  ActivityInterval,
  ActivityStreamType,
  SanitizedActivityStream,
} from "@/lib/intervals/types";
import type { SportGroupId } from "@/lib/sports";
import {
  formatDistanceShort,
  formatDuration,
  formatElevation,
  formatPace,
  formatSpeed,
  formatSwimPace,
  formatTemperature,
  type UnitSystem,
} from "@/lib/units";

type XAxisMode = "time" | "distance" | "index";

type ChartDef = {
  id: string;
  title: string;
  colorVar: string;
  values: (number | null)[];
  invert: boolean;
  format: (value: number) => string;
};

type HoverState = {
  idx: number;
  left: number;
  top: number;
};

const CHART_HEIGHT = 164;
const SYNC_KEY = "activity-streams";

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function cadenceUnitFor(group: SportGroupId): string {
  if (group === "run" || group === "walk") return "spm";
  if (group === "swim") return "strokes/min";
  return "rpm";
}

function buildChartDefs(
  byType: Map<ActivityStreamType, SanitizedActivityStream>,
  sportGroup: SportGroupId,
  unitSystem: UnitSystem,
): ChartDef[] {
  const defs: ChartDef[] = [];

  const watts = byType.get("watts");
  if (watts) {
    defs.push({
      id: "power",
      title: "Power",
      colorVar: "--chart-power",
      values: watts.data,
      invert: false,
      format: (value) => `${Math.round(value)} W`,
    });
  }

  const heartrate = byType.get("heartrate");
  if (heartrate) {
    defs.push({
      id: "heartrate",
      title: "Heart rate",
      colorVar: "--chart-heartrate",
      values: heartrate.data,
      invert: false,
      format: (value) => `${Math.round(value)} bpm`,
    });
  }

  const speed = byType.get("velocity_smooth");
  if (speed) {
    if (sportGroup === "run" || sportGroup === "walk") {
      defs.push({
        id: "pace",
        title: "Pace",
        colorVar: "--chart-pace",
        values: speed.data.map((value) =>
          value !== null && value > 0.3 ? 1000 / value : null,
        ),
        invert: true,
        format: (value) => formatPace(value, unitSystem),
      });
    } else if (sportGroup === "swim") {
      defs.push({
        id: "pace",
        title: "Pace",
        colorVar: "--chart-pace",
        values: speed.data.map((value) =>
          value !== null && value > 0.05 ? 100 / value : null,
        ),
        invert: true,
        format: (value) => formatSwimPace(value, unitSystem),
      });
    } else {
      defs.push({
        id: "speed",
        title: "Speed",
        colorVar: "--chart-pace",
        values: speed.data,
        invert: false,
        format: (value) => formatSpeed(value, unitSystem),
      });
    }
  }

  const cadence = byType.get("cadence");
  if (cadence) {
    const unit = cadenceUnitFor(sportGroup);
    defs.push({
      id: "cadence",
      title: "Cadence",
      colorVar: "--chart-cadence",
      values: cadence.data,
      invert: false,
      format: (value) => `${Math.round(value)} ${unit}`,
    });
  }

  const altitude = byType.get("altitude");
  if (altitude) {
    defs.push({
      id: "altitude",
      title: "Elevation",
      colorVar: "--chart-elevation",
      values: altitude.data,
      invert: false,
      format: (value) => formatElevation(value, unitSystem),
    });
  }

  const temp = byType.get("temp");
  if (temp) {
    defs.push({
      id: "temperature",
      title: "Temperature",
      colorVar: "--chart-temperature",
      values: temp.data,
      invert: false,
      format: (value) => formatTemperature(value, unitSystem),
    });
  }

  return defs;
}

function summarizeChart(
  def: ChartDef,
  modeLabel: string,
  unitSystem: UnitSystem,
): string {
  let count = 0;
  let sum = 0;
  let min = Infinity;
  let max = -Infinity;
  for (const value of def.values) {
    if (value === null || !Number.isFinite(value)) continue;
    count += 1;
    sum += value;
    if (value < min) min = value;
    if (value > max) max = value;
  }
  if (count === 0) return `${def.title} chart with no recorded values.`;
  void unitSystem;
  return `${def.title} over ${modeLabel.toLowerCase()}: average ${def.format(
    sum / count,
  )}, range ${def.format(min)} to ${def.format(max)}.`;
}

export function ActivityCharts({
  streams,
  indices,
  length,
  sportGroup,
  unitSystem,
  selectedInterval,
  onHoverIndex,
}: {
  streams: SanitizedActivityStream[];
  indices: number[];
  length: number;
  sportGroup: SportGroupId;
  unitSystem: UnitSystem;
  selectedInterval: ActivityInterval | null;
  onHoverIndex: (originalIndex: number | null) => void;
}) {
  const byType = useMemo(() => {
    const map = new Map<ActivityStreamType, SanitizedActivityStream>();
    for (const stream of streams) map.set(stream.type, stream);
    return map;
  }, [streams]);

  const charts = useMemo(
    () => buildChartDefs(byType, sportGroup, unitSystem),
    [byType, sportGroup, unitSystem],
  );

  const xOptions = useMemo(() => {
    const options: { value: XAxisMode; label: string }[] = [];
    if (byType.has("time")) options.push({ value: "time", label: "Time" });
    if (byType.has("distance")) {
      options.push({ value: "distance", label: "Distance" });
    }
    if (options.length === 0) {
      options.push({ value: "index", label: "Sample" });
    }
    return options;
  }, [byType]);

  const [xModeState, setXModeState] = useState<XAxisMode>("time");
  const mode: XAxisMode = xOptions.some((option) => option.value === xModeState)
    ? xModeState
    : (xOptions[0]?.value ?? "index");
  const modeLabel =
    xOptions.find((option) => option.value === mode)?.label ?? "Sample";

  const xValues = useMemo<number[]>(() => {
    const source =
      mode === "time"
        ? byType.get("time")?.data
        : mode === "distance"
          ? byType.get("distance")?.data
          : null;
    const out: number[] = [];
    let previous = -Infinity;
    for (let position = 0; position < indices.length; position += 1) {
      let value = source ? (source[position] ?? null) : position;
      if (value === null || !Number.isFinite(value)) {
        value = Number.isFinite(previous) ? previous : 0;
      }
      if (mode === "distance" && value < 0) value = 0;
      if (value <= previous) value = previous + 0.001;
      out.push(value);
      previous = value;
    }
    return out;
  }, [byType, indices, mode]);

  const formatX = useCallback(
    (value: number): string => {
      if (mode === "time") return formatDuration(value);
      if (mode === "distance") return formatDistanceShort(value, unitSystem);
      return String(Math.round(value));
    },
    [mode, unitSystem],
  );

  const summaries = useMemo(
    () => charts.map((def) => summarizeChart(def, modeLabel, unitSystem)),
    [charts, modeLabel, unitSystem],
  );

  // Highlight range for the selected interval, in x-axis units.
  const highlightRange = useMemo<{ from: number; to: number } | null>(() => {
    if (!selectedInterval || xValues.length === 0) return null;
    const { startIndex, endIndex } = selectedInterval;
    if (
      startIndex !== null &&
      endIndex !== null &&
      endIndex >= startIndex &&
      indices.length > 0
    ) {
      let fromPos = -1;
      let toPos = -1;
      for (let position = 0; position < indices.length; position += 1) {
        const original = indices[position];
        if (original === undefined) continue;
        if (original >= startIndex && fromPos === -1) fromPos = position;
        if (original <= endIndex) toPos = position;
        else if (original > endIndex) break;
      }
      if (fromPos !== -1 && toPos >= fromPos) {
        const from = xValues[fromPos];
        const to = xValues[toPos];
        if (from !== undefined && to !== undefined) {
          return { from, to: to > from ? to : from + (xValues[1] ?? from + 1) - (xValues[0] ?? from) };
        }
      }
    }
    return null;
  }, [selectedInterval, indices, xValues]);

  const wrapperRefs = useRef<(HTMLDivElement | null)[]>([]);
  const containerRef = useRef<HTMLDivElement>(null);
  const plotsRef = useRef<uPlot[]>([]);
  const fullRangeRef = useRef<{ min: number; max: number } | null>(null);
  const syncingRef = useRef(false);
  const highlightRef = useRef<{ from: number; to: number } | null>(null);
  const indicesRef = useRef(indices);
  const onHoverIndexRef = useRef(onHoverIndex);

  useEffect(() => {
    indicesRef.current = indices;
  }, [indices]);

  useEffect(() => {
    onHoverIndexRef.current = onHoverIndex;
  }, [onHoverIndex]);

  const [containerWidth, setContainerWidth] = useState(0);
  const [themeVersion, setThemeVersion] = useState(0);
  const instanceKey = `${charts.map((def) => def.id).join(",")}|${xValues.length}|${containerWidth}|${themeVersion}|${mode}`;
  const instanceKeyRef = useRef(instanceKey);
  const [zoomedState, setZoomedState] = useState<{
    key: string;
    zoomed: boolean;
  } | null>(null);
  const [hoverState, setHoverState] = useState<{
    key: string;
    hover: HoverState;
  } | null>(null);
  const zoomed =
    zoomedState && zoomedState.key === instanceKey ? zoomedState.zoomed : false;
  const hover =
    hoverState && hoverState.key === instanceKey ? hoverState.hover : null;

  useEffect(() => {
    const element = containerRef.current;
    if (!element) return;
    const update = () => setContainerWidth(Math.floor(element.clientWidth));
    update();
    const observer = new ResizeObserver(update);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const observer = new MutationObserver(() =>
      setThemeVersion((current) => current + 1),
    );
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-theme"],
    });
    return () => observer.disconnect();
  }, []);

  // Keep the highlight ref current and redraw when the selection changes.
  useEffect(() => {
    highlightRef.current = highlightRange;
    for (const plot of plotsRef.current) plot.redraw();
  }, [highlightRange]);

  const applyRange = useCallback((min: number, max: number) => {
    const full = fullRangeRef.current;
    if (!full) return;
    const nextMin = Math.max(full.min, min);
    const nextMax = Math.min(full.max, max);
    if (!(nextMax > nextMin)) return;
    const plots = plotsRef.current;
    if (plots.length === 0) return;
    syncingRef.current = true;
    for (const plot of plots) plot.setScale("x", { min: nextMin, max: nextMax });
    syncingRef.current = false;
    setZoomedState({
      key: instanceKeyRef.current,
      zoomed: !(nextMin <= full.min + 1e-6 && nextMax >= full.max - 1e-6),
    });
  }, []);

  const zoomBy = useCallback(
    (factor: number, anchorFraction: number) => {
      const plot = plotsRef.current[0];
      const full = fullRangeRef.current;
      if (!plot || !full) return;
      const currentMin = plot.scales.x?.min;
      const currentMax = plot.scales.x?.max;
      const min = typeof currentMin === "number" ? currentMin : full.min;
      const max = typeof currentMax === "number" ? currentMax : full.max;
      const span = max - min;
      if (!(span > 0)) return;
      const fullSpan = full.max - full.min;
      const nextSpan = Math.max(fullSpan / 200, span * factor);
      if (nextSpan >= fullSpan) {
        applyRange(full.min, full.max);
        return;
      }
      const fraction = clamp(anchorFraction, 0, 1);
      const anchor = min + span * fraction;
      let nextMin = anchor - nextSpan * fraction;
      let nextMax = nextMin + nextSpan;
      if (nextMin < full.min) {
        nextMin = full.min;
        nextMax = nextMin + nextSpan;
      }
      if (nextMax > full.max) {
        nextMax = full.max;
        nextMin = Math.max(full.min, nextMax - nextSpan);
      }
      applyRange(nextMin, nextMax);
    },
    [applyRange],
  );

  const resetZoom = useCallback(() => {
    const full = fullRangeRef.current;
    if (full) applyRange(full.min, full.max);
  }, [applyRange]);

  // Wheel (Ctrl or Cmd) and two-finger pinch zoom on the chart stack.
  useEffect(() => {
    const element = containerRef.current;
    if (!element) return;

    const onWheel = (event: WheelEvent) => {
      if (!(event.ctrlKey || event.metaKey)) return;
      event.preventDefault();
      const rect = element.getBoundingClientRect();
      if (rect.width <= 0) return;
      const fraction = (event.clientX - rect.left) / rect.width;
      zoomBy(event.deltaY > 0 ? 1.3 : 0.77, fraction);
    };

    let pinch: {
      distance: number;
      centerFraction: number;
      startSpan: number;
      startMin: number;
    } | null = null;

    const onTouchStart = (event: TouchEvent) => {
      if (event.touches.length !== 2) {
        pinch = null;
        return;
      }
      const first = event.touches.item(0);
      const second = event.touches.item(1);
      const plot = plotsRef.current[0];
      if (!first || !second || !plot) return;
      const min = plot.scales.x?.min;
      const max = plot.scales.x?.max;
      if (typeof min !== "number" || typeof max !== "number") return;
      const distance = Math.hypot(
        first.clientX - second.clientX,
        first.clientY - second.clientY,
      );
      const rect = element.getBoundingClientRect();
      if (distance <= 0 || rect.width <= 0) return;
      pinch = {
        distance,
        centerFraction: clamp(
          (first.clientX + second.clientX) / 2 / rect.width -
            rect.left / rect.width,
          0,
          1,
        ),
        startSpan: max - min,
        startMin: min,
      };
    };

    const onTouchMove = (event: TouchEvent) => {
      if (!pinch || event.touches.length !== 2) return;
      const first = event.touches.item(0);
      const second = event.touches.item(1);
      if (!first || !second) return;
      const distance = Math.hypot(
        first.clientX - second.clientX,
        first.clientY - second.clientY,
      );
      if (!(distance > 0)) return;
      const full = fullRangeRef.current;
      if (!full) return;
      const scale = pinch.distance / distance;
      const fullSpan = full.max - full.min;
      let nextSpan = pinch.startSpan * scale;
      if (!(nextSpan > 0)) return;
      if (nextSpan > fullSpan) nextSpan = fullSpan;
      if (nextSpan < fullSpan / 200) nextSpan = fullSpan / 200;
      if (fullSpan - nextSpan < fullSpan / 1e-6) {
        if (event.cancelable) event.preventDefault();
        return;
      }
      const anchor =
        pinch.startMin + pinch.startSpan * pinch.centerFraction;
      let nextMin = anchor - nextSpan * pinch.centerFraction;
      let nextMax = nextMin + nextSpan;
      if (nextMin < full.min) {
        nextMin = full.min;
        nextMax = nextMin + nextSpan;
      }
      if (nextMax > full.max) {
        nextMax = full.max;
        nextMin = Math.max(full.min, nextMax - nextSpan);
      }
      if (event.cancelable) event.preventDefault();
      applyRange(nextMin, nextMax);
    };

    const onTouchEnd = (event: TouchEvent) => {
      if (event.touches.length < 2) pinch = null;
    };

    element.addEventListener("wheel", onWheel, { passive: false });
    element.addEventListener("touchstart", onTouchStart, { passive: true });
    element.addEventListener("touchmove", onTouchMove, { passive: false });
    element.addEventListener("touchend", onTouchEnd, { passive: true });
    element.addEventListener("touchcancel", onTouchEnd, { passive: true });
    return () => {
      element.removeEventListener("wheel", onWheel);
      element.removeEventListener("touchstart", onTouchStart);
      element.removeEventListener("touchmove", onTouchMove);
      element.removeEventListener("touchend", onTouchEnd);
      element.removeEventListener("touchcancel", onTouchEnd);
    };
  }, [applyRange, zoomBy]);

  // Create the uPlot instances for the current data, width and theme.
  useEffect(() => {
    if (containerWidth <= 0 || charts.length === 0 || xValues.length === 0) {
      return;
    }
    const firstX = xValues[0] ?? 0;
    const lastX = xValues[xValues.length - 1] ?? firstX;
    const fullMin = firstX;
    const fullMax = lastX > firstX ? lastX : firstX + 1;
    fullRangeRef.current = { min: fullMin, max: fullMax };
    instanceKeyRef.current = instanceKey;

    const styles = getComputedStyle(document.documentElement);
    const readVar = (name: string, fallback: string) =>
      styles.getPropertyValue(name).trim() || fallback;
    const axisColor = readVar("--muted", "#4d6468");
    const gridColor = readVar("--outline", "#c9d6d2");
    const highlightColor = readVar("--primary", "#b84212");
    const width = Math.max(220, containerWidth);
    const instances: uPlot[] = [];
    const targets: HTMLDivElement[] = [];

    const axisBase = {
      stroke: axisColor,
      ticks: { stroke: gridColor, width: 1, size: 4 },
      grid: { stroke: gridColor, width: 1 },
      font: "11px sans-serif",
      gap: 6,
    };

    charts.forEach((def, chartIndex) => {
      const target = wrapperRefs.current[chartIndex];
      if (!target) return;
      target.innerHTML = "";
      targets.push(target);
      const color = readVar(def.colorVar, axisColor);
      const data: uPlot.AlignedData = [xValues, def.values];

      const options: uPlot.Options = {
        width,
        height: CHART_HEIGHT,
        padding: [8, 8, 0, 0],
        legend: { show: false },
        cursor: {
          sync: { key: SYNC_KEY },
          drag: { x: true, y: false, setScale: true, dist: 8 },
          points: { show: false },
          y: false,
        },
        scales: {
          x: { time: false },
          y: { dir: def.invert ? -1 : 1 },
        },
        series: [
          {},
          {
            label: def.title,
            stroke: color,
            width: 1.75,
            spanGaps: false,
            points: { show: false },
          },
        ],
        axes: [
          {
            ...axisBase,
            size: 26,
            values: (_self, splits) => splits.map((value) => formatX(value)),
          },
          {
            ...axisBase,
            size: 64,
            values: (_self, splits) => splits.map((value) => def.format(value)),
          },
        ],
        hooks: {
          setCursor: [
            (plot) => {
              const idx = plot.cursor.idx;
              const container = containerRef.current;
              const overlay = plot.over;
              if (
                idx === null ||
                idx === undefined ||
                !container ||
                !overlay
              ) {
                return;
              }
              const original = indicesRef.current[idx];
              if (original === undefined) return;
              const overlayRect = overlay.getBoundingClientRect();
              const containerRect = container.getBoundingClientRect();
              setHoverState({
                key: instanceKey,
                hover: {
                  idx,
                  left:
                    overlayRect.left -
                    containerRect.left +
                    (plot.cursor.left ?? 0),
                  top: overlayRect.top - containerRect.top,
                },
              });
              onHoverIndexRef.current(original);
            },
          ],
          setScale: [
            (plot, key) => {
              if (key !== "x" || syncingRef.current) return;
              const min = plot.scales.x?.min;
              const max = plot.scales.x?.max;
              if (typeof min !== "number" || typeof max !== "number") return;
              if (!(max > min)) return;
              syncingRef.current = true;
              for (const other of plotsRef.current) {
                if (other !== plot) other.setScale("x", { min, max });
              }
              syncingRef.current = false;
              const full = fullRangeRef.current;
              setZoomedState({
                key: instanceKey,
                zoomed: full
                  ? !(min <= full.min + 1e-6 && max >= full.max - 1e-6)
                  : false,
              });
            },
          ],
          draw: [
            (plot) => {
              const range = highlightRef.current;
              if (!range) return;
              const left = plot.valToPos(range.from, "x", true);
              const right = plot.valToPos(range.to, "x", true);
              if (!Number.isFinite(left) || !Number.isFinite(right)) return;
              const plotLeft = plot.bbox.left;
              const plotRight = plot.bbox.left + plot.bbox.width;
              const x0 = Math.max(plotLeft, Math.min(left, right));
              const x1 = Math.min(plotRight, Math.max(left, right));
              if (!(x1 > x0)) return;
              const ctx = plot.ctx;
              ctx.save();
              ctx.globalAlpha = 0.16;
              ctx.fillStyle = highlightColor;
              ctx.fillRect(
                x0,
                plot.bbox.top,
                x1 - x0,
                plot.bbox.height,
              );
              ctx.globalAlpha = 0.7;
              ctx.strokeStyle = highlightColor;
              ctx.lineWidth = 1;
              ctx.strokeRect(
                x0 + 0.5,
                plot.bbox.top + 0.5,
                Math.max(0, x1 - x0 - 1),
                Math.max(0, plot.bbox.height - 1),
              );
              ctx.restore();
            },
          ],
        },
      };

      const plot = new uPlot(options, data, target);
      instances.push(plot);
    });

    plotsRef.current = instances;

    return () => {
      for (const plot of instances) plot.destroy();
      if (plotsRef.current === instances) plotsRef.current = [];
      for (const target of targets) target.innerHTML = "";
    };
  }, [charts, xValues, containerWidth, themeVersion, formatX, instanceKey]);

  const clearHover = useCallback(() => {
    setHoverState(null);
    onHoverIndexRef.current(null);
  }, []);

  if (charts.length === 0) return null;

  const hoverRows = hover
    ? charts
        .map((def) => ({
          id: def.id,
          title: def.title,
          colorVar: def.colorVar,
          value: def.values[hover.idx] ?? null,
          format: def.format,
        }))
        .filter((row) => row.value !== null)
    : [];
  const hoverX =
    hover && xValues[hover.idx] !== undefined ? formatX(xValues[hover.idx]!) : "";

  return (
    <section
      aria-labelledby="activity-charts-heading"
      className="rounded-[2rem] border border-outline bg-surface p-4 shadow-lift sm:p-6"
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <h2
            id="activity-charts-heading"
            className="text-base font-semibold text-on-surface"
          >
            Streams
          </h2>
          <p className="mt-1 max-w-xl text-xs leading-relaxed text-muted">
            Hover to read values. Drag across a chart to zoom, use two fingers
            or Ctrl + scroll to zoom, and double-click to reset.{" "}
            {length > indices.length
              ? `Showing ${indices.length.toLocaleString("en-US")} of ${length.toLocaleString("en-US")} samples.`
              : null}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span id="activity-x-axis-label" className="sr-only">
            Horizontal axis
          </span>
          <SegmentedControl
            name="x-axis"
            value={mode}
            options={xOptions}
            onChange={setXModeState}
            labelledBy="activity-x-axis-label"
          />
          <div
            role="group"
            aria-label="Chart zoom"
            className="inline-flex items-center gap-0.5 rounded-[10px] border border-outline bg-surface-container/50 p-0.5"
          >
            <button
              type="button"
              onClick={() => zoomBy(0.6, 0.5)}
              aria-label="Zoom in"
              title="Zoom in"
              className="grid size-8 place-items-center rounded-lg text-muted transition-colors hover:bg-surface-high hover:text-on-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              <ZoomIn aria-hidden="true" className="size-4" />
            </button>
            <button
              type="button"
              onClick={() => zoomBy(1.6, 0.5)}
              aria-label="Zoom out"
              title="Zoom out"
              disabled={!zoomed}
              className="grid size-8 place-items-center rounded-lg text-muted transition-colors hover:bg-surface-high hover:text-on-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-40"
            >
              <ZoomOut aria-hidden="true" className="size-4" />
            </button>
            <button
              type="button"
              onClick={resetZoom}
              aria-label="Reset zoom"
              title="Reset zoom"
              disabled={!zoomed}
              className="grid size-8 place-items-center rounded-lg text-muted transition-colors hover:bg-surface-high hover:text-on-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-40"
            >
              <RotateCcw aria-hidden="true" className="size-4" />
            </button>
          </div>
        </div>
      </div>

      {selectedInterval ? (
        <p className="mt-3 inline-flex rounded-full bg-primary-container/60 px-3 py-1 text-[0.68rem] font-semibold text-on-primary-container">
          Highlighted: {selectedInterval.label ?? "selected interval"}
        </p>
      ) : null}

      <div
        ref={containerRef}
        className="chart-surface relative mt-4 touch-pan-y select-none"
        onMouseLeave={clearHover}
        onDoubleClick={resetZoom}
      >
        {charts.map((def, index) => (
          <div key={def.id} className="mt-3 first:mt-0">
            <div className="mb-1 flex items-center gap-2 px-1">
              <span
                aria-hidden="true"
                className="size-2 rounded-full"
                style={{ backgroundColor: `var(${def.colorVar})` }}
              />
              <h3 className="text-xs font-semibold text-on-surface">
                {def.title}
              </h3>
            </div>
            <div
              ref={(element) => {
                wrapperRefs.current[index] = element;
              }}
              role="img"
              aria-label={summaries[index] ?? `${def.title} chart`}
              className="w-full"
            />
          </div>
        ))}

        {hover && hoverRows.length > 0 ? (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute z-20 w-max max-w-[15rem] -translate-x-1/2 rounded-xl border border-outline bg-surface px-3 py-2 text-xs shadow-lift"
            style={{
              left: clamp(hover.left, 84, Math.max(84, containerWidth - 84)),
              top: hover.top + 8,
            }}
          >
            <p className="tnum mb-1 text-[0.65rem] font-semibold uppercase tracking-[0.08em] text-muted">
              {modeLabel}: {hoverX}
            </p>
            <ul className="space-y-0.5">
              {hoverRows.map((row) => (
                <li
                  key={row.id}
                  className="flex items-center justify-between gap-4"
                >
                  <span className="inline-flex items-center gap-1.5 text-muted">
                    <span
                      aria-hidden="true"
                      className="size-1.5 rounded-full"
                      style={{ backgroundColor: `var(${row.colorVar})` }}
                    />
                    {row.title}
                  </span>
                  <span className="tnum font-semibold text-on-surface">
                    {row.value !== null ? row.format(row.value) : "—"}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </div>

      <p className="sr-only" role="status" aria-live="polite">
        {selectedInterval
          ? `Selected interval ${selectedInterval.label ?? ""} is highlighted.`
          : ""}
      </p>
    </section>
  );
}
