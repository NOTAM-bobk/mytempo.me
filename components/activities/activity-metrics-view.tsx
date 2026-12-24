"use client";

import {
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import {
  ChartLine,
  Check,
  Code2,
  Copy,
  LoaderCircle,
  Play,
  Plus,
  Trash2,
} from "lucide-react";
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { ActivityFilesTabs } from "@/components/activities/activity-files-tabs";
import { DataError } from "@/components/app/data-error";
import { ChartTooltipCard } from "@/components/fitness/chart-tooltip";
import { Button } from "@/components/ui/button";
import { InlineAlert } from "@/components/ui/inline-alert";
import { MascotBadge } from "@/components/ui/mascot";
import {
  useActivityFilesOverview,
  useActivityFileStreamsMany,
} from "@/hooks/use-activity-files";
import {
  CUSTOM_METRICS_STORAGE_KEY,
  CUSTOM_METRIC_AI_PROMPT,
  CUSTOM_METRIC_CODE_MAX,
  CUSTOM_METRIC_DESCRIPTION_MAX,
  CUSTOM_METRIC_EXAMPLES,
  CUSTOM_METRIC_NAME_MAX,
  CUSTOM_METRIC_UNIT_MAX,
  MAX_CUSTOM_METRICS,
  parseStoredCustomMetrics,
  serializeCustomMetrics,
  type CustomMetric,
  type CustomMetricResult,
} from "@/lib/activity-files/custom-metrics";
import {
  disposeMetricSandbox,
  runCustomMetric,
} from "@/lib/activity-files/metric-runner";
import {
  interpolateAt,
  overlayColorVar,
} from "@/lib/activity-files/overlay";
import type {
  ActivityFileStreamsResponse,
  ActivityFileSummary,
} from "@/lib/activity-files/types";
import { formatDuration } from "@/lib/units";
import { cn } from "@/lib/utils";

const MAX_RESULT_FILES = 4;
const SERIES_GRID_POINTS = 200;
const METRICS_CHANGE_EVENT = "splitline:custom-metrics-changed";

function subscribeMetrics(onChange: () => void): () => void {
  window.addEventListener("storage", onChange);
  window.addEventListener(METRICS_CHANGE_EVENT, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(METRICS_CHANGE_EVENT, onChange);
  };
}

function readStoredMetricsRaw(): string {
  try {
    return localStorage.getItem(CUSTOM_METRICS_STORAGE_KEY) ?? "";
  } catch {
    return "";
  }
}
const numberFormat = new Intl.NumberFormat("en-US", {
  maximumFractionDigits: 2,
});

type MetricRunResult = {
  fileId: string;
  fileTitle: string;
  result: CustomMetricResult;
};

function formatNumber(value: number): string {
  if (Number.isInteger(value)) return numberFormat.format(value);
  return numberFormat.format(Math.round(value * 100) / 100);
}

function formatSeriesX(value: number, looksLikeSeconds: boolean): string {
  if (looksLikeSeconds) return formatDuration(Math.max(0, Math.round(value)));
  return Math.abs(value) >= 100 ? formatNumber(Math.round(value)) : formatNumber(value);
}

function buildSeriesRows(
  results: readonly MetricRunResult[],
): {
  rows: Array<Record<string, number | null>>;
  keys: Array<{ key: string; label: string; color: string }>;
  minX: number;
  maxX: number;
  looksLikeSeconds: boolean;
} {
  const seriesResults = results.filter(
    (
      item,
    ): item is MetricRunResult & {
      result: Extract<CustomMetricResult, { kind: "series" }>;
    } => item.result.kind === "series" && item.result.points.length >= 2,
  );
  if (seriesResults.length === 0) {
    return { rows: [], keys: [], minX: 0, maxX: 1, looksLikeSeconds: false };
  }
  let minX = Infinity;
  let maxX = -Infinity;
  for (const item of seriesResults) {
    for (const point of item.result.points) {
      if (point.x < minX) minX = point.x;
      if (point.x > maxX) maxX = point.x;
    }
  }
  if (!Number.isFinite(minX) || !Number.isFinite(maxX) || maxX <= minX) {
    maxX = minX + 1;
  }
  const looksLikeSeconds = maxX >= 60 && maxX <= 7 * 86_400;

  const keys = seriesResults.map((item, index) => ({
    key: `s${index}`,
    label: item.fileTitle,
    color: overlayColorVar(index),
  }));
  const prepared = seriesResults.map((item) => {
    const points = [...item.result.points].sort((a, b) => a.x - b.x);
    const xs: number[] = [];
    const ys: number[] = [];
    for (const point of points) {
      const last = xs[xs.length - 1];
      if (last !== undefined && point.x <= last) continue;
      xs.push(point.x);
      ys.push(point.y);
    }
    return { xs, ys };
  });

  const rows: Array<Record<string, number | null>> = [];
  for (let step = 0; step < SERIES_GRID_POINTS; step += 1) {
    const x = minX + ((maxX - minX) * step) / (SERIES_GRID_POINTS - 1);
    const row: Record<string, number | null> = { x };
    prepared.forEach((data, index) => {
      const value = interpolateAt(data.xs, data.ys, x);
      row[`s${index}`] = value === null ? null : Math.round(value * 100) / 100;
    });
    rows.push(row);
  }
  return { rows, keys, minX, maxX, looksLikeSeconds };
}

type SeriesTooltipProps = {
  active?: boolean;
  payload?: ReadonlyArray<{ payload?: Record<string, number | null> }>;
  keys: Array<{ key: string; label: string; color: string }>;
  unit: string;
  looksLikeSeconds: boolean;
};

function SeriesTooltip({
  active,
  payload,
  keys,
  unit,
  looksLikeSeconds,
}: SeriesTooltipProps) {
  const row = active ? payload?.[0]?.payload : undefined;
  if (!row || typeof row.x !== "number") return null;
  return (
    <ChartTooltipCard
      title={`x ${formatSeriesX(row.x, looksLikeSeconds)}`}
      subtitle={unit ? `Value in ${unit}` : "Formula output"}
      items={keys.map((item) => {
        const value = row[item.key];
        return {
          key: item.key,
          label: item.label,
          value:
            typeof value === "number"
              ? `${formatNumber(value)}${unit ? ` ${unit}` : ""}`
              : "—",
          color: item.color,
        };
      })}
    />
  );
}

function MetricFilePicker({
  files,
  selectedIds,
  onToggle,
  disabled,
}: {
  files: readonly ActivityFileSummary[];
  selectedIds: readonly string[];
  onToggle: (fileId: string) => void;
  disabled: boolean;
}) {
  if (files.length === 0) {
    return (
      <p className="rounded-2xl border border-dashed border-outline px-4 py-4 text-xs leading-relaxed text-muted">
        No ready activity files yet. Upload a FIT, GPX, or TCX file in Activity
        files first, then run formulas on it here.
      </p>
    );
  }
  return (
    <ul className="space-y-1.5">
      {files.map((file) => {
        const selected = selectedIds.includes(file.id);
        const atLimit = selectedIds.length >= MAX_RESULT_FILES;
        return (
          <li key={file.id}>
            <button
              type="button"
              onClick={() => onToggle(file.id)}
              aria-pressed={selected}
              disabled={disabled || (!selected && atLimit)}
              className={cn(
                "flex w-full items-center gap-3 rounded-xl border px-3 py-2.5 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-50",
                selected
                  ? "border-primary/40 bg-surface-muted"
                  : "border-outline bg-surface hover:bg-surface-muted/60",
              )}
            >
              <span
                aria-hidden="true"
                className={cn(
                  "grid size-5 shrink-0 place-items-center rounded-md border",
                  selected
                    ? "border-primary bg-primary text-on-primary"
                    : "border-outline-strong",
                )}
              >
                {selected ? <Check className="size-3.5" strokeWidth={2.5} /> : null}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium text-on-surface">
                  {file.title}
                </span>
                <span className="mt-0.5 block truncate text-xs text-muted">
                  {[
                    file.startedAtLocal ? file.startedAtLocal.slice(0, 10) : null,
                    formatDuration(file.movingTimeSeconds ?? file.durationSeconds),
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </span>
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

export function ActivityMetricsView() {
  const overviewQuery = useActivityFilesOverview();
  const storedMetricsRaw = useSyncExternalStore(
    subscribeMetrics,
    readStoredMetricsRaw,
    () => "",
  );
  const metrics = useMemo<CustomMetric[]>(
    () => parseStoredCustomMetrics(storedMetricsRaw || null),
    [storedMetricsRaw],
  );
  const [storageError, setStorageError] = useState<string | null>(null);
  const [promptCopied, setPromptCopied] = useState(false);
  const [promptFailed, setPromptFailed] = useState(false);
  const promptTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [unit, setUnit] = useState("");
  const [code, setCode] = useState(CUSTOM_METRIC_EXAMPLES[0]?.code ?? "");
  const [formError, setFormError] = useState<string | null>(null);
  const [confirmingDelete, setConfirmingDelete] = useState(false);

  const [selectedMetricId, setSelectedMetricId] = useState<string | null>(null);
  const [selectedFileIds, setSelectedFileIds] = useState<string[]>([]);
  const [results, setResults] = useState<MetricRunResult[] | null>(null);
  const [resultMetricName, setResultMetricName] = useState<string>("");
  const [resultUnit, setResultUnit] = useState<string>("");
  const [runError, setRunError] = useState<string | null>(null);
  const [running, setRunning] = useState(false);

  const formRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    return () => {
      disposeMetricSandbox();
      if (promptTimerRef.current) clearTimeout(promptTimerRef.current);
    };
  }, []);

  async function handleCopyPrompt() {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(CUSTOM_METRIC_AI_PROMPT);
      } else {
        const input = document.createElement("textarea");
        input.value = CUSTOM_METRIC_AI_PROMPT;
        input.setAttribute("readonly", "");
        input.style.position = "fixed";
        input.style.opacity = "0";
        document.body.appendChild(input);
        input.select();
        const ok = document.execCommand("copy");
        document.body.removeChild(input);
        if (!ok) throw new Error("Copy failed");
      }
      setPromptFailed(false);
      setPromptCopied(true);
      if (promptTimerRef.current) clearTimeout(promptTimerRef.current);
      promptTimerRef.current = setTimeout(() => setPromptCopied(false), 1800);
    } catch {
      setPromptFailed(true);
      setPromptCopied(false);
    }
  }

  function persist(next: CustomMetric[]) {
    try {
      localStorage.setItem(CUSTOM_METRICS_STORAGE_KEY, serializeCustomMetrics(next));
      setStorageError(null);
      window.dispatchEvent(new Event(METRICS_CHANGE_EVENT));
    } catch {
      setStorageError("This browser blocked local storage. The metric cannot be saved.");
    }
  }

  const readyFiles = useMemo<ActivityFileSummary[]>(
    () =>
      overviewQuery.data && overviewQuery.data.available
        ? overviewQuery.data.files.filter((file) => file.status === "ready")
        : [],
    [overviewQuery.data],
  );
  const activeFileIds = useMemo(
    () =>
      selectedFileIds.filter((id) => readyFiles.some((file) => file.id === id)),
    [selectedFileIds, readyFiles],
  );
  const streamsQueries = useActivityFileStreamsMany(activeFileIds, true);

  const seriesModel = useMemo(
    () => (results ? buildSeriesRows(results) : null),
    [results],
  );

  function startNewMetric(example?: (typeof CUSTOM_METRIC_EXAMPLES)[number]) {
    setEditingId(null);
    setName(example?.name ?? "");
    setDescription(example?.description ?? "");
    setUnit(example?.unit ?? "");
    setCode(example?.code ?? "");
    setFormError(null);
    setConfirmingDelete(false);
    formRef.current?.scrollIntoView({ block: "start", behavior: "smooth" });
  }

  function editMetric(metric: CustomMetric) {
    setEditingId(metric.id);
    setName(metric.name);
    setDescription(metric.description);
    setUnit(metric.unit);
    setCode(metric.code);
    setFormError(null);
    setConfirmingDelete(false);
    setSelectedMetricId(metric.id);
    formRef.current?.scrollIntoView({ block: "start", behavior: "smooth" });
  }

  function handleSave() {
    const cleanName = name.replace(/\s+/g, " ").trim();
    const cleanDescription = description.replace(/\s+/g, " ").trim();
    const cleanUnit = unit.trim();
    if (cleanName.length === 0) {
      setFormError("Give the metric a name.");
      return;
    }
    if (cleanName.length > CUSTOM_METRIC_NAME_MAX) {
      setFormError(`Keep the name to ${CUSTOM_METRIC_NAME_MAX} characters or fewer.`);
      return;
    }
    if (cleanDescription.length > CUSTOM_METRIC_DESCRIPTION_MAX) {
      setFormError(
        `Keep the description to ${CUSTOM_METRIC_DESCRIPTION_MAX} characters or fewer.`,
      );
      return;
    }
    if (cleanUnit.length > CUSTOM_METRIC_UNIT_MAX) {
      setFormError(`Keep the unit to ${CUSTOM_METRIC_UNIT_MAX} characters or fewer.`);
      return;
    }
    if (code.trim().length === 0) {
      setFormError("Add a JavaScript formula before saving.");
      return;
    }
    if (code.length > CUSTOM_METRIC_CODE_MAX) {
      setFormError(`Keep the formula to ${CUSTOM_METRIC_CODE_MAX} characters or fewer.`);
      return;
    }
    if (!editingId && metrics.length >= MAX_CUSTOM_METRICS) {
      setFormError(`You can keep up to ${MAX_CUSTOM_METRICS} metrics. Delete one first.`);
      return;
    }
    const now = new Date().toISOString();
    const saved: CustomMetric = {
      id: editingId ?? crypto.randomUUID(),
      name: cleanName,
      description: cleanDescription,
      unit: cleanUnit,
      code,
      updatedAt: now,
    };
    const next = editingId
      ? metrics.map((item) => (item.id === editingId ? saved : item))
      : [...metrics, saved];
    persist(next);
    setEditingId(saved.id);
    setSelectedMetricId(saved.id);
    setFormError(null);
  }

  function handleDelete() {
    if (!editingId) return;
    const next = metrics.filter((item) => item.id !== editingId);
    persist(next);
    if (selectedMetricId === editingId) setSelectedMetricId(null);
    setEditingId(null);
    setConfirmingDelete(false);
    setResults(null);
    startNewMetric();
  }

  function toggleFile(fileId: string) {
    setSelectedFileIds((current) => {
      if (current.includes(fileId)) return current.filter((id) => id !== fileId);
      if (current.length >= MAX_RESULT_FILES) return current;
      return [...current, fileId];
    });
  }

  async function handleRun() {
    if (running) return;
    setRunError(null);
    const metric = selectedMetricId
      ? metrics.find((item) => item.id === selectedMetricId) ?? null
      : null;
    if (!metric) {
      setRunError("Save or pick a metric first.");
      return;
    }
    if (activeFileIds.length === 0) {
      setRunError("Choose at least one ready activity file to run the formula on.");
      return;
    }
    setRunning(true);
    try {
      // Make sure streams for every chosen file are loaded.
      const payloads = streamsQueries.data;
      const items: Array<{ file: ActivityFileSummary; payload: ActivityFileStreamsResponse }> = [];
      activeFileIds.forEach((id, index) => {
        const file = readyFiles.find((item) => item.id === id);
        const payload = payloads[index];
        if (file && payload) items.push({ file, payload });
      });
      if (items.length === 0) {
        await streamsQueries.refetch();
        throw new Error("Workout streams are still loading. Try again in a moment.");
      }
      const next: MetricRunResult[] = [];
      for (const item of items) {
        const streams = item.payload.streams;
        let result: CustomMetricResult;
        try {
          result = await runCustomMetric({
            code: metric.code,
            fit: {
              time: streams.time,
              distance: streams.distance,
              heartrate: streams.heartrate,
              watts: streams.watts,
              speed: streams.speed,
              cadence: streams.cadence,
              altitude: streams.altitude,
              temp: streams.temp,
              latitude: streams.latitude,
              longitude: streams.longitude,
            },
            summary: {
              title: item.file.title,
              sport: item.file.sport,
              format: item.file.format,
              startedAt: item.file.startedAt,
              durationSeconds: item.file.durationSeconds,
              movingTimeSeconds: item.file.movingTimeSeconds,
              distanceMeters: item.file.distanceMeters,
              averageHeartRate: item.file.averageHeartRate,
              maxHeartRate: item.file.maxHeartRate,
              averagePowerWatts: item.file.averagePowerWatts,
              maxPowerWatts: item.file.maxPowerWatts,
              averageSpeedMps: item.file.averageSpeedMps,
              elevationGainMeters: item.file.elevationGainMeters,
              calories: item.file.calories,
              trainingLoad: item.file.trainingLoad,
            },
          });
        } catch (formulaError) {
          throw new Error(
            `${item.file.title}: ${
              formulaError instanceof Error
                ? formulaError.message
                : "The formula failed."
            }`,
          );
        }
        next.push({
          fileId: item.file.id,
          fileTitle: item.file.title,
          result,
        });
      }
      setResultMetricName(metric.name);
      setResultUnit(metric.unit);
      setResults(next);
    } catch (runFailure) {
      setResults(null);
      setRunError(
        runFailure instanceof Error ? runFailure.message : "The formula failed.",
      );
    } finally {
      setRunning(false);
    }
  }

  const overviewUnavailable =
    overviewQuery.data && !overviewQuery.data.available
      ? overviewQuery.data.message
      : null;

  return (
    <div className="space-y-5 sm:space-y-6">
      <ActivityFilesTabs />

      <section
        aria-labelledby="metrics-heading"
        className="rounded-2xl surface-3d p-5 shadow-panel sm:p-7"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h1
              id="metrics-heading"
              className="display-title text-[1.55rem] leading-tight text-on-surface sm:text-[1.85rem]"
            >
              Custom metrics
            </h1>
            <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted">
              Write JavaScript formulas that read the raw arrays from your FIT
              files and return your own numbers or charts. Formulas run in a
              sandboxed frame in this browser, never on the server.
            </p>
            <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => void handleCopyPrompt()}
              >
                {promptCopied ? (
                  <Check
                    aria-hidden="true"
                    className="size-4 text-secondary"
                    strokeWidth={2.2}
                  />
                ) : (
                  <Copy aria-hidden="true" className="size-4" />
                )}
                {promptCopied ? "Copied" : "Copy AI prompt"}
              </Button>
              <p className="max-w-xl text-xs leading-relaxed text-muted">
                Paste it into your AI assistant. The assistant asks what you
                want the chart to show, then writes the formula to paste into
                the editor below.
              </p>
              <span role="status" aria-live="polite" className="sr-only">
                {promptCopied
                  ? "AI prompt copied"
                  : promptFailed
                    ? "Could not copy the prompt. Try again."
                    : ""}
              </span>
            </div>
          </div>
          <MascotBadge
            pose="think"
            size={40}
            className="hidden shrink-0 sm:inline-grid"
          />
        </div>
      </section>

      {overviewQuery.isError ? (
        <DataError
          title="Could not load your activity files"
          error={overviewQuery.error}
          onRetry={() => void overviewQuery.refetch()}
          isRetrying={overviewQuery.isFetching}
        />
      ) : null}

      {overviewUnavailable ? (
        <InlineAlert tone="info">
          {overviewUnavailable} You can still save formulas, but you need ready
          activity files to run them.
        </InlineAlert>
      ) : null}

      {storageError ? <InlineAlert tone="error">{storageError}</InlineAlert> : null}

      <div className="grid gap-5 lg:grid-cols-[minmax(0,20rem)_minmax(0,1fr)]">
        <section
          aria-labelledby="metric-list-heading"
          className="rounded-2xl surface-3d p-4 shadow-panel sm:p-6"
        >
          <div className="flex items-center justify-between gap-3">
            <h2
              id="metric-list-heading"
              className="display-title text-[1.35rem] text-on-surface"
            >
              Saved metrics
            </h2>
            <Button size="sm" variant="outline" onClick={() => startNewMetric()}>
              <Plus aria-hidden="true" className="size-4" />
              New
            </Button>
          </div>
          <p className="mt-1 text-xs leading-relaxed text-muted">
            Saved in this browser only.
          </p>

          {metrics.length === 0 ? (
            <div className="mt-4 rounded-2xl border border-dashed border-outline px-4 py-5 text-center">
              <Code2 aria-hidden="true" className="mx-auto size-5 text-muted" />
              <p className="mt-2 text-sm font-semibold text-on-surface">
                No saved metrics yet
              </p>
              <p className="mt-1 text-xs leading-relaxed text-muted">
                Start from an example below, edit the formula, and save it.
              </p>
            </div>
          ) : (
            <ul className="mt-4 space-y-1.5">
              {metrics.map((metric) => {
                const active = metric.id === selectedMetricId;
                return (
                  <li key={metric.id}>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedMetricId(metric.id);
                        editMetric(metric);
                      }}
                      className={cn(
                        "flex w-full items-center gap-2.5 rounded-xl border px-3 py-2.5 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
                        active
                          ? "border-primary/40 bg-surface-muted"
                          : "border-outline bg-surface hover:bg-surface-muted/60",
                      )}
                    >
                      <ChartLine
                        aria-hidden="true"
                        className="size-4 shrink-0 text-muted"
                      />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium text-on-surface">
                          {metric.name}
                        </span>
                        {metric.unit || metric.description ? (
                          <span className="mt-0.5 block truncate text-xs text-muted">
                            {[metric.unit, metric.description]
                              .filter(Boolean)
                              .join(" · ")}
                          </span>
                        ) : null}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}

          <div className="mt-5 border-t border-outline pt-4">
            <h3 className="text-xs font-semibold text-muted">Examples</h3>
            <ul className="mt-2 space-y-1.5">
              {CUSTOM_METRIC_EXAMPLES.map((example) => (
                <li key={example.id}>
                  <button
                    type="button"
                    onClick={() => startNewMetric(example)}
                    className="w-full rounded-xl px-2.5 py-2 text-left transition-colors hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                  >
                    <span className="block text-sm font-medium text-on-surface">
                      {example.name}
                    </span>
                    <span className="mt-0.5 block text-xs leading-relaxed text-muted">
                      {example.description}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <div className="min-w-0 space-y-5">
          <section
            ref={formRef}
            aria-labelledby="metric-editor-heading"
            className="rounded-2xl surface-3d p-4 shadow-panel sm:p-6"
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <h2
                  id="metric-editor-heading"
                  className="display-title text-[1.35rem] text-on-surface"
                >
                  {editingId ? "Edit metric" : "New metric"}
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-muted">
                  Your code receives <code className="font-mono">fit</code>{" "}
                  (the raw arrays) and{" "}
                  <code className="font-mono">summary</code> (file stats). Return
                  a number, or an array of numbers or{" "}
                  <code className="font-mono">{"{ x, y }"}</code> points for a
                  chart.
                </p>
              </div>
              {editingId ? (
                confirmingDelete ? (
                  <div className="flex items-center gap-2">
                    <Button
                      size="sm"
                      variant="danger"
                      onClick={handleDelete}
                    >
                      <Trash2 aria-hidden="true" className="size-3.5" />
                      Delete metric
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => setConfirmingDelete(false)}
                    >
                      Cancel
                    </Button>
                  </div>
                ) : (
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => setConfirmingDelete(true)}
                    className="text-muted hover:text-on-surface"
                  >
                    <Trash2 aria-hidden="true" className="size-4" />
                    Delete
                  </Button>
                )
              ) : null}
            </div>

            <div className="mt-4 grid gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,10rem)]">
              <label className="block min-w-0">
                <span className="mb-1 block text-xs font-medium text-muted">
                  Name
                </span>
                <input
                  type="text"
                  value={name}
                  maxLength={CUSTOM_METRIC_NAME_MAX}
                  onChange={(event) => setName(event.target.value)}
                  placeholder="For example: Efficiency factor"
                  className="h-9 w-full rounded-lg border border-outline-strong bg-surface px-3 text-sm text-on-surface placeholder:text-muted transition-colors hover:border-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                />
              </label>
              <label className="block min-w-0">
                <span className="mb-1 block text-xs font-medium text-muted">
                  Unit (optional)
                </span>
                <input
                  type="text"
                  value={unit}
                  maxLength={CUSTOM_METRIC_UNIT_MAX}
                  onChange={(event) => setUnit(event.target.value)}
                  placeholder="W/bpm"
                  className="h-9 w-full rounded-lg border border-outline-strong bg-surface px-3 text-sm text-on-surface placeholder:text-muted transition-colors hover:border-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                />
              </label>
            </div>
            <label className="mt-3 block">
              <span className="mb-1 block text-xs font-medium text-muted">
                Description (optional)
              </span>
              <input
                type="text"
                value={description}
                maxLength={CUSTOM_METRIC_DESCRIPTION_MAX}
                onChange={(event) => setDescription(event.target.value)}
                placeholder="What this metric tells you"
                className="h-9 w-full rounded-lg border border-outline-strong bg-surface px-3 text-sm text-on-surface placeholder:text-muted transition-colors hover:border-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
              />
            </label>

            <label className="mt-3 block">
              <span className="mb-1 flex items-center justify-between gap-2 text-xs font-medium text-muted">
                <span>JavaScript formula</span>
                <span className="tnum font-normal">
                  {code.length} / {CUSTOM_METRIC_CODE_MAX}
                </span>
              </span>
              <textarea
                value={code}
                onChange={(event) => setCode(event.target.value)}
                spellCheck={false}
                rows={14}
                aria-label="JavaScript formula"
                className="w-full resize-y rounded-xl border border-outline-strong bg-surface px-3.5 py-3 font-mono text-xs leading-relaxed text-on-surface transition-colors hover:border-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
              />
            </label>

            <details className="mt-3 rounded-xl border border-outline bg-surface-container/35 px-3.5 py-2.5">
              <summary className="cursor-pointer text-xs font-medium text-on-surface">
                Available data and helpers
              </summary>
              <div className="mt-2 space-y-2 text-xs leading-relaxed text-muted">
                <p>
                  <code className="font-mono">fit.time</code> (seconds),{" "}
                  <code className="font-mono">fit.distance</code> (metres),{" "}
                  <code className="font-mono">fit.heartrate</code>,{" "}
                  <code className="font-mono">fit.watts</code>,{" "}
                  <code className="font-mono">fit.speed</code> (m/s),{" "}
                  <code className="font-mono">fit.cadence</code>,{" "}
                  <code className="font-mono">fit.altitude</code>,{" "}
                  <code className="font-mono">fit.temp</code>,{" "}
                  <code className="font-mono">fit.latitude</code>,{" "}
                  <code className="font-mono">fit.longitude</code>. Samples can
                  be null.
                </p>
                <p>
                  <code className="font-mono">summary</code> has title, sport,
                  durationSeconds, movingTimeSeconds, distanceMeters,
                  averageHeartRate, maxHeartRate, averagePowerWatts,
                  maxPowerWatts, averageSpeedMps, elevationGainMeters, calories,
                  and trainingLoad.
                </p>
                <p>
                  Helpers: <code className="font-mono">mean(list)</code>,{" "}
                  <code className="font-mono">sum(list)</code>,{" "}
                  <code className="font-mono">min(list)</code>,{" "}
                  <code className="font-mono">max(list)</code>,{" "}
                  <code className="font-mono">round(value, digits)</code>,{" "}
                  <code className="font-mono">rollingMean(list, window)</code>.
                  They skip null values.
                </p>
              </div>
            </details>

            {formError ? (
              <InlineAlert tone="error" className="mt-3">
                {formError}
              </InlineAlert>
            ) : null}

            <div className="mt-4 flex flex-wrap items-center gap-2">
              <Button onClick={handleSave}>
                <Check aria-hidden="true" className="size-4" />
                {editingId ? "Save changes" : "Save metric"}
              </Button>
              {editingId ? (
                <Button variant="ghost" onClick={() => startNewMetric()}>
                  New metric
                </Button>
              ) : null}
            </div>
          </section>

          <section
            aria-labelledby="metric-results-heading"
            className="rounded-2xl surface-3d p-4 shadow-panel sm:p-6"
          >
            <h2
              id="metric-results-heading"
              className="display-title text-[1.35rem] text-on-surface"
            >
              Run and results
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-muted">
              Pick one saved metric and up to {MAX_RESULT_FILES} ready files.
              Each file runs the formula on its chart-ready streams.
            </p>

            <div className="mt-4 grid gap-4 md:grid-cols-2">
              <div>
                <p
                  id="metric-pick-label"
                  className="mb-1.5 text-xs font-medium text-muted"
                >
                  Metric
                </p>
                {metrics.length === 0 ? (
                  <p className="rounded-2xl border border-dashed border-outline px-4 py-4 text-xs leading-relaxed text-muted">
                    Save a metric with the editor above to run it.
                  </p>
                ) : (
                  <ul
                    aria-labelledby="metric-pick-label"
                    className="space-y-1.5"
                  >
                    {metrics.map((metric) => {
                      const active = metric.id === selectedMetricId;
                      return (
                        <li key={metric.id}>
                          <button
                            type="button"
                            onClick={() => setSelectedMetricId(metric.id)}
                            aria-pressed={active}
                            className={cn(
                              "flex w-full items-center gap-3 rounded-xl border px-3 py-2.5 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
                              active
                                ? "border-primary/40 bg-surface-muted"
                                : "border-outline bg-surface hover:bg-surface-muted/60",
                            )}
                          >
                            <span
                              aria-hidden="true"
                              className={cn(
                                "grid size-5 shrink-0 place-items-center rounded-full border",
                                active
                                  ? "border-primary bg-primary text-on-primary"
                                  : "border-outline-strong",
                              )}
                            >
                              {active ? (
                                <Check className="size-3.5" strokeWidth={2.5} />
                              ) : null}
                            </span>
                            <span className="truncate text-sm font-medium text-on-surface">
                              {metric.name}
                            </span>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
              <div>
                <p className="mb-1.5 text-xs font-medium text-muted">
                  Files ({activeFileIds.length} / {MAX_RESULT_FILES})
                </p>
                {overviewQuery.isPending ? (
                  <p className="text-xs text-muted">Loading files...</p>
                ) : (
                  <MetricFilePicker
                    files={readyFiles}
                    selectedIds={activeFileIds}
                    onToggle={toggleFile}
                    disabled={running}
                  />
                )}
              </div>
            </div>

            <div className="mt-4 flex flex-wrap items-center gap-3">
              <Button
                onClick={() => void handleRun()}
                disabled={running || !selectedMetricId || activeFileIds.length === 0}
              >
                {running ? (
                  <LoaderCircle
                    aria-hidden="true"
                    className="size-4 animate-spin"
                  />
                ) : (
                  <Play aria-hidden="true" className="size-4" />
                )}
                {running ? "Running formula..." : "Run metric"}
              </Button>
              {streamsQueries.isError ? (
                <span className="text-xs text-muted">
                  Some streams failed to load. Try again.
                </span>
              ) : null}
            </div>

            {runError ? (
              <InlineAlert tone="error" className="mt-3">
                {runError}
              </InlineAlert>
            ) : null}

            {results && results.length > 0 ? (
              <div className="mt-5 border-t border-outline pt-5">
                <h3 className="text-sm font-semibold text-on-surface">
                  {resultMetricName}
                  {resultUnit ? (
                    <span className="ml-1.5 text-xs font-normal text-muted">
                      {resultUnit}
                    </span>
                  ) : null}
                </h3>

                {results.every((item) => item.result.kind === "number") ? (
                  <dl className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    {results.map((item) => (
                      <div
                        key={item.fileId}
                        className="min-w-0 rounded-2xl bg-surface-container/45 px-4 py-3.5"
                      >
                        <dt className="truncate text-xs font-medium text-muted">
                          {item.fileTitle}
                        </dt>
                        <dd className="tnum mt-1 break-words text-[1.5rem] font-semibold leading-tight text-on-surface">
                          {item.result.kind === "number"
                            ? formatNumber(item.result.value)
                            : "—"}
                          {resultUnit ? (
                            <span className="ml-1.5 text-sm font-medium text-muted">
                              {resultUnit}
                            </span>
                          ) : null}
                        </dd>
                      </div>
                    ))}
                  </dl>
                ) : seriesModel && seriesModel.rows.length > 0 ? (
                  <>
                    <div className="summary-chart mt-3 h-[300px] w-full sm:h-[340px]">
                      <ResponsiveContainer width="100%" height="100%">
                        <LineChart
                          data={seriesModel.rows}
                          margin={{ top: 12, right: 8, bottom: 0, left: -8 }}
                          accessibilityLayer
                          aria-label={`${resultMetricName} chart`}
                        >
                          <CartesianGrid
                            vertical={false}
                            stroke="var(--chart-grid)"
                            strokeDasharray="3 6"
                          />
                          <XAxis
                            dataKey="x"
                            type="number"
                            domain={[seriesModel.minX, seriesModel.maxX]}
                            tickLine={false}
                            axisLine={false}
                            tick={{ fill: "var(--chart-axis)", fontSize: 10 }}
                            tickFormatter={(value: number) =>
                              formatSeriesX(value, seriesModel.looksLikeSeconds)
                            }
                            tickMargin={8}
                            minTickGap={36}
                          />
                          <YAxis
                            width={44}
                            tickLine={false}
                            axisLine={false}
                            tick={{ fill: "var(--chart-axis)", fontSize: 10 }}
                            tickFormatter={(value: number) =>
                              formatNumber(Math.round(value * 100) / 100)
                            }
                            domain={["auto", "auto"]}
                            allowDecimals={false}
                          />
                          <Tooltip
                            cursor={{
                              stroke: "var(--chart-cursor)",
                              strokeDasharray: "3 3",
                              strokeWidth: 1,
                            }}
                            content={
                              <SeriesTooltip
                                keys={seriesModel.keys}
                                unit={resultUnit}
                                looksLikeSeconds={seriesModel.looksLikeSeconds}
                              />
                            }
                            wrapperStyle={{ outline: "none" }}
                            isAnimationActive={false}
                          />
                          {seriesModel.keys.map((key) => (
                            <Line
                              key={key.key}
                              type="monotone"
                              dataKey={key.key}
                              name={key.label}
                              stroke={key.color}
                              strokeWidth={2}
                              dot={false}
                              activeDot={{ r: 3.5, strokeWidth: 0 }}
                              connectNulls={false}
                              isAnimationActive={false}
                            />
                          ))}
                        </LineChart>
                      </ResponsiveContainer>
                    </div>
                    <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-muted">
                      {seriesModel.keys.map((key) => (
                        <li key={key.key} className="inline-flex items-center gap-1.5">
                          <span
                            aria-hidden="true"
                            className="size-2 rounded-full"
                            style={{ backgroundColor: key.color }}
                          />
                          {key.label}
                        </li>
                      ))}
                    </ul>
                  </>
                ) : (
                  <p className="mt-2 text-xs leading-relaxed text-muted">
                    Some files returned a number and others returned a chart.
                    Run one kind at a time to see results.
                  </p>
                )}
              </div>
            ) : null}
          </section>
        </div>
      </div>
    </div>
  );
}
