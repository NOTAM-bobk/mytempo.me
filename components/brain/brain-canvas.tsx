"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Minus, Plus, RotateCcw } from "lucide-react";
import {
  BRAIN_SOURCE_LABELS,
  clampBrainCoordinate,
  relaxBrainBoxes,
  type BrainCategory,
  type BrainNode,
  type BrainPosition,
} from "@/lib/brain";
import { cn } from "@/lib/utils";

const FOV = 4.2;
const DEFAULT_YAW = -0.42;
const DEFAULT_PITCH = -0.12;
const MIN_ZOOM = 0.65;
const MAX_ZOOM = 1.7;

const CATEGORY_COLOR: Record<BrainCategory, string> = {
  profile: "var(--primary)",
  training: "var(--sport-run)",
  health: "var(--chart-hr)",
  goals: "var(--zone-4)",
  preferences: "var(--secondary)",
  other: "var(--sport-other)",
};

type Size = { width: number; height: number };
type Projected = { x: number; y: number; depth: number };

function rotatePoint(
  point: BrainPosition,
  yaw: number,
  pitch: number,
): BrainPosition {
  const cosYaw = Math.cos(yaw);
  const sinYaw = Math.sin(yaw);
  const x1 = point.x * cosYaw + point.z * sinYaw;
  const z1 = -point.x * sinYaw + point.z * cosYaw;
  const cosPitch = Math.cos(pitch);
  const sinPitch = Math.sin(pitch);
  const y2 = point.y * cosPitch - z1 * sinPitch;
  const z2 = point.y * sinPitch + z1 * cosPitch;
  return { x: x1, y: y2, z: z2 };
}

function createProjector(
  size: Size,
  yaw: number,
  pitch: number,
  zoom: number,
): (point: BrainPosition) => Projected {
  const scale =
    Math.min(size.width / 3.0, Math.max(size.height, 240) / 2.0) * zoom;
  const centerX = size.width / 2;
  const centerY = size.height / 2;
  return (point) => {
    const rotated = rotatePoint(point, yaw, pitch);
    const perspective = FOV / Math.max(0.6, FOV - rotated.z);
    return {
      x: centerX + rotated.x * scale * perspective,
      y: centerY - rotated.y * scale * perspective,
      depth: rotated.z,
    };
  };
}

/** Screen drag back into world space for the current view rotation. */
function unprojectDelta(
  dx: number,
  dy: number,
  yaw: number,
  pitch: number,
  scale: number,
): BrainPosition {
  if (scale <= 0) return { x: 0, y: 0, z: 0 };
  const vx = dx / scale;
  const vy = -dy / scale;
  const cosPitch = Math.cos(pitch);
  const sinPitch = Math.sin(pitch);
  const y1 = vy * cosPitch;
  const z1 = -vy * sinPitch;
  const cosYaw = Math.cos(yaw);
  const sinYaw = Math.sin(yaw);
  return {
    x: vx * cosYaw - z1 * sinYaw,
    y: y1,
    z: vx * sinYaw + z1 * cosYaw,
  };
}

type Curve = BrainPosition[];

/** Wireframe of two brain lobes: latitude rings and longitude loops. */
function buildWireframe(): Curve[] {
  const curves: Curve[] = [];
  const steps = 30;
  const radii = { rx: 0.45, ry: 0.68, rz: 0.6 };
  const centerY = 0.02;
  for (const centerX of [-0.34, 0.34]) {
    for (const lat of [-0.7, -0.35, 0, 0.35, 0.7]) {
      const ring = Math.sqrt(Math.max(0, 1 - lat * lat));
      const curve: Curve = [];
      for (let index = 0; index <= steps; index += 1) {
        const angle = (index / steps) * Math.PI * 2;
        curve.push({
          x: centerX + radii.rx * ring * Math.cos(angle),
          y: centerY + radii.ry * lat,
          z: radii.rz * ring * Math.sin(angle),
        });
      }
      curves.push(curve);
    }
    for (let meridian = 0; meridian < 8; meridian += 1) {
      const longitude = (meridian / 8) * Math.PI;
      const curve: Curve = [];
      for (let index = 0; index <= steps; index += 1) {
        const angle = (index / steps) * Math.PI * 2;
        curve.push({
          x:
            centerX +
            radii.rx * Math.cos(angle) * Math.cos(longitude),
          y: centerY + radii.ry * Math.sin(angle),
          z: radii.rz * Math.cos(angle) * Math.sin(longitude),
        });
      }
      curves.push(curve);
    }
  }
  // Thin bridge joining the two lobes at the center.
  for (const lat of [-0.45, 0, 0.45]) {
    const ring = Math.sqrt(Math.max(0, 1 - lat * lat));
    const curve: Curve = [];
    for (let index = 0; index <= steps; index += 1) {
      const angle = (index / steps) * Math.PI * 2;
      curve.push({
        x: 0.12 * Math.cos(angle),
        y: centerY + 0.64 * lat,
        z: 0.16 * ring * Math.sin(angle),
      });
    }
    curves.push(curve);
  }
  return curves;
}

const WIREFRAME = buildWireframe();

type DragState =
  | {
      kind: "orbit";
      pointerId: number;
      startX: number;
      startY: number;
      startYaw: number;
      startPitch: number;
      moved: boolean;
    }
  | {
      kind: "node";
      pointerId: number;
      nodeId: string;
      startX: number;
      startY: number;
      startPosition: BrainPosition;
      moved: boolean;
      finalPosition?: BrainPosition;
    };

/**
 * Interactive 3D brain canvas. Drag the background to turn the brain, drag a
 * note box to move it, and click a note to open its details.
 */
export function BrainCanvas({
  nodes,
  links,
  selectedId,
  onSelect,
  onMove,
}: {
  nodes: readonly BrainNode[];
  links: readonly { a: string; b: string }[];
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  onMove: (id: string, position: BrainPosition) => void;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<DragState | null>(null);
  const suppressClickRef = useRef(false);
  const [size, setSize] = useState<Size>({ width: 0, height: 0 });
  const [yaw, setYaw] = useState(DEFAULT_YAW);
  const [pitch, setPitch] = useState(DEFAULT_PITCH);
  const [zoom, setZoom] = useState(1);
  const [dragOverride, setDragOverride] = useState<{
    id: string;
    position: BrainPosition;
  } | null>(null);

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

  const displayNodes = useMemo(
    () =>
      nodes.map((node) =>
        dragOverride && dragOverride.id === node.id
          ? { ...node, position: dragOverride.position }
          : node,
      ),
    [dragOverride, nodes],
  );

  const compact = size.width > 0 && size.width < 560;
  const narrow = compact && size.width < 320;

  const view = useMemo(() => {
    if (size.width <= 0 || size.height <= 0) return null;
    const project = createProjector(size, yaw, pitch, zoom);
    const wire = WIREFRAME.map((curve) => {
      let depthSum = 0;
      const points: string[] = [];
      for (const point of curve) {
        const projected = project(point);
        depthSum += projected.depth;
        points.push(`${projected.x.toFixed(1)},${projected.y.toFixed(1)}`);
      }
      const averageDepth = depthSum / curve.length;
      const front = Math.max(0, Math.min(1, (averageDepth + 1.1) / 2.2));
      return {
        points: points.join(" "),
        front: front > 0.5,
        opacity: 0.16 + front * 0.3,
      };
    });

    // Keep boxes inside the canvas, clear of the controls and the hint line,
    // then push them apart so every note stays visible and clickable.
    const halfWidth = narrow ? 40 : compact ? 46 : 62;
    const halfHeight = compact ? 19 : 22;
    const projectedNodes = displayNodes.map((node) => {
      const point = project(node.position);
      const depthRatio = Math.max(0, Math.min(1, (point.depth + 1.3) / 2.6));
      return {
        id: node.id,
        node,
        x: point.x,
        y: point.y,
        depth: point.depth,
        depthRatio,
      };
    });
    const placed = relaxBrainBoxes(
      projectedNodes,
      {
        left: 0,
        top: 56,
        right: size.width,
        bottom: size.height - 34,
      },
      { halfWidth, halfHeight, gap: 6 },
    ).sort((a, b) => a.depth - b.depth);
    const placedById = new Map(placed.map((item) => [item.node.id, item]));
    const edges = links
      .map((link) => {
        const from = placedById.get(link.a);
        const to = placedById.get(link.b);
        if (!from || !to) return null;
        const average = (from.depthRatio + to.depthRatio) / 2;
        return {
          key: `${link.a}|${link.b}`,
          x1: from.x,
          y1: from.y,
          x2: to.x,
          y2: to.y,
          opacity: 0.18 + average * 0.34,
          active:
            selectedId === link.a || selectedId === link.b,
        };
      })
      .filter((edge): edge is NonNullable<typeof edge> => edge !== null);
    return { wire, placed, edges };
  }, [compact, displayNodes, links, narrow, pitch, selectedId, size, yaw, zoom]);

  function handlePointerDown(event: React.PointerEvent<HTMLDivElement>) {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    const target = event.target as HTMLElement | null;
    if (target?.closest("[data-brain-control]")) return;
    const nodeElement = target?.closest<HTMLElement>("[data-brain-node]");
    const nodeId = nodeElement?.dataset.brainNode ?? null;
    const node = nodeId
      ? displayNodes.find((item) => item.id === nodeId)
      : undefined;
    event.currentTarget.setPointerCapture(event.pointerId);
    if (node) {
      dragRef.current = {
        kind: "node",
        pointerId: event.pointerId,
        nodeId: node.id,
        startX: event.clientX,
        startY: event.clientY,
        startPosition: node.position,
        moved: false,
      };
    } else {
      dragRef.current = {
        kind: "orbit",
        pointerId: event.pointerId,
        startX: event.clientX,
        startY: event.clientY,
        startYaw: yaw,
        startPitch: pitch,
        moved: false,
      };
    }
  }

  function handlePointerMove(event: React.PointerEvent<HTMLDivElement>) {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    const dx = event.clientX - drag.startX;
    const dy = event.clientY - drag.startY;
    if (!drag.moved && Math.hypot(dx, dy) < 5) return;
    drag.moved = true;
    if (drag.kind === "orbit") {
      setYaw(drag.startYaw + dx * 0.008);
      setPitch(Math.max(-1.15, Math.min(1.15, drag.startPitch + dy * 0.006)));
      return;
    }
    const scale =
      Math.min(size.width / 3.0, Math.max(size.height, 240) / 2.0) * zoom;
    const delta = unprojectDelta(dx, dy, yaw, pitch, scale);
    const next = {
      x: clampBrainCoordinate(drag.startPosition.x + delta.x),
      y: clampBrainCoordinate(drag.startPosition.y + delta.y),
      z: clampBrainCoordinate(drag.startPosition.z + delta.z),
    };
    drag.finalPosition = next;
    setDragOverride({ id: drag.nodeId, position: next });
  }

  function endDrag(event: React.PointerEvent<HTMLDivElement>, commit: boolean) {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    dragRef.current = null;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    if (drag.kind === "orbit") {
      if (commit && !drag.moved) onSelect(null);
      return;
    }
    if (!commit) {
      setDragOverride(null);
      return;
    }
    if (drag.moved) {
      setDragOverride(null);
      suppressClickRef.current = true;
      window.setTimeout(() => {
        suppressClickRef.current = false;
      }, 0);
      if (drag.finalPosition) onMove(drag.nodeId, drag.finalPosition);
    } else {
      onSelect(drag.nodeId);
    }
  }

  return (
    <div
      ref={containerRef}
      role="application"
      aria-label="3D Athlete Brain. Drag the background to turn it, drag a note to move it, and click a note to open it."
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={(event) => endDrag(event, true)}
      onPointerCancel={(event) => endDrag(event, false)}
      className="relative h-[clamp(31rem,68vh,48rem)] w-full touch-none select-none overflow-hidden rounded-2xl border border-outline bg-[radial-gradient(75%_85%_at_50%_45%,color-mix(in_oklab,var(--primary)_11%,var(--surface))_0%,var(--surface)_70%)] lg:h-[clamp(36rem,74vh,54rem)]"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-surface to-transparent"
      />

      <div
        data-brain-control
        className="absolute right-3 top-3 z-[60] flex items-center gap-1 rounded-xl border border-outline bg-surface/90 p-1 shadow-panel backdrop-blur-sm"
      >
        <button
          type="button"
          aria-label="Zoom in"
          onClick={() =>
            setZoom((current) => Math.min(MAX_ZOOM, current * 1.14))
          }
          className="grid size-8 place-items-center rounded-lg text-muted transition-colors hover:bg-surface-muted hover:text-on-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        >
          <Plus aria-hidden="true" className="size-4" />
        </button>
        <button
          type="button"
          aria-label="Zoom out"
          onClick={() =>
            setZoom((current) => Math.max(MIN_ZOOM, current / 1.14))
          }
          className="grid size-8 place-items-center rounded-lg text-muted transition-colors hover:bg-surface-muted hover:text-on-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        >
          <Minus aria-hidden="true" className="size-4" />
        </button>
        <button
          type="button"
          aria-label="Reset view"
          onClick={() => {
            setYaw(DEFAULT_YAW);
            setPitch(DEFAULT_PITCH);
            setZoom(1);
          }}
          className="grid size-8 place-items-center rounded-lg text-muted transition-colors hover:bg-surface-muted hover:text-on-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        >
          <RotateCcw aria-hidden="true" className="size-4" />
        </button>
      </div>

      {view ? (
        <>
          <svg
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 size-full"
            width={size.width}
            height={size.height}
          >
            <g fill="none" strokeLinecap="round" strokeLinejoin="round">
              {view.wire.map((line, index) => (
                <polyline
                  key={index}
                  points={line.points}
                  stroke="var(--outline-strong)"
                  strokeWidth={line.front ? 1.25 : 0.85}
                  strokeOpacity={line.opacity}
                />
              ))}
            </g>
            <g fill="none" strokeLinecap="round">
              {view.edges.map((edge) => (
                <line
                  key={edge.key}
                  x1={edge.x1}
                  y1={edge.y1}
                  x2={edge.x2}
                  y2={edge.y2}
                  stroke={
                    edge.active
                      ? "var(--primary)"
                      : "color-mix(in oklab, var(--primary) 55%, var(--outline-strong))"
                  }
                  strokeWidth={edge.active ? 1.8 : 1.1}
                  strokeOpacity={edge.active ? 0.85 : edge.opacity}
                />
              ))}
            </g>
          </svg>

          {view.placed.map(({ node, x, y, depthRatio }) => {
            const selected = node.id === selectedId;
            return (
              <button
                key={node.id}
                type="button"
                data-brain-node={node.id}
                aria-pressed={selected}
                aria-label={`${node.title}. ${BRAIN_SOURCE_LABELS[node.source]}. Drag to move, or open details.`}
                title={`${node.title} — ${BRAIN_SOURCE_LABELS[node.source]}`}
                onClick={(event) => {
                  if (suppressClickRef.current) {
                    event.preventDefault();
                    return;
                  }
                  onSelect(node.id);
                }}
                className={cn(
                  "absolute left-0 top-0 cursor-grab touch-none rounded-xl border text-left shadow-panel backdrop-blur-[2px] transition-[border-color,box-shadow,opacity] duration-150 active:cursor-grabbing",
                  narrow
                    ? "w-[4.5rem] px-1 py-1"
                    : compact
                      ? "w-[5.25rem] px-1.5 py-1"
                      : "w-[7.25rem] px-2.5 py-1.5",
                  selected
                    ? "border-primary bg-surface ring-2 ring-primary/35"
                    : "border-outline bg-[color-mix(in_oklab,var(--surface)_84%,transparent)] hover:border-outline-strong",
                )}
                style={{
                  transform: `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) translate(-50%, -50%) scale(${(0.86 + depthRatio * 0.2).toFixed(3)})`,
                  zIndex: selected ? 55 : 10 + Math.round(depthRatio * 40),
                  opacity: (0.8 + depthRatio * 0.2).toFixed(2),
                }}
              >
                <span
                  className={cn(
                    "flex min-w-0 gap-1.5",
                    compact ? "items-start" : "items-center",
                  )}
                >
                  <span
                    aria-hidden="true"
                    className={cn(
                      "shrink-0 rounded-full",
                      compact ? "mt-[3px] size-1.5" : "size-2",
                    )}
                    style={{
                      backgroundColor: CATEGORY_COLOR[node.category],
                    }}
                  />
                  <span
                    className={cn(
                      "min-w-0 font-semibold leading-tight text-on-surface",
                      compact
                        ? "line-clamp-2 break-words text-[10px]"
                        : "truncate text-xs",
                    )}
                  >
                    {node.title}
                  </span>
                </span>
                {compact ? null : (
                  <span className="mt-0.5 block truncate pl-3.5 text-[10px] leading-tight text-muted">
                    {BRAIN_SOURCE_LABELS[node.source]}
                  </span>
                )}
              </button>
            );
          })}
        </>
      ) : null}

      {nodes.length === 0 ? (
        <div className="pointer-events-none absolute inset-0 z-30 flex items-center justify-center px-6">
          <div className="max-w-xs rounded-2xl border border-outline bg-surface/90 px-4 py-3 text-center shadow-panel backdrop-blur-sm">
            <p className="text-sm font-semibold text-on-surface">
              Your brain is empty for now
            </p>
            <p className="mt-1 text-xs leading-relaxed text-muted">
              Use Add detail at the top, connect intervals.icu to collect
              activity facts, or ask the AI to remember something.
            </p>
          </div>
        </div>
      ) : null}

      <p
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-2.5 z-30 px-3 text-center text-[0.68rem] text-muted"
      >
        Drag to turn the brain. Drag a box to move it. Click a box to open it.
      </p>
    </div>
  );
}
