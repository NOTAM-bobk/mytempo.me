"use client";

import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { Minus, Plus, RotateCcw } from "lucide-react";
import {
  BRAIN_CAMERA,
  BRAIN_DEFAULT_PITCH,
  BRAIN_DEFAULT_YAW,
  computeBrainAnchors,
  type BrainAnchor,
  type Vec3,
} from "@/components/brain/brain-shape";
import {
  BRAIN_CATEGORY_LABELS,
  BRAIN_DOT_COLORS,
  brainDotRgb,
} from "@/components/brain/brain-palette";
import {
  createBrain,
  type BrainEngine,
  type BrainEngineAnchor,
  type BrainPointer,
} from "@/components/brain/brain-engine";
import {
  BRAIN_CATEGORIES,
  BRAIN_SOURCE_LABELS,
  type BrainLink,
  type BrainNode,
} from "@/lib/brain";
import { cn } from "@/lib/utils";

const MIN_ZOOM = 0.72;
const MAX_ZOOM = 1.6;
/** Width of the hover note card in pixels; matches w-[19rem]. */
const TIP_WIDTH = 304;
/** How close the pointer must come to a dot, in pixels, to hover it. */
const HOVER_RADIUS = 26;
const REDUCED_QUERY = "(prefers-reduced-motion: reduce)";

type Size = { width: number; height: number };
type Projected = { x: number; y: number; depth: number };
type Dot = {
  anchor: BrainAnchor;
  node: BrainNode;
  color: [number, number, number];
};
type EngineData = {
  anchors: BrainEngineAnchor[];
  links: readonly BrainLink[];
};
type EngineState = {
  hover: BrainEngineAnchor | null;
  selected: BrainEngineAnchor | null;
};
type ViewState = {
  width: number;
  height: number;
  cx: number;
  cy: number;
  unit: number;
  yaw: number;
  pitch: number;
};
type DragState = {
  pointerId: number;
  startX: number;
  startY: number;
  startYaw: number;
  startPitch: number;
  moved: boolean;
};

/** Same yaw-then-pitch turn as the vertex shader, then the same perspective. */
function projectPoint(
  point: Vec3,
  yaw: number,
  pitch: number,
  cx: number,
  cy: number,
  unit: number,
): Projected {
  const cosYaw = Math.cos(yaw);
  const sinYaw = Math.sin(yaw);
  const x1 = point[0] * cosYaw + point[2] * sinYaw;
  const z1 = -point[0] * sinYaw + point[2] * cosYaw;
  const cosPitch = Math.cos(pitch);
  const sinPitch = Math.sin(pitch);
  const y2 = point[1] * cosPitch - z1 * sinPitch;
  const z2 = point[1] * sinPitch + z1 * cosPitch;
  const persp = BRAIN_CAMERA / Math.max(0.6, BRAIN_CAMERA - z2);
  return {
    x: cx + x1 * persp * unit,
    y: cy - y2 * persp * unit,
    depth: z2,
  };
}

function subscribeReduced(onChange: () => void) {
  const query = window.matchMedia(REDUCED_QUERY);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

function useReducedMotion(): boolean {
  return useSyncExternalStore(
    subscribeReduced,
    () => window.matchMedia(REDUCED_QUERY).matches,
    () => false,
  );
}

/**
 * Interactive particle brain. A dark dust figure drawn in WebGL, with one
 * glowing dot per note seated on its cortex. Hover or focus a dot to read the
 * note, click a dot to open it, and drag the background to turn the brain.
 */
export function BrainCanvas({
  nodes,
  links,
  selectedId,
  onSelect,
  loading = false,
  fill = false,
}: {
  nodes: readonly BrainNode[];
  links: readonly BrainLink[];
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  loading?: boolean;
  /** Fill the parent instead of using a fixed height. */
  fill?: boolean;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const tipId = useId();
  const engineRef = useRef<BrainEngine | null>(null);
  const pointerRef = useRef<BrainPointer>({ x: 0, y: 0, on: false });
  const dragRef = useRef<DragState | null>(null);
  const lastPointerTypeRef = useRef("mouse");
  const reduced = useReducedMotion();

  const [size, setSize] = useState<Size>({ width: 0, height: 0 });
  const [yaw, setYaw] = useState(BRAIN_DEFAULT_YAW);
  const [pitch, setPitch] = useState(BRAIN_DEFAULT_PITCH);
  const [zoom, setZoom] = useState(1);
  const [dragging, setDragging] = useState(false);
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [focusedId, setFocusedId] = useState<string | null>(null);

  useEffect(() => {
    const element = containerRef.current;
    if (!element) return;
    const update = () => {
      const rect = element.getBoundingClientRect();
      setSize((current) =>
        current.width === rect.width && current.height === rect.height
          ? current
          : { width: rect.width, height: rect.height },
      );
    };
    update();
    if (typeof ResizeObserver === "undefined") {
      window.addEventListener("resize", update);
      return () => window.removeEventListener("resize", update);
    }
    const observer = new ResizeObserver(update);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const element = containerRef.current;
    if (!element) return;
    const onWheel = (event: WheelEvent) => {
      // Ctrl + wheel is how trackpads send pinch zoom. A plain wheel still
      // scrolls the page.
      if (!event.ctrlKey) return;
      event.preventDefault();
      setZoom((current) =>
        Math.max(
          MIN_ZOOM,
          Math.min(MAX_ZOOM, current * (event.deltaY > 0 ? 0.92 : 1.08)),
        ),
      );
    };
    element.addEventListener("wheel", onWheel, { passive: false });
    return () => element.removeEventListener("wheel", onWheel);
  }, []);

  const dots = useMemo<Dot[]>(() => {
    const seats = computeBrainAnchors(nodes);
    const byId = new Map(nodes.map((node) => [node.id, node]));
    const result: Dot[] = [];
    for (const anchor of seats) {
      const node = byId.get(anchor.id);
      if (!node) continue;
      result.push({ anchor, node, color: brainDotRgb(node.category) });
    }
    return result;
  }, [nodes]);

  const compact = size.width > 0 && size.width < 560;
  const unit = Math.min(size.width / 2.2, size.height / 2.1) * zoom;
  const cx = size.width / 2;
  const cy = size.height * 0.49;

  const points = useMemo(() => {
    const map = new Map<string, Projected>();
    if (size.width <= 0 || size.height <= 0) return map;
    for (const dot of dots) {
      map.set(
        dot.node.id,
        projectPoint(dot.anchor.pos, yaw, pitch, cx, cy, unit),
      );
    }
    return map;
  }, [dots, yaw, pitch, cx, cy, unit, size.width, size.height]);

  // Far dots first in the DOM, so the nearest dot wins a click when two overlap.
  const orderedDots = useMemo(
    () =>
      [...dots].sort(
        (a, b) =>
          (points.get(a.node.id)?.depth ?? 0) -
          (points.get(b.node.id)?.depth ?? 0),
      ),
    [dots, points],
  );

  const activeId = hoveredId ?? focusedId;
  const activeDot = activeId
    ? (dots.find((dot) => dot.node.id === activeId) ?? null)
    : null;
  const activePoint = activeDot
    ? (points.get(activeDot.node.id) ?? null)
    : null;
  const activeEngineAnchor = useMemo<BrainEngineAnchor | null>(
    () =>
      activeDot ? { ...activeDot.anchor, color: activeDot.color } : null,
    [activeDot],
  );
  const selectedDot = selectedId
    ? (dots.find((dot) => dot.node.id === selectedId) ?? null)
    : null;
  const selectedEngineAnchor = useMemo<BrainEngineAnchor | null>(
    () =>
      selectedDot
        ? { ...selectedDot.anchor, color: selectedDot.color }
        : null,
    [selectedDot],
  );
  const engineAnchors = useMemo<BrainEngineAnchor[]>(
    () => dots.map((dot) => ({ ...dot.anchor, color: dot.color })),
    [dots],
  );

  // Latest values for the engine effect, updated as they change so the
  // engine can be rebuilt for reduced motion without losing its inputs.
  const dataRef = useRef<EngineData>({ anchors: engineAnchors, links });
  const stateRef = useRef<EngineState>({ hover: null, selected: null });
  const viewRef = useRef<ViewState>({
    width: 0,
    height: 0,
    cx: 0,
    cy: 0,
    unit: 0,
    yaw: BRAIN_DEFAULT_YAW,
    pitch: BRAIN_DEFAULT_PITCH,
  });

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const brain = createBrain(canvas, { reduced, pointer: pointerRef });
    if (!brain) return;
    engineRef.current = brain;
    brain.setData(dataRef.current.anchors, dataRef.current.links);
    brain.setHover(stateRef.current.hover);
    brain.setSelected(stateRef.current.selected);
    const view = viewRef.current;
    brain.setFrame(view.width, view.height, view.cx, view.cy, view.unit);
    brain.setOrientation(view.yaw, view.pitch);
    return () => {
      brain.destroy();
      engineRef.current = null;
    };
  }, [reduced]);

  useEffect(() => {
    dataRef.current = { anchors: engineAnchors, links };
    engineRef.current?.setData(engineAnchors, links);
  }, [engineAnchors, links, reduced]);

  useEffect(() => {
    stateRef.current = { ...stateRef.current, hover: activeEngineAnchor };
    engineRef.current?.setHover(activeEngineAnchor);
  }, [activeEngineAnchor, reduced]);

  useEffect(() => {
    stateRef.current = {
      ...stateRef.current,
      selected: selectedEngineAnchor,
    };
    engineRef.current?.setSelected(selectedEngineAnchor);
  }, [selectedEngineAnchor, reduced]);

  useEffect(() => {
    const view: ViewState = {
      width: size.width,
      height: size.height,
      cx,
      cy,
      unit,
      yaw,
      pitch,
    };
    viewRef.current = view;
    const brain = engineRef.current;
    if (!brain) return;
    brain.setFrame(view.width, view.height, view.cx, view.cy, view.unit);
    brain.setOrientation(view.yaw, view.pitch);
  }, [size.width, size.height, cx, cy, unit, yaw, pitch, reduced]);

  // A newly added note sends a ring of light out across the cortex.
  const seenIdsRef = useRef<Set<string> | null>(null);
  useEffect(() => {
    const previous = seenIdsRef.current;
    const current = new Set(dots.map((dot) => dot.node.id));
    seenIdsRef.current = current;
    if (!previous || previous.size === 0) return;
    const fresh = dots.find((dot) => !previous.has(dot.node.id));
    if (fresh && !reduced) engineRef.current?.ripple(fresh.anchor.pos);
  }, [dots, reduced]);

  // The dot whose glowing centre is nearest the pointer. Hover does not rely
  // on whichever button box sits on top, so two dots that line up while the
  // brain is turned never show the wrong note. Near ties go to the dot in
  // front.
  function nearestDot(clientX: number, clientY: number): string | null {
    const element = containerRef.current;
    if (!element) return null;
    const rect = element.getBoundingClientRect();
    const px = clientX - rect.left;
    const py = clientY - rect.top;
    let minDist = Infinity;
    for (const dot of dots) {
      const point = points.get(dot.node.id);
      if (!point) continue;
      const d = Math.hypot(point.x - px, point.y - py);
      if (d < minDist) minDist = d;
    }
    if (minDist > HOVER_RADIUS) return null;
    let nearId: string | null = null;
    let nearDepth = -Infinity;
    for (const dot of dots) {
      const point = points.get(dot.node.id);
      if (!point) continue;
      const d = Math.hypot(point.x - px, point.y - py);
      if (d <= minDist + 3 && point.depth > nearDepth) {
        nearId = dot.node.id;
        nearDepth = point.depth;
      }
    }
    return nearId;
  }

  function handlePointerDown(event: React.PointerEvent<HTMLDivElement>) {
    lastPointerTypeRef.current = event.pointerType;
    if (event.pointerType === "mouse" && event.button !== 0) return;
    const target = event.target as HTMLElement | null;
    if (
      target?.closest("[data-brain-control]") ||
      target?.closest("[data-brain-dot]")
    ) {
      return;
    }
    event.currentTarget.setPointerCapture(event.pointerId);
    dragRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      startYaw: yaw,
      startPitch: pitch,
      moved: false,
    };
    setDragging(true);
    setHoveredId(null);
  }

  function handlePointerMove(event: React.PointerEvent<HTMLDivElement>) {
    if (event.pointerType !== "touch") {
      pointerRef.current = { x: event.clientX, y: event.clientY, on: true };
    }
    const drag = dragRef.current;
    if (drag && drag.pointerId === event.pointerId) {
      const dx = event.clientX - drag.startX;
      const dy = event.clientY - drag.startY;
      if (!drag.moved && Math.hypot(dx, dy) < 4) return;
      drag.moved = true;
      setYaw(drag.startYaw + dx * 0.0075);
      setPitch(Math.max(-1.0, Math.min(1.15, drag.startPitch + dy * 0.0055)));
      return;
    }
    if (event.pointerType === "touch") return;
    const target = event.target as HTMLElement | null;
    const next = target?.closest("[data-brain-control]")
      ? null
      : nearestDot(event.clientX, event.clientY);
    setHoveredId((current) => (current === next ? current : next));
  }

  function endDrag(event: React.PointerEvent<HTMLDivElement>, commit: boolean) {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    dragRef.current = null;
    setDragging(false);
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    if (commit && !drag.moved) {
      setHoveredId(null);
      setFocusedId(null);
    }
  }

  // Hover card placement, clear of the stage edges. In the upper half the
  // card hangs from the dot; in the lower half it stands on it.
  let tipLeft = 0;
  let tipTop: number | undefined;
  let tipBottom: number | undefined;
  if (activePoint && !compact) {
    const pad = 10;
    const gap = 16;
    if (activePoint.x + gap + TIP_WIDTH <= size.width - pad) {
      tipLeft = activePoint.x + gap;
    } else if (activePoint.x - gap - TIP_WIDTH >= pad) {
      tipLeft = activePoint.x - gap - TIP_WIDTH;
    } else {
      tipLeft = Math.max(pad, size.width - pad - TIP_WIDTH);
    }
    if (activePoint.y <= size.height / 2) {
      tipTop = Math.max(pad, activePoint.y - 12);
    } else {
      tipBottom = Math.max(pad, size.height - activePoint.y - 12);
    }
  }

  return (
    <div
      ref={containerRef}
      role="group"
      aria-label="Particle brain. Hover a dot to read its note, click a dot to open it, and drag the background to turn the brain."
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={(event) => endDrag(event, true)}
      onPointerCancel={(event) => endDrag(event, false)}
      onPointerLeave={() => {
        pointerRef.current = { ...pointerRef.current, on: false };
        setHoveredId(null);
      }}
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          setHoveredId(null);
          setFocusedId(null);
        }
      }}
      className={cn(
        fill
          ? "relative h-full min-h-0 w-full flex-1 touch-pan-y select-none overflow-hidden bg-black"
          : "relative h-[clamp(25rem,58vh,30rem)] w-full touch-pan-y select-none overflow-hidden rounded-3xl bg-black lg:h-[clamp(34rem,74vh,54rem)]",
        dragging ? "cursor-grabbing" : "cursor-grab",
      )}
    >
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 h-full w-full"
      />

      <div
        data-brain-control
        className="absolute right-3 top-3 z-[60] flex cursor-default items-center gap-1 rounded-xl border border-white/10 bg-black/50 p-1 backdrop-blur-sm sm:right-4 sm:top-4"
      >
        <button
          type="button"
          aria-label="Zoom in"
          onClick={() =>
            setZoom((current) => Math.min(MAX_ZOOM, current * 1.14))
          }
          className="grid size-8 place-items-center rounded-lg text-white/60 transition-colors hover:bg-white/10 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white/70"
        >
          <Plus aria-hidden="true" className="size-4" />
        </button>
        <button
          type="button"
          aria-label="Zoom out"
          onClick={() =>
            setZoom((current) => Math.max(MIN_ZOOM, current / 1.14))
          }
          className="grid size-8 place-items-center rounded-lg text-white/60 transition-colors hover:bg-white/10 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white/70"
        >
          <Minus aria-hidden="true" className="size-4" />
        </button>
        <button
          type="button"
          aria-label="Reset view"
          onClick={() => {
            setYaw(BRAIN_DEFAULT_YAW);
            setPitch(BRAIN_DEFAULT_PITCH);
            setZoom(1);
          }}
          className="grid size-8 place-items-center rounded-lg text-white/60 transition-colors hover:bg-white/10 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white/70"
        >
          <RotateCcw aria-hidden="true" className="size-4" />
        </button>
      </div>

      {orderedDots.map((dot) => {
        const point = points.get(dot.node.id);
        if (!point) return null;
        const isActive = activeId === dot.node.id;
        const depthRatio = Math.max(
          0,
          Math.min(1, (point.depth + 1.3) / 2.6),
        );
        return (
          <button
            key={dot.node.id}
            type="button"
            data-brain-dot={dot.node.id}
            aria-haspopup="dialog"
            aria-label={`${dot.node.title}. ${BRAIN_CATEGORY_LABELS[dot.node.category]} note, ${BRAIN_SOURCE_LABELS[dot.node.source].toLowerCase()}.`}
            aria-describedby={isActive ? tipId : undefined}
            onFocus={() => {
              setFocusedId(dot.node.id);
              setHoveredId(null);
            }}
            onBlur={() =>
              setFocusedId((current) =>
                current === dot.node.id ? null : current,
              )
            }
            onClick={(event) => {
              // A mouse click opens the dot the hover card describes; touch
              // and keyboard open the dot itself.
              const hovered =
                event.detail > 0 && lastPointerTypeRef.current !== "touch";
              onSelect(hovered ? (hoveredId ?? dot.node.id) : dot.node.id);
            }}
            className="absolute left-0 top-0 grid size-10 cursor-pointer place-items-center rounded-full outline-none focus-visible:ring-2 focus-visible:ring-white/90 focus-visible:ring-offset-2 focus-visible:ring-offset-black sm:size-8"
            style={{
              transform: `translate3d(${point.x.toFixed(1)}px, ${point.y.toFixed(1)}px, 0) translate(-50%, -50%)`,
              zIndex: isActive ? 46 : 20 + Math.round(depthRatio * 24),
            }}
          />
        );
      })}

      {nodes.length === 0 ? (
        <div className="pointer-events-none absolute inset-0 z-30 flex items-center justify-center px-6">
          <div className="max-w-xs rounded-2xl border border-white/10 bg-black/70 px-4 py-3 text-center backdrop-blur-sm">
            <p className="text-sm font-semibold text-white">
              {loading
                ? "Reading your activity history"
                : "Your brain is empty for now"}
            </p>
            <p className="mt-1 text-xs leading-relaxed text-white/60">
              {loading
                ? "Activity facts will appear as dots in a moment."
                : "Use Add detail to add a note, connect intervals.icu to collect activity facts, or ask the AI to remember something."}
            </p>
          </div>
        </div>
      ) : null}

      {fill ? null : compact ? (
        <p className="pointer-events-none absolute inset-x-4 bottom-4 z-30 text-center text-[11px] text-white/60">
          Tap a dot to open it. Drag sideways to turn.
        </p>
      ) : (
        <div className="pointer-events-none absolute inset-x-4 bottom-4 z-30 flex flex-wrap items-end justify-between gap-3">
          <ul className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-white/65">
            {BRAIN_CATEGORIES.map((category) => (
              <li key={category} className="inline-flex items-center gap-1.5">
                <span
                  aria-hidden="true"
                  className="size-1.5 rounded-full"
                  style={{ backgroundColor: BRAIN_DOT_COLORS[category] }}
                />
                {BRAIN_CATEGORY_LABELS[category]}
              </li>
            ))}
          </ul>
          <p className="text-[11px] text-white/60">
            Hover a dot to read it. Click to open. Drag to turn the brain.
          </p>
        </div>
      )}

      {activeDot && activePoint ? (
        <div
          id={tipId}
          role="tooltip"
          className={cn(
            "pointer-events-none z-50 max-h-[calc(100%-1.25rem)] overflow-hidden rounded-xl border border-white/10 bg-neutral-950/95 p-3.5 text-left shadow-[0_18px_40px_-12px_rgb(0_0_0/0.8)] backdrop-blur-md",
            compact
              ? "absolute inset-x-3 bottom-3"
              : "absolute w-[19rem] max-w-[calc(100%-1.25rem)]",
          )}
          style={
            compact
              ? undefined
              : {
                  left: tipLeft,
                  ...(tipTop !== undefined ? { top: tipTop } : {}),
                  ...(tipBottom !== undefined ? { bottom: tipBottom } : {}),
                }
          }
        >
          <div className="flex items-center gap-1.5 text-[11px] font-medium text-white/65">
            <span
              aria-hidden="true"
              className="size-2 shrink-0 rounded-full"
              style={{
                backgroundColor: BRAIN_DOT_COLORS[activeDot.node.category],
              }}
            />
            {BRAIN_CATEGORY_LABELS[activeDot.node.category]}
            <span aria-hidden="true" className="text-white/25">
              ·
            </span>
            {BRAIN_SOURCE_LABELS[activeDot.node.source]}
          </div>
          <p className="mt-1.5 line-clamp-2 text-sm font-semibold leading-snug text-white">
            {activeDot.node.title}
          </p>
          <p className="mt-1 line-clamp-6 whitespace-pre-line text-xs leading-relaxed text-white/75">
            {activeDot.node.detail}
          </p>
          {compact ? null : (
            <p className="mt-2.5 text-[10px] text-white/60">
              Click to open the full note
            </p>
          )}
        </div>
      ) : null}
    </div>
  );
}
