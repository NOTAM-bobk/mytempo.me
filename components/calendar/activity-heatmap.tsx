"use client";

import { useEffect, useRef, useState, type RefObject } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import "leaflet/dist/leaflet.css";
import type { Map as LeafletMap, Polyline } from "leaflet";
import {
  CalendarDays,
  ChevronRight,
  Download,
  Globe,
  History,
  LoaderCircle,
  MapPin,
  Play,
  RefreshCw,
  Square,
} from "lucide-react";
import { EmptyPanel } from "@/components/fitness/empty-panel";
import { Button } from "@/components/ui/button";
import { SPORT_COLORS, SportTile } from "@/components/ui/sport-mark";
import { Skeleton } from "@/components/ui/skeleton";
import {
  MAX_CONCURRENT_HEATMAP_STREAMS,
  useHeatmapRoutes,
} from "@/hooks/use-activity-heatmap";
import { useTodayKey } from "@/hooks/use-today-key";
import {
  formatActivityDate,
  formatDayShort,
} from "@/lib/calendar-format";
import type { HeatmapRoute } from "@/lib/activity-heatmap";
import type { ActivitySummary } from "@/lib/intervals/types";
import { SPORT_GROUPS, type SportGroupId } from "@/lib/sports";
import {
  formatDistanceShort,
  type UnitSystem,
} from "@/lib/units";

const FALLBACK_SPORT_COLORS: Record<SportGroupId, string> = {
  run: "#b84312",
  ride: "#0b6b60",
  swim: "#1d5fbf",
  strength: "#5c6a00",
  walk: "#6b4bb8",
  other: "#4d6468",
};

/** Visual scale for the heat legend and export card. */
const HEAT_GRADIENT_CSS =
  "linear-gradient(90deg, #ffd08a 0%, #ffab52 30%, #f4672b 56%, #ffb85c 80%, #fff2c8 100%)";

/** Heat stamp settings. Spacing and radius are in CSS pixels. */
const STAMP_RADIUS = 24;
const STAMP_SPACING = 8;
const STAMP_ALPHA = 0.045;
/**
 * Alpha accumulation is boosted by this gain before it reaches the color
 * ramp: one pass of a route reads as warm amber, a shared path turns deep
 * orange, and a heavily repeated segment reaches gold.
 */
const HEAT_GAIN = 3.2;
const MAX_CANVAS_DPR = 2;

/** Base and hover styles for the interactive route overlays. */
const ROUTE_LINE_BASE = { weight: 1.6, opacity: 0.36 } as const;
const ROUTE_LINE_ACTIVE = { weight: 3.4, opacity: 0.96 } as const;

type HeatStop = {
  at: number;
  rgb: [number, number, number];
  alpha: number;
};

const HEAT_STOPS: readonly HeatStop[] = [
  { at: 0, rgb: [255, 200, 116], alpha: 0 },
  { at: 0.1, rgb: [255, 198, 108], alpha: 0.24 },
  { at: 0.28, rgb: [255, 170, 84], alpha: 0.54 },
  { at: 0.48, rgb: [250, 112, 48], alpha: 0.8 },
  { at: 0.66, rgb: [234, 74, 30], alpha: 0.9 },
  { at: 0.84, rgb: [255, 152, 58], alpha: 0.96 },
  { at: 0.94, rgb: [255, 212, 118], alpha: 0.98 },
  { at: 1, rgb: [255, 246, 214], alpha: 1 },
];

let heatLut: Uint8ClampedArray | null = null;

/** 256-entry color lookup table from accumulated heat alpha to RGBA. */
function getHeatLut(): Uint8ClampedArray {
  if (heatLut) return heatLut;
  const lut = new Uint8ClampedArray(256 * 4);
  for (let index = 0; index < 256; index += 1) {
    const t = index / 255;
    let from = HEAT_STOPS[0]!;
    let to = HEAT_STOPS[HEAT_STOPS.length - 1]!;
    for (let stop = 0; stop < HEAT_STOPS.length - 1; stop += 1) {
      const current = HEAT_STOPS[stop]!;
      const next = HEAT_STOPS[stop + 1]!;
      if (t >= current.at && t <= next.at) {
        from = current;
        to = next;
        break;
      }
    }
    const span = to.at - from.at || 1;
    const f = Math.min(1, Math.max(0, (t - from.at) / span));
    const offset = index * 4;
    lut[offset] = Math.round(from.rgb[0] + (to.rgb[0] - from.rgb[0]) * f);
    lut[offset + 1] = Math.round(
      from.rgb[1] + (to.rgb[1] - from.rgb[1]) * f,
    );
    lut[offset + 2] = Math.round(
      from.rgb[2] + (to.rgb[2] - from.rgb[2]) * f,
    );
    lut[offset + 3] = Math.round(
      (from.alpha + (to.alpha - from.alpha) * f) * 255,
    );
  }
  heatLut = lut;
  return lut;
}

/** Resolve a CSS custom property (which may use light-dark) to a real color. */
function resolveColor(variable: string, fallback: string): string {
  if (typeof window === "undefined") return fallback;
  const probe = document.createElement("span");
  probe.style.position = "absolute";
  probe.style.visibility = "hidden";
  probe.style.pointerEvents = "none";
  probe.style.color = variable;
  document.body.appendChild(probe);
  const color = getComputedStyle(probe).color;
  probe.remove();
  return color && color !== "rgba(0, 0, 0, 0)" ? color : fallback;
}

let heatSprite: HTMLCanvasElement | null = null;

/**
 * Soft white radial stamp. Stamping these along every route into an intensity
 * canvas with additive blending builds a true density field: shared paths add
 * up before the color ramp is applied.
 */
function getHeatSprite(): HTMLCanvasElement | null {
  if (heatSprite) return heatSprite;
  const sprite = document.createElement("canvas");
  sprite.width = 64;
  sprite.height = 64;
  const ctx = sprite.getContext("2d");
  if (!ctx) return null;
  const gradient = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  gradient.addColorStop(0, "rgba(255, 255, 255, 1)");
  gradient.addColorStop(0.32, "rgba(255, 255, 255, 0.64)");
  gradient.addColorStop(0.68, "rgba(255, 255, 255, 0.2)");
  gradient.addColorStop(1, "rgba(255, 255, 255, 0)");
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 64, 64);
  heatSprite = sprite;
  return heatSprite;
}

type LayerState = {
  lines: Polyline[];
  canvas: HTMLCanvasElement | null;
  redraw: (() => void) | null;
};

async function waitForTiles(tiles: HTMLImageElement[]): Promise<void> {
  const pending = tiles.filter((img) => !img.complete);
  if (pending.length === 0) return;
  await Promise.race([
    Promise.all(
      pending.map(
        (img) =>
          new Promise<void>((resolve) => {
            const done = () => {
              img.removeEventListener("load", done);
              img.removeEventListener("error", done);
              resolve();
            };
            img.addEventListener("load", done, { once: true });
            img.addEventListener("error", done, { once: true });
          }),
      ),
    ),
    new Promise<void>((resolve) => window.setTimeout(resolve, 5_000)),
  ]);
}

function HeatmapCanvas({
  routes,
  exportRef,
  exportLabel,
  exportFilename,
}: {
  routes: readonly HeatmapRoute[];
  exportRef: RefObject<(() => Promise<void>) | null>;
  exportLabel: string;
  exportFilename: string;
}) {
  const router = useRouter();
  const todayKey = useTodayKey();
  const containerRef = useRef<HTMLDivElement>(null);
  const exportLabelRef = useRef(exportLabel);
  useEffect(() => {
    exportLabelRef.current = exportLabel;
  }, [exportLabel]);
  const exportFilenameRef = useRef(exportFilename);
  useEffect(() => {
    exportFilenameRef.current = exportFilename;
  }, [exportFilename]);
  const mapRef = useRef<LeafletMap | null>(null);
  const leafletRef = useRef<typeof import("leaflet") | null>(null);
  const layersRef = useRef<LayerState>({
    lines: [],
    canvas: null,
    redraw: null,
  });
  const routesRef = useRef(routes);
  useEffect(() => {
    routesRef.current = routes;
  }, [routes]);
  const fittedKeyRef = useRef<string>("");
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [retryKey, setRetryKey] = useState(0);

  // Create the map, tile layer, and heat canvas once per mount or retry.
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    let cancelled = false;
    let resizeObserver: ResizeObserver | null = null;

    async function init() {
      try {
        const L = (await import("leaflet")).default;
        if (cancelled || !containerRef.current) return;
        leafletRef.current = L;
        const map = L.map(containerRef.current, {
          zoomControl: false,
          attributionControl: false,
          scrollWheelZoom: false,
          minZoom: 2,
          maxZoom: 19,
          worldCopyJump: true,
          zoomSnap: 0.25,
        });
        mapRef.current = map;
        L.control.zoom({ position: "bottomright" }).addTo(map);
        L.control.attribution({ position: "bottomleft", prefix: false }).addTo(map);
        L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
          attribution:
            '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a> contributors',
          maxZoom: 19,
          // Ask the tile server for CORS headers so tiles can be drawn into the
          // downloaded PNG without tainting the canvas.
          crossOrigin: "anonymous",
          className: "activity-map-tiles",
        }).addTo(map);

        // A dedicated pane keeps the heat under the interactive route lines
        // but above the muted tile layer.
        map.createPane("activityHeat");
        const heatPane = map.getPane("activityHeat");
        if (heatPane) {
          heatPane.style.zIndex = "350";
          heatPane.style.pointerEvents = "none";
        }

        const canvas = document.createElement("canvas");
        canvas.className = "activity-heat-canvas";
        (heatPane ?? map.getPanes().overlayPane).appendChild(canvas);

        // Two scratch canvases at CSS resolution: one for accumulated route
        // density and one for the colorized result.
        const intensity = document.createElement("canvas");
        const tinted = document.createElement("canvas");

        const drawHeat = () => {
          const currentMap = mapRef.current;
          const currentCanvas = layersRef.current.canvas;
          if (!currentMap || !currentCanvas) return;
          const size = currentMap.getSize();
          if (size.x <= 0 || size.y <= 0) return;

          const dpr = Math.min(MAX_CANVAS_DPR, window.devicePixelRatio || 1);
          const backingWidth = Math.max(1, Math.round(size.x * dpr));
          const backingHeight = Math.max(1, Math.round(size.y * dpr));
          if (
            currentCanvas.width !== backingWidth ||
            currentCanvas.height !== backingHeight
          ) {
            currentCanvas.width = backingWidth;
            currentCanvas.height = backingHeight;
          }
          currentCanvas.style.width = `${size.x}px`;
          currentCanvas.style.height = `${size.y}px`;
          L.DomUtil.setPosition(
            currentCanvas,
            currentMap.containerPointToLayerPoint([0, 0]),
          );

          const display = currentCanvas.getContext("2d");
          if (!display) return;
          display.setTransform(dpr, 0, 0, dpr, 0, 0);
          display.clearRect(0, 0, size.x, size.y);

          const currentRoutes = routesRef.current;
          const sprite = getHeatSprite();
          const width = Math.max(1, Math.round(size.x));
          const height = Math.max(1, Math.round(size.y));
          if (currentRoutes.length === 0 || !sprite) return;

          intensity.width = width;
          intensity.height = height;
          const ictx = intensity.getContext("2d", { willReadFrequently: true });
          if (!ictx) return;
          ictx.clearRect(0, 0, width, height);
          ictx.globalCompositeOperation = "lighter";
          ictx.globalAlpha = STAMP_ALPHA;

          const stampSize = STAMP_RADIUS * 2;
          for (const route of currentRoutes) {
            const count = route.points.length;
            if (count < 2) continue;
            // Project once, then stamp at a steady pixel spacing along each
            // segment so long routes never get gaps between stamps.
            const pixels: Array<[number, number]> = new Array(count);
            for (let index = 0; index < count; index += 1) {
              const point = route.points[index];
              if (!point) continue;
              const pixel = currentMap.latLngToContainerPoint(point);
              pixels[index] = [pixel.x, pixel.y];
            }
            let carry = STAMP_SPACING * 0.5;
            for (let index = 1; index < count; index += 1) {
              const a = pixels[index - 1];
              const b = pixels[index];
              if (!a || !b) continue;
              // Skip segments that lie fully outside the visible canvas.
              if (
                (a[0] < -STAMP_RADIUS && b[0] < -STAMP_RADIUS) ||
                (a[1] < -STAMP_RADIUS && b[1] < -STAMP_RADIUS) ||
                (a[0] > size.x + STAMP_RADIUS &&
                  b[0] > size.x + STAMP_RADIUS) ||
                (a[1] > size.y + STAMP_RADIUS &&
                  b[1] > size.y + STAMP_RADIUS)
              ) {
                carry = STAMP_SPACING * 0.5;
                continue;
              }
              const dx = b[0] - a[0];
              const dy = b[1] - a[1];
              const length = Math.hypot(dx, dy);
              if (length < 0.01) continue;
              let position = STAMP_SPACING - carry;
              if (position > length) {
                carry += length;
                continue;
              }
              while (position <= length) {
                const t = position / length;
                const x = a[0] + dx * t;
                const y = a[1] + dy * t;
                if (
                  x >= -STAMP_RADIUS &&
                  y >= -STAMP_RADIUS &&
                  x <= width + STAMP_RADIUS &&
                  y <= height + STAMP_RADIUS
                ) {
                  ictx.drawImage(
                    sprite,
                    Math.round(x) - STAMP_RADIUS,
                    Math.round(y) - STAMP_RADIUS,
                    stampSize,
                    stampSize,
                  );
                }
                position += STAMP_SPACING;
              }
              carry = length - (position - STAMP_SPACING);
            }
          }

          // Turn the accumulated density into colors with one pass over the
          // pixels and a prebuilt lookup table.
          const lut = getHeatLut();
          const density = ictx.getImageData(0, 0, width, height);
          tinted.width = width;
          tinted.height = height;
          const tctx = tinted.getContext("2d");
          if (!tctx) return;
          const colors = tctx.createImageData(width, height);
          const source = density.data;
          const target = colors.data;
          for (let index = 0; index < source.length; index += 4) {
            const alpha = source[index + 3] ?? 0;
            if (alpha === 0) continue;
            const level = Math.min(
              255,
              Math.round((alpha / 255) * HEAT_GAIN * 255),
            );
            const entry = level * 4;
            target[index] = lut[entry]!;
            target[index + 1] = lut[entry + 1]!;
            target[index + 2] = lut[entry + 2]!;
            target[index + 3] = lut[entry + 3]!;
          }
          tctx.putImageData(colors, 0, 0);

          display.save();
          display.imageSmoothingEnabled = true;
          display.imageSmoothingQuality = "high";
          // A blurred underlay gives the heat a soft halo without losing the
          // crisp hot core.
          display.filter = "blur(9px)";
          display.globalAlpha = 0.56;
          display.drawImage(tinted, 0, 0, size.x, size.y);
          display.filter = "none";
          display.globalAlpha = 1;
          display.drawImage(tinted, 0, 0, size.x, size.y);
          display.restore();
        };

        const exportMap = async () => {
          const currentMap = mapRef.current;
          const heatCanvas = layersRef.current.canvas;
          if (!currentMap || !heatCanvas) throw new Error("Map is not ready.");
          const size = currentMap.getSize();
          if (size.x <= 0 || size.y <= 0) throw new Error("Map is not ready.");
          const containerRect = currentMap
            .getContainer()
            .getBoundingClientRect();
          const tiles = Array.from(
            currentMap
              .getContainer()
              .querySelectorAll<HTMLImageElement>("img.leaflet-tile"),
          );
          await waitForTiles(tiles);

          const scale = 2;
          const output = document.createElement("canvas");
          output.width = Math.max(1, Math.round(size.x * scale));
          output.height = Math.max(1, Math.round(size.y * scale));
          const ctx = output.getContext("2d");
          if (!ctx) throw new Error("Canvas is not available.");
          ctx.scale(scale, scale);

          ctx.fillStyle = resolveColor("var(--surface-muted)", "#eef0ea");
          ctx.fillRect(0, 0, size.x, size.y);

          // Apply the same muted basemap treatment that CSS gives the tiles.
          let drawnTiles = 0;
          ctx.save();
          ctx.filter =
            "grayscale(0.82) saturate(0.52) contrast(0.9) brightness(1.05)";
          for (const img of tiles) {
            if (!img.complete || img.naturalWidth === 0) continue;
            const rect = img.getBoundingClientRect();
            try {
              ctx.drawImage(
                img,
                rect.left - containerRect.left,
                rect.top - containerRect.top,
                rect.width,
                rect.height,
              );
              drawnTiles += 1;
            } catch {
              throw new Error("Map tiles could not be drawn.");
            }
          }
          ctx.restore();
          if (tiles.length > 0 && drawnTiles === 0) {
            throw new Error("Map tiles could not be drawn.");
          }

          const heatRect = heatCanvas.getBoundingClientRect();
          ctx.drawImage(
            heatCanvas,
            heatRect.left - containerRect.left,
            heatRect.top - containerRect.top,
            heatRect.width || size.x,
            heatRect.height || size.y,
          );

          ctx.lineJoin = "round";
          ctx.lineCap = "round";
          for (const route of routesRef.current) {
            if (route.points.length < 2) continue;
            const color = resolveColor(
              SPORT_COLORS[route.group],
              FALLBACK_SPORT_COLORS[route.group],
            );
            ctx.beginPath();
            let started = false;
            for (const point of route.points) {
              const projected = currentMap.latLngToContainerPoint(point);
              if (!started) {
                ctx.moveTo(projected.x, projected.y);
                started = true;
              } else {
                ctx.lineTo(projected.x, projected.y);
              }
            }
            ctx.strokeStyle = color;
            ctx.lineWidth = 1.8;
            ctx.globalAlpha = 0.5;
            ctx.stroke();
            ctx.globalAlpha = 1;
          }

          // Title chip in the top-left corner.
          const label = exportLabelRef.current;
          ctx.font =
            "600 13px system-ui, -apple-system, 'Segoe UI', sans-serif";
          ctx.textBaseline = "middle";
          const labelWidth = ctx.measureText(label).width;
          ctx.fillStyle = "rgba(255, 255, 255, 0.92)";
          ctx.beginPath();
          ctx.roundRect(12, 12, labelWidth + 20, 28, 9);
          ctx.fill();
          ctx.fillStyle = "#1b2422";
          ctx.fillText(label, 22, 26.5);

          // Heat legend chip in the bottom-left corner.
          const legendWidth = 146;
          const legendY = Math.max(48, size.y - 34);
          ctx.fillStyle = "rgba(255, 255, 255, 0.9)";
          ctx.beginPath();
          ctx.roundRect(12, legendY, legendWidth, 22, 7);
          ctx.fill();
          ctx.font =
            "500 9px system-ui, -apple-system, 'Segoe UI', sans-serif";
          ctx.fillStyle = "#59635f";
          ctx.fillText("Less", 20, legendY + 11.5);
          const bar = ctx.createLinearGradient(46, 0, 114, 0);
          bar.addColorStop(0, "#ffd08a");
          bar.addColorStop(0.3, "#ffab52");
          bar.addColorStop(0.56, "#f4672b");
          bar.addColorStop(0.8, "#ffb85c");
          bar.addColorStop(1, "#fff2c8");
          ctx.fillStyle = bar;
          ctx.beginPath();
          ctx.roundRect(46, legendY + 8, 68, 6, 3);
          ctx.fill();
          ctx.fillStyle = "#59635f";
          ctx.fillText("More", 120, legendY + 11.5);

          // Attribution chip in the bottom-right corner.
          const credit = "© OpenStreetMap contributors · mytempo.me";
          ctx.font =
            "500 11px system-ui, -apple-system, 'Segoe UI', sans-serif";
          const creditWidth = ctx.measureText(credit).width;
          const creditX = Math.max(12, size.x - 12 - (creditWidth + 16));
          const creditY = Math.max(46, size.y - 12 - 22);
          ctx.fillStyle = "rgba(255, 255, 255, 0.88)";
          ctx.beginPath();
          ctx.roundRect(creditX, creditY, creditWidth + 16, 22, 7);
          ctx.fill();
          ctx.fillStyle = "#1b2422";
          ctx.fillText(credit, creditX + 8, creditY + 11.5);

          const blob = await new Promise<Blob>((resolve, reject) => {
            output.toBlob(
              (result) =>
                result
                  ? resolve(result)
                  : reject(new Error("Could not save image.")),
              "image/png",
            );
          });
          const url = URL.createObjectURL(blob);
          const link = document.createElement("a");
          link.href = url;
          link.download = exportFilenameRef.current || "mytempo-map.png";
          document.body.appendChild(link);
          link.click();
          link.remove();
          window.setTimeout(() => URL.revokeObjectURL(url), 4_000);
        };

        layersRef.current.canvas = canvas;
        layersRef.current.redraw = drawHeat;
        exportRef.current = exportMap;
        map.on("moveend zoomend resize", drawHeat);
        resizeObserver = new ResizeObserver(() => {
          map.invalidateSize();
        });
        resizeObserver.observe(containerRef.current);

        if (!cancelled) setStatus("ready");
      } catch {
        if (!cancelled) setStatus("error");
      }
    }

    void init();

    return () => {
      cancelled = true;
      resizeObserver?.disconnect();
      exportRef.current = null;
      mapRef.current?.remove();
      mapRef.current = null;
      leafletRef.current = null;
      layersRef.current = { lines: [], canvas: null, redraw: null };
    };
  }, [retryKey, exportRef]);

  // Draw route overlays and fit the map whenever the route list changes.
  useEffect(() => {
    if (status !== "ready") return;
    const map = mapRef.current;
    const L = leafletRef.current;
    if (!map || !L) return;

    const layers = layersRef.current;
    for (const line of layers.lines) map.removeLayer(line);
    layers.lines = [];

    const bounds = L.latLngBounds([]);
    for (const route of routes) {
      const color = resolveColor(
        SPORT_COLORS[route.group],
        FALLBACK_SPORT_COLORS[route.group],
      );
      const line = L.polyline(route.points, {
        color,
        ...ROUTE_LINE_BASE,
        lineJoin: "round",
        lineCap: "round",
        className: "activity-heat-route",
      }).addTo(map);

      const tooltip = document.createElement("div");
      const title = document.createElement("strong");
      title.textContent = route.activity.name;
      tooltip.appendChild(title);
      const dateLabel = route.date
        ? todayKey
          ? formatActivityDate(route.date, todayKey)
          : formatDayShort(route.date, true)
        : null;
      if (dateLabel) {
        const meta = document.createElement("span");
        meta.textContent = ` · ${dateLabel}`;
        tooltip.appendChild(meta);
      }
      line.bindTooltip(tooltip, {
        sticky: true,
        direction: "top",
        className: "activity-heat-tooltip",
      });
      line.on("click", () => {
        router.push(`/activities/${encodeURIComponent(route.activity.id)}`);
      });
      line.on("mouseover", () => {
        map.getContainer().style.cursor = "pointer";
        line.setStyle(ROUTE_LINE_ACTIVE);
        line.bringToFront();
      });
      line.on("mouseout", () => {
        map.getContainer().style.cursor = "";
        line.setStyle(ROUTE_LINE_BASE);
      });

      layers.lines.push(line);
      for (const point of route.points) bounds.extend(point);
    }

    const fittedKey = routes.map((route) => route.activity.id).join(",");
    if (routes.length > 0 && bounds.isValid() && fittedKey !== fittedKeyRef.current) {
      fittedKeyRef.current = fittedKey;
      map.fitBounds(bounds, { padding: [36, 36], maxZoom: 14 });
    }
    layers.redraw?.();
  }, [routes, status, router, todayKey]);

  return (
    <>
      <div
        ref={containerRef}
        role="region"
        aria-label="Activity heatmap with routes"
        className="h-[420px] w-full sm:h-[520px]"
      />
      {status === "ready" ? (
        <div className="pointer-events-none absolute inset-x-3 top-3 z-[500] flex items-start justify-between gap-2">
          <span className="inline-flex min-w-0 max-w-[calc(100%-8.5rem)] items-center gap-1.5 rounded-full border border-outline/70 bg-[color-mix(in_oklab,var(--surface)_86%,transparent)] px-2.5 py-1.5 text-[0.7rem] font-medium leading-none text-on-surface shadow-panel backdrop-blur-md">
            <CalendarDays
              aria-hidden="true"
              className="size-3.5 shrink-0 text-muted"
              strokeWidth={1.8}
            />
            <span className="truncate">{exportLabel}</span>
          </span>
          <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-outline/70 bg-[color-mix(in_oklab,var(--surface)_86%,transparent)] px-2.5 py-1.5 text-[0.65rem] font-medium leading-none text-muted shadow-panel backdrop-blur-md">
            Less
            <span
              aria-hidden="true"
              className="h-1.5 w-11 rounded-full"
              style={{ background: HEAT_GRADIENT_CSS }}
            />
            More
          </span>
        </div>
      ) : null}
      {status === "loading" ? (
        <div
          aria-busy="true"
          aria-label="Loading map"
          className="absolute inset-0 z-[900] grid place-items-center bg-surface-container/80 backdrop-blur-sm"
        >
          <span className="inline-flex items-center gap-2 text-sm font-medium text-muted">
            <span className="skeleton block size-4 rounded-full" />
            Loading map...
          </span>
        </div>
      ) : null}
      {status === "error" ? (
        <div className="absolute inset-0 z-[900] grid place-items-center bg-surface-container/90 px-5 text-center">
          <div>
            <p className="text-sm font-semibold text-on-surface">
              The map could not load.
            </p>
            <p className="mt-1 text-xs text-muted">
              Check your connection and try again.
            </p>
            <button
              type="button"
              onClick={() => {
                fittedKeyRef.current = "";
                setStatus("loading");
                setRetryKey((value) => value + 1);
              }}
              className="mt-3 inline-flex h-9 items-center gap-1.5 rounded-xl border border-outline-strong bg-surface px-3.5 text-xs font-medium text-on-surface transition-colors hover:bg-surface-muted"
            >
              <RefreshCw aria-hidden="true" className="size-3.5" />
              Try again
            </button>
          </div>
        </div>
      ) : null}
    </>
  );
}

const ROUTES_PREVIEW_LIMIT = 24;

export function ActivityHeatmap({
  activities,
  totalCandidates,
  unitSystem,
  periodLabel,
  onLoadOlder,
  loadingOlder = false,
  onLoadAll,
  loadingAll = false,
  allLoaded = false,
  onShowPeriod,
  olderError = false,
  canLoadOlder = true,
  canLoadAll = true,
  downloadFilename = "mytempo-map.png",
}: {
  activities: readonly ActivitySummary[];
  /** Route candidates in the loaded source, before the safety cap. */
  totalCandidates?: number;
  unitSystem: UnitSystem;
  periodLabel: string;
  onLoadOlder?: () => void;
  loadingOlder?: boolean;
  onLoadAll?: () => void;
  loadingAll?: boolean;
  allLoaded?: boolean;
  onShowPeriod?: () => void;
  olderError?: boolean;
  canLoadOlder?: boolean;
  canLoadAll?: boolean;
  downloadFilename?: string;
}) {
  const todayKey = useTodayKey();
  const [batchLimit, setBatchLimit] = useState(MAX_CONCURRENT_HEATMAP_STREAMS);
  const [stopped, setStopped] = useState(false);
  // With all activities selected, routes load in small batches. Stop holds
  // back new batches while the current requests finish; Continue resumes.
  const loadedActivities = allLoaded
    ? activities.slice(0, batchLimit)
    : activities;
  const {
    routes,
    pending,
    total: loadedTotal,
  } = useHeatmapRoutes(loadedActivities);
  const progressTotal = allLoaded ? activities.length : loadedTotal;
  const shownCount = loadedActivities.length;
  const moreToLoad = allLoaded && shownCount < activities.length;

  // Once a batch settles, schedule the next one. The timer keeps the state
  // update out of the effect body and cancels when loading stops.
  useEffect(() => {
    if (!allLoaded || stopped || pending > 0 || !moreToLoad) return;
    const timer = window.setTimeout(() => {
      setBatchLimit((current) =>
        Math.min(current + MAX_CONCURRENT_HEATMAP_STREAMS, activities.length),
      );
    }, 0);
    return () => window.clearTimeout(timer);
  }, [activities.length, allLoaded, batchLimit, moreToLoad, pending, stopped]);

  const exportRef = useRef<(() => Promise<void>) | null>(null);
  const [downloading, setDownloading] = useState(false);
  const [downloadError, setDownloadError] = useState<string | null>(null);
  const [showAllList, setShowAllList] = useState(false);
  const anyLoading = loadingOlder || loadingAll;
  const alertMessage =
    downloadError ??
    (olderError && !anyLoading
      ? "Could not load more activities. Try again."
      : null);
  const truncated =
    typeof totalCandidates === "number" && totalCandidates > activities.length;

  const loadOlderButton = onLoadOlder ? (
    <Button
      variant="outline"
      size="sm"
      onClick={onLoadOlder}
      disabled={anyLoading || !canLoadOlder}
      title={!canLoadOlder ? "No earlier dates to load" : undefined}
    >
      {loadingOlder ? (
        <LoaderCircle
          aria-hidden="true"
          className="size-3.5 animate-spin"
        />
      ) : (
        <History aria-hidden="true" className="size-3.5" />
      )}
      {loadingOlder ? "Loading older..." : "Load older"}
    </Button>
  ) : null;

  const loadAllButton =
    onLoadAll && !allLoaded ? (
      <Button
        variant="outline"
        size="sm"
        onClick={onLoadAll}
        disabled={anyLoading || !canLoadAll}
        title={!canLoadAll ? "All activities are already loaded" : undefined}
      >
        {loadingAll ? (
          <LoaderCircle
            aria-hidden="true"
            className="size-3.5 animate-spin"
          />
        ) : (
          <Globe aria-hidden="true" className="size-3.5" />
        )}
        {loadingAll ? "Loading all..." : "Load all"}
      </Button>
    ) : null;

  const showPeriodButton = onShowPeriod ? (
    <Button
      variant="ghost"
      size="sm"
      onClick={onShowPeriod}
      title="Show only this period"
    >
      <CalendarDays aria-hidden="true" className="size-3.5" />
      Show period
    </Button>
  ) : null;

  const stopButton =
    allLoaded && !stopped && (pending > 0 || moreToLoad || loadingAll) ? (
      <Button variant="outline" size="sm" onClick={() => setStopped(true)}>
        <Square aria-hidden="true" className="size-3.5" />
        Stop
      </Button>
    ) : null;

  const continueButton =
    allLoaded && stopped && moreToLoad ? (
      <Button variant="outline" size="sm" onClick={() => setStopped(false)}>
        <Play aria-hidden="true" className="size-3.5" />
        Continue loading
      </Button>
    ) : null;

  const rangeControls = (
    <>
      {showPeriodButton}
      {loadOlderButton}
      {loadAllButton}
      {stopButton}
      {continueButton}
    </>
  );

  async function handleDownload() {
    if (downloading) return;
    setDownloadError(null);
    setDownloading(true);
    try {
      const run = exportRef.current;
      if (!run) throw new Error("Map is not ready.");
      await run();
    } catch {
      setDownloadError("Could not download the map image. Try again.");
    } finally {
      setDownloading(false);
    }
  }

  if (routes.length === 0 && (pending > 0 || anyLoading)) {
    return (
      <div className="space-y-3">
        {onShowPeriod ? (
          <div className="flex flex-wrap items-center gap-2">
            {showPeriodButton}
          </div>
        ) : null}
        <div
          aria-busy="true"
          aria-label="Loading activity map"
          className="rounded-2xl border border-outline"
        >
          <span className="sr-only">Loading activity routes...</span>
          <Skeleton className="h-[420px] w-full sm:h-[520px]" rounded="2xl" />
        </div>
      </div>
    );
  }

  if (activities.length === 0) {
    return (
      <div className="space-y-3">
        {onLoadOlder || onLoadAll || onShowPeriod ? (
          <div className="flex flex-wrap items-center gap-2">
            {rangeControls}
          </div>
        ) : null}
        {alertMessage ? (
          <p role="alert" className="text-xs font-medium text-error">
            {alertMessage}
          </p>
        ) : null}
        <div className="rounded-2xl border border-dashed border-outline bg-surface-muted/50 p-4">
          <EmptyPanel
            pose="plan"
            icon={MapPin}
            title="No routed activities in this period"
            body="Activities with a GPS route appear on the map. Load older or all activities, move to another period, or clear the sport filter."
          />
        </div>
      </div>
    );
  }

  if (routes.length === 0) {
    return (
      <div className="space-y-3">
        {onLoadOlder || onLoadAll || onShowPeriod ? (
          <div className="flex flex-wrap items-center gap-2">
            {rangeControls}
          </div>
        ) : null}
        {alertMessage ? (
          <p role="alert" className="text-xs font-medium text-error">
            {alertMessage}
          </p>
        ) : null}
        <div className="rounded-2xl border border-dashed border-outline bg-surface-muted/50 p-4">
          <EmptyPanel
            pose="plan"
            icon={MapPin}
            title="No GPS routes in this period"
            body="None of the activities in this period recorded a route. Load older activities or load all activities to reach earlier routes."
          />
        </div>
      </div>
    );
  }

  const sportGroups = [
    ...new Set(routes.map((route) => route.group)),
  ].sort() as SportGroupId[];
  const totalMeters = routes.reduce(
    (sum, route) => sum + (route.activity.distanceMeters ?? 0),
    0,
  );
  const loadedCount = Math.max(0, loadedTotal - pending);
  const progressPercent =
    progressTotal > 0
      ? Math.round((loadedCount / progressTotal) * 100)
      : 0;
  const visibleRoutes = showAllList
    ? routes
    : routes.slice(0, ROUTES_PREVIEW_LIMIT);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-3">
        <div className="min-w-0 space-y-1.5">
          <p className="text-xs text-muted">
            <span className="font-semibold text-on-surface">{routes.length}</span>{" "}
            {routes.length === 1 ? "activity" : "activities"} with GPS ·{" "}
            <span className="tnum font-semibold text-on-surface">
              {formatDistanceShort(totalMeters, unitSystem)}
            </span>
            {truncated ? (
              <span className="tnum">
                {" "}
                · newest {activities.length} of {totalCandidates}
              </span>
            ) : null}
          </p>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[0.68rem] text-muted">
            <span>Brighter heat means more sessions on that route.</span>
            {sportGroups.length > 0 ? (
              <span
                aria-hidden="true"
                className="hidden h-3 w-px bg-outline sm:inline-block"
              />
            ) : null}
            {sportGroups.map((group) => (
              <span key={group} className="inline-flex items-center gap-1">
                <span
                  aria-hidden="true"
                  className="size-2 rounded-full"
                  style={{ backgroundColor: SPORT_COLORS[group] }}
                />
                {SPORT_GROUPS[group].label}
              </span>
            ))}
          </div>
          {pending > 0 ? (
            <div className="max-w-xs pt-0.5" role="status">
              <div className="flex items-baseline justify-between gap-3 text-[0.68rem] text-muted">
                <span>Loading routes...</span>
                <span className="tnum">
                  {loadedCount} of {progressTotal}
                </span>
              </div>
              <div
                role="progressbar"
                aria-label="Loading routes"
                aria-valuemin={0}
                aria-valuemax={progressTotal}
                aria-valuenow={loadedCount}
                className="mt-1 h-1 overflow-hidden rounded-full bg-surface-muted"
              >
                <div
                  className="h-full rounded-full bg-primary transition-[width] duration-300"
                  style={{ width: `${progressPercent}%` }}
                />
              </div>
            </div>
          ) : null}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {rangeControls}
          <Button
            variant="outline"
            size="sm"
            onClick={() => void handleDownload()}
            disabled={downloading}
            aria-label="Download map image"
          >
            {downloading ? (
              <LoaderCircle
                aria-hidden="true"
                className="size-3.5 animate-spin"
              />
            ) : (
              <Download aria-hidden="true" className="size-3.5" />
            )}
            {downloading ? "Saving..." : "Download map"}
          </Button>
        </div>
      </div>

      {alertMessage ? (
        <p role="alert" className="text-xs font-medium text-error">
          {alertMessage}
        </p>
      ) : null}

      <div className="activity-map relative overflow-hidden rounded-2xl border border-outline bg-surface-muted/60">
        <HeatmapCanvas
          routes={routes}
          exportRef={exportRef}
          exportLabel={periodLabel}
          exportFilename={downloadFilename}
        />
      </div>

      {allLoaded && pending === 0 ? (
        stopped && moreToLoad ? (
          <p className="text-xs text-muted">
            Loading stopped. {loadedCount} of {progressTotal} activities are on
            the map. Use Continue loading to add more, or Show period to return
            to the current period only.
          </p>
        ) : !moreToLoad ? (
          <p className="text-xs text-muted">
            All activities are loaded on the map. Use Show period to return to
            the current period only.
          </p>
        ) : null
      ) : null}

      <section
        aria-label="Activities on the map"
        className="overflow-hidden rounded-2xl border border-outline bg-surface"
      >
        <div className="flex items-center justify-between gap-3 border-b border-outline px-4 py-3">
          <div className="min-w-0">
            <h2 className="text-sm font-semibold text-on-surface">
              Routes on the map
            </h2>
            <p className="mt-0.5 text-xs text-muted">
              Select a session to open its full activity view.
            </p>
          </div>
          <span className="tnum shrink-0 rounded-full bg-surface-muted px-2 py-0.5 text-[0.68rem] font-semibold text-muted">
            {routes.length}
          </span>
        </div>
        <ul className="grid gap-px bg-outline sm:grid-cols-2">
          {visibleRoutes.map((route) => {
            const date = route.date;
            const meta = [
              SPORT_GROUPS[route.group].label,
              date
                ? todayKey
                  ? formatActivityDate(date, todayKey)
                  : formatDayShort(date, true)
                : null,
              route.activity.distanceMeters !== null
                ? formatDistanceShort(
                    route.activity.distanceMeters,
                    unitSystem,
                  )
                : null,
            ]
              .filter(Boolean)
              .join(" · ");
            return (
              <li key={route.activity.id} className="min-w-0 bg-surface">
                <Link
                  href={`/activities/${encodeURIComponent(route.activity.id)}`}
                  className="group flex h-full items-center gap-3 px-4 py-3 transition-colors duration-150 hover:bg-surface-muted/60 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-primary"
                >
                  <SportTile group={route.group} size="sm" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold text-on-surface transition-colors group-hover:text-primary">
                      {route.activity.name}
                    </span>
                    <span className="mt-0.5 block truncate text-xs text-muted">
                      {meta}
                    </span>
                  </span>
                  <ChevronRight
                    aria-hidden="true"
                    className="size-4 shrink-0 text-muted transition-colors group-hover:text-on-surface"
                  />
                </Link>
              </li>
            );
          })}
        </ul>
        {routes.length > ROUTES_PREVIEW_LIMIT ? (
          <div className="border-t border-outline px-4 py-2.5 text-center">
            <button
              type="button"
              onClick={() => setShowAllList((value) => !value)}
              className="rounded-lg px-3 py-1.5 text-xs font-medium text-muted transition-colors hover:bg-surface-muted hover:text-on-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              {showAllList
                ? "Show fewer activities"
                : `Show all ${routes.length} activities`}
            </button>
          </div>
        ) : null}
      </section>

      <p className="sr-only">
        Activity heatmap for {periodLabel} with {routes.length}{" "}
        {routes.length === 1 ? "route" : "routes"}. Select an activity in the
        list below the map to open its activity insights.
      </p>
    </div>
  );
}
