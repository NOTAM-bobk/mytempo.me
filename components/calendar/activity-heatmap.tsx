"use client";

import { useEffect, useRef, useState, type RefObject } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import "leaflet/dist/leaflet.css";
import type { CircleMarker, Map as LeafletMap, Polyline } from "leaflet";
import {
  CalendarDays,
  ChevronRight,
  Download,
  Globe,
  History,
  LoaderCircle,
  MapPin,
  RefreshCw,
} from "lucide-react";
import { EmptyPanel } from "@/components/fitness/empty-panel";
import { Button } from "@/components/ui/button";
import { SPORT_COLORS, SportTile } from "@/components/ui/sport-mark";
import { Skeleton } from "@/components/ui/skeleton";
import { useHeatmapRoutes } from "@/hooks/use-activity-heatmap";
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

type HeatSprites = { glow: HTMLCanvasElement; core: HTMLCanvasElement };
let heatSprites: HeatSprites | null = null;

function makeRadialSprite(stops: Array<[number, string]>): HTMLCanvasElement | null {
  const sprite = document.createElement("canvas");
  sprite.width = 64;
  sprite.height = 64;
  const ctx = sprite.getContext("2d");
  if (!ctx) return null;
  const gradient = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  for (const [offset, color] of stops) gradient.addColorStop(offset, color);
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 64, 64);
  return sprite;
}

/**
 * Two soft blobs stamped along each route for the heat layer. With lighter
 * blending, overlapping routes add up: a warm orange halo outside and a hot
 * yellow-white core where the athlete trains most.
 */
function getHeatSprites(): HeatSprites | null {
  if (heatSprites) return heatSprites;
  const glow = makeRadialSprite([
    [0, "rgba(255, 96, 20, 0.78)"],
    [0.5, "rgba(255, 72, 12, 0.34)"],
    [1, "rgba(255, 60, 0, 0)"],
  ]);
  const core = makeRadialSprite([
    [0, "rgba(255, 226, 120, 0.95)"],
    [0.45, "rgba(255, 165, 48, 0.55)"],
    [1, "rgba(255, 120, 20, 0)"],
  ]);
  if (!glow || !core) return null;
  heatSprites = { glow, core };
  return heatSprites;
}

type LayerState = {
  lines: Polyline[];
  dots: CircleMarker[];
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
    dots: [],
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
          zoomControl: true,
          attributionControl: true,
          scrollWheelZoom: false,
          minZoom: 2,
          maxZoom: 19,
          worldCopyJump: true,
        });
        mapRef.current = map;
        L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
          attribution:
            '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a> contributors',
          maxZoom: 19,
          // Ask the tile server for CORS headers so tiles can be drawn into the
          // downloaded PNG without tainting the canvas.
          crossOrigin: "anonymous",
        }).addTo(map);

        const canvas = document.createElement("canvas");
        canvas.className = "activity-heat-canvas";
        canvas.style.position = "absolute";
        canvas.style.left = "0";
        canvas.style.top = "0";
        canvas.style.pointerEvents = "none";
        map.getPanes().overlayPane.appendChild(canvas);

        const drawHeat = () => {
          const currentMap = mapRef.current;
          const currentCanvas = layersRef.current.canvas;
          if (!currentMap || !currentCanvas) return;
          const size = currentMap.getSize();
          if (size.x <= 0 || size.y <= 0) return;
          const dpr = Math.min(2, window.devicePixelRatio || 1);
          currentCanvas.width = Math.max(1, Math.round(size.x * dpr));
          currentCanvas.height = Math.max(1, Math.round(size.y * dpr));
          currentCanvas.style.width = `${size.x}px`;
          currentCanvas.style.height = `${size.y}px`;
          L.DomUtil.setPosition(
            currentCanvas,
            currentMap.containerPointToLayerPoint([0, 0]),
          );
          const ctx = currentCanvas.getContext("2d");
          const sprites = getHeatSprites();
          if (!ctx || !sprites) return;
          ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
          ctx.clearRect(0, 0, size.x, size.y);
          ctx.globalCompositeOperation = "lighter";

          const layers = [
            { sprite: sprites.glow, radius: 30, spacing: 9, alpha: 0.06 },
            { sprite: sprites.core, radius: 13, spacing: 10, alpha: 0.085 },
          ] as const;

          for (const route of routesRef.current) {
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
            for (const layer of layers) {
              const { sprite, radius, spacing, alpha } = layer;
              ctx.globalAlpha = alpha;
              let carry = spacing * 0.5;
              for (let index = 1; index < count; index += 1) {
                const a = pixels[index - 1];
                const b = pixels[index];
                if (!a || !b) continue;
                // Skip segments that lie fully outside the visible canvas.
                if (
                  (a[0] < -radius && b[0] < -radius) ||
                  (a[1] < -radius && b[1] < -radius) ||
                  (a[0] > size.x + radius && b[0] > size.x + radius) ||
                  (a[1] > size.y + radius && b[1] > size.y + radius)
                ) {
                  carry = spacing * 0.5;
                  continue;
                }
                const dx = b[0] - a[0];
                const dy = b[1] - a[1];
                const length = Math.hypot(dx, dy);
                if (length < 0.01) continue;
                let position = spacing - carry;
                if (position > length) {
                  carry += length;
                  continue;
                }
                const stampSize = radius * 2;
                while (position <= length) {
                  const t = position / length;
                  const x = a[0] + dx * t;
                  const y = a[1] + dy * t;
                  if (
                    x >= -radius &&
                    y >= -radius &&
                    x <= size.x + radius &&
                    y <= size.y + radius
                  ) {
                    ctx.drawImage(
                      sprite,
                      x - radius,
                      y - radius,
                      stampSize,
                      stampSize,
                    );
                  }
                  position += spacing;
                }
                carry = length - (position - spacing);
              }
            }
          }
          ctx.globalAlpha = 1;
          ctx.globalCompositeOperation = "source-over";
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

          ctx.fillStyle = resolveColor("var(--surface-muted)", "#e9eae4");
          ctx.fillRect(0, 0, size.x, size.y);

          let drawnTiles = 0;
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
          if (tiles.length > 0 && drawnTiles === 0) {
            throw new Error("Map tiles could not be drawn.");
          }

          const heatRect = heatCanvas.getBoundingClientRect();
          ctx.save();
          ctx.globalCompositeOperation = "lighter";
          ctx.drawImage(
            heatCanvas,
            heatRect.left - containerRect.left,
            heatRect.top - containerRect.top,
            heatRect.width,
            heatRect.height,
          );
          ctx.restore();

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
            ctx.lineWidth = 2.5;
            ctx.globalAlpha = 0.85;
            ctx.stroke();
            ctx.globalAlpha = 1;

            const first = route.points[0];
            if (first) {
              const projected = currentMap.latLngToContainerPoint(first);
              ctx.beginPath();
              ctx.arc(projected.x, projected.y, 5, 0, Math.PI * 2);
              ctx.fillStyle = "#ffffff";
              ctx.fill();
              ctx.beginPath();
              ctx.arc(projected.x, projected.y, 3.5, 0, Math.PI * 2);
              ctx.fillStyle = color;
              ctx.fill();
            }
          }

          // Title chip in the top-left corner.
          const label = exportLabelRef.current;
          ctx.font =
            "600 13px system-ui, -apple-system, 'Segoe UI', sans-serif";
          ctx.textBaseline = "middle";
          const labelWidth = ctx.measureText(label).width;
          ctx.fillStyle = "rgba(255, 255, 255, 0.9)";
          ctx.beginPath();
          ctx.roundRect(12, 12, labelWidth + 20, 28, 8);
          ctx.fill();
          ctx.fillStyle = "#1b2422";
          ctx.fillText(label, 22, 26.5);

          // Attribution chip in the bottom-right corner.
          const credit = "© OpenStreetMap contributors · mytempo.me";
          ctx.font =
            "500 11px system-ui, -apple-system, 'Segoe UI', sans-serif";
          const creditWidth = ctx.measureText(credit).width;
          const creditX = Math.max(12, size.x - 12 - (creditWidth + 16));
          const creditY = Math.max(46, size.y - 12 - 22);
          ctx.fillStyle = "rgba(255, 255, 255, 0.86)";
          ctx.beginPath();
          ctx.roundRect(creditX, creditY, creditWidth + 16, 22, 6);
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
      layersRef.current = { lines: [], dots: [], canvas: null, redraw: null };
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
    for (const dot of layers.dots) map.removeLayer(dot);
    layers.lines = [];
    layers.dots = [];

    const bounds = L.latLngBounds([]);
    for (const route of routes) {
      const color = resolveColor(
        SPORT_COLORS[route.group],
        FALLBACK_SPORT_COLORS[route.group],
      );
      const line = L.polyline(route.points, {
        color,
        weight: 2.5,
        opacity: 0.85,
        lineJoin: "round",
        lineCap: "round",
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
      });
      line.on("mouseout", () => {
        map.getContainer().style.cursor = "";
      });

      const first = route.points[0];
      if (first) {
        const dot = L.circleMarker(first, {
          radius: 3.5,
          color: "#ffffff",
          weight: 1.5,
          fillColor: color,
          fillOpacity: 1,
          interactive: false,
        }).addTo(map);
        layers.dots.push(dot);
      }
      layers.lines.push(line);
      for (const point of route.points) bounds.extend(point);
    }

    const fittedKey = routes.map((route) => route.activity.id).join(",");
    if (routes.length > 0 && bounds.isValid() && fittedKey !== fittedKeyRef.current) {
      fittedKeyRef.current = fittedKey;
      map.fitBounds(bounds, { padding: [32, 32], maxZoom: 14 });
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
      {status === "loading" ? (
        <div
          aria-busy="true"
          aria-label="Loading map"
          className="absolute inset-0 z-[500] grid place-items-center bg-surface-container/80 backdrop-blur-sm"
        >
          <span className="inline-flex items-center gap-2 text-sm font-medium text-muted">
            <span className="skeleton block size-4 rounded-full" />
            Loading map...
          </span>
        </div>
      ) : null}
      {status === "error" ? (
        <div className="absolute inset-0 z-[500] grid place-items-center bg-surface-container/90 px-5 text-center">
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

const ROUTES_PREVIEW_LIMIT = 25;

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
  const { routes, pending, total } = useHeatmapRoutes(activities);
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

  const rangeControls = (
    <>
      {showPeriodButton}
      {loadOlderButton}
      {loadAllButton}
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
  const loadedCount = Math.max(0, total - pending);
  const progressPercent =
    total > 0 ? Math.round((loadedCount / total) * 100) : 0;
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
            <span className="inline-flex items-center gap-1.5">
              Activity heat
              <span
                aria-hidden="true"
                className="h-2 w-14 rounded-full"
                style={{
                  background:
                    "linear-gradient(90deg, rgba(255,96,20,0.35), rgba(255,170,50,0.9), rgba(255,240,160,1))",
                }}
              />
            </span>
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
                  {loadedCount} of {total}
                </span>
              </div>
              <div
                role="progressbar"
                aria-label="Loading routes"
                aria-valuemin={0}
                aria-valuemax={total}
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
        <p className="text-xs text-muted">
          All activities are loaded on the map. Use Show period to return to
          the current period only.
        </p>
      ) : null}

      <section
        aria-label="Activities on the map"
        className="overflow-hidden rounded-2xl border border-outline bg-surface"
      >
        <ul className="divide-y divide-outline">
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
              <li key={route.activity.id}>
                <Link
                  href={`/activities/${encodeURIComponent(route.activity.id)}`}
                  className="group flex items-center gap-3 px-4 py-3 transition-colors duration-150 hover:bg-surface-muted/60 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-primary"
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
