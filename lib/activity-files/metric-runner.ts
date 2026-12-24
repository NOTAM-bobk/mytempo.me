import type {
  CustomMetricInput,
  CustomMetricPoint,
  CustomMetricResult,
} from "@/lib/activity-files/custom-metrics";
import { CUSTOM_METRIC_SERIES_MAX_POINTS } from "@/lib/activity-files/custom-metrics";

/**
 * Client-side runner for programmable metrics.
 *
 * Formulas never run in the app's own JavaScript context. They run inside a
 * hidden, sandboxed iframe served from `/api/activity-files/metric-sandbox`.
 * That document has its own strict CSP (no network, no images, no styles)
 * and the `sandbox="allow-scripts"` attribute, so it has an opaque origin and
 * cannot touch the app's cookies or DOM. The parent enforces a hard timeout
 * and replaces the frame when a formula hangs.
 */

const SANDBOX_URL = "/api/activity-files/metric-sandbox";
const READY_TIMEOUT_MS = 6_000;
const RUN_TIMEOUT_MS = 4_500;

type SandboxReply =
  | { type: "ready" }
  | { type: "result"; id: number; result: unknown }
  | { type: "error"; id: number; message: string };

type PendingRun = {
  resolve: (result: CustomMetricResult) => void;
  reject: (error: Error) => void;
  timer: number;
};

let frame: HTMLIFrameElement | null = null;
let readyPromise: Promise<HTMLIFrameElement> | null = null;
let listenerAttached = false;
let requestId = 0;
const pendingRuns = new Map<number, PendingRun>();

function toError(value: unknown, fallback: string): Error {
  if (typeof value === "string" && value.trim().length > 0) {
    return new Error(value.slice(0, 300));
  }
  return new Error(fallback);
}

function validateResult(raw: unknown): CustomMetricResult {
  if (!raw || typeof raw !== "object") {
    throw new Error("The formula returned an unexpected result.");
  }
  const record = raw as { kind?: unknown; value?: unknown; points?: unknown };
  if (record.kind === "number") {
    if (typeof record.value !== "number" || !Number.isFinite(record.value)) {
      throw new Error("The formula returned a number that is not finite.");
    }
    return { kind: "number", value: record.value };
  }
  if (record.kind === "series") {
    if (!Array.isArray(record.points)) {
      throw new Error("The formula returned a chart without points.");
    }
    const points: CustomMetricPoint[] = [];
    for (const item of record.points) {
      if (points.length >= CUSTOM_METRIC_SERIES_MAX_POINTS) break;
      if (!item || typeof item !== "object") continue;
      const point = item as { x?: unknown; y?: unknown };
      if (
        typeof point.x === "number" &&
        Number.isFinite(point.x) &&
        typeof point.y === "number" &&
        Number.isFinite(point.y)
      ) {
        points.push({ x: point.x, y: point.y });
      }
    }
    if (points.length < 2) {
      throw new Error("A chart formula must return at least 2 points with numeric x and y.");
    }
    return { kind: "series", points };
  }
  throw new Error("The formula must return a number or an array of points.");
}

function disposeSandbox(): void {
  const current = frame;
  frame = null;
  readyPromise = null;
  if (current) current.remove();
  for (const [id, entry] of pendingRuns) {
    pendingRuns.delete(id);
    window.clearTimeout(entry.timer);
    entry.reject(new Error("The formula took too long and was stopped."));
  }
}

function attachListener(): void {
  if (listenerAttached || typeof window === "undefined") return;
  listenerAttached = true;
  window.addEventListener("message", (event: MessageEvent) => {
    if (!frame || event.source !== frame.contentWindow) return;
    const data = event.data as SandboxReply | null;
    if (!data || typeof data !== "object") return;
    if (data.type !== "result" && data.type !== "error") return;
    const entry = pendingRuns.get(data.id);
    if (!entry) return;
    pendingRuns.delete(data.id);
    window.clearTimeout(entry.timer);
    if (data.type === "error") {
      entry.reject(toError(data.message, "The formula failed."));
      return;
    }
    try {
      entry.resolve(validateResult(data.result));
    } catch (error) {
      entry.reject(
        error instanceof Error
          ? error
          : toError(null, "The formula returned an unexpected result."),
      );
    }
  });
}

function startSandbox(): Promise<HTMLIFrameElement> {
  attachListener();
  return new Promise<HTMLIFrameElement>((resolve, reject) => {
    const element = document.createElement("iframe");
    element.setAttribute("sandbox", "allow-scripts");
    element.setAttribute("aria-hidden", "true");
    element.tabIndex = -1;
    element.title = "Metric sandbox";
    element.style.position = "fixed";
    element.style.width = "0";
    element.style.height = "0";
    element.style.border = "0";
    element.style.opacity = "0";
    element.style.pointerEvents = "none";
    let settled = false;
    const timer = window.setTimeout(() => {
      if (settled) return;
      settled = true;
      window.removeEventListener("message", onMessage);
      element.remove();
      reject(
        new Error("The formula sandbox did not start. Reload the page and try again."),
      );
    }, READY_TIMEOUT_MS);
    function onMessage(event: MessageEvent) {
      if (event.source !== element.contentWindow) return;
      const data = event.data as { type?: unknown } | null;
      if (!data || data.type !== "ready") return;
      settled = true;
      window.clearTimeout(timer);
      window.removeEventListener("message", onMessage);
      resolve(element);
    }
    window.addEventListener("message", onMessage);
    element.src = SANDBOX_URL;
    document.body.appendChild(element);
  });
}

function getSandbox(): Promise<HTMLIFrameElement> {
  if (frame) return Promise.resolve(frame);
  if (!readyPromise) {
    readyPromise = startSandbox()
      .then((element) => {
        frame = element;
        return element;
      })
      .catch((error: unknown) => {
        readyPromise = null;
        throw error instanceof Error
          ? error
          : new Error("The formula sandbox did not start.");
      });
  }
  return readyPromise;
}

/** Run one formula against one file's streams in the sandbox. */
export async function runCustomMetric(input: {
  code: string;
  fit: CustomMetricInput["fit"];
  summary: Record<string, unknown>;
  timeoutMs?: number;
}): Promise<CustomMetricResult> {
  if (typeof window === "undefined" || typeof document === "undefined") {
    throw new Error("Formulas run in the browser only.");
  }
  const element = await getSandbox();
  const id = (requestId += 1);
  const timeoutMs = Math.min(10_000, Math.max(500, input.timeoutMs ?? RUN_TIMEOUT_MS));

  return new Promise<CustomMetricResult>((resolve, reject) => {
    const timer = window.setTimeout(() => {
      pendingRuns.delete(id);
      disposeSandbox();
      reject(new Error("The formula took too long and was stopped."));
    }, timeoutMs);
    pendingRuns.set(id, { resolve, reject, timer });
    try {
      element.contentWindow?.postMessage(
        {
          type: "run",
          id,
          code: input.code,
          fit: input.fit,
          summary: input.summary,
        },
        "*",
      );
    } catch {
      pendingRuns.delete(id);
      window.clearTimeout(timer);
      reject(new Error("The formula could not be sent to the sandbox."));
    }
  });
}

/** Remove the hidden sandbox frame (used when the page unmounts). */
export function disposeMetricSandbox(): void {
  if (typeof window === "undefined") return;
  disposeSandbox();
}
