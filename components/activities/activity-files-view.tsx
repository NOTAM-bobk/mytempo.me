"use client";

import {
  useRef,
  useState,
  type DragEvent,
  type FormEvent,
} from "react";
import Link from "next/link";
import {
  ArrowUpRight,
  CircleAlert,
  FileUp,
  HardDrive,
  LoaderCircle,
  Trash2,
  Upload,
} from "lucide-react";
import { ActivityFilesTabs } from "@/components/activities/activity-files-tabs";
import { DataError } from "@/components/app/data-error";
import { Button, buttonClassName } from "@/components/ui/button";
import { InlineAlert } from "@/components/ui/inline-alert";
import { MascotBadge } from "@/components/ui/mascot";
import { Skeleton } from "@/components/ui/skeleton";
import { SportTile } from "@/components/ui/sport-mark";
import {
  useActivityFilesOverview,
  useDeleteActivityFile,
  useUploadActivityFile,
} from "@/hooks/use-activity-files";
import { useTodayKey } from "@/hooks/use-today-key";
import { useUnitSystem } from "@/hooks/use-unit-system";
import { buildDailyFitnessSeries } from "@/lib/activity-files/fitness";
import {
  activityFileFormatLabel,
  activityFileStatusLabel,
  formatBytes,
  formatSignedOne,
} from "@/lib/activity-files/format";
import {
  ACTIVITY_FILE_LIBRARY_ACCEPT,
  ACTIVITY_FILE_LIBRARY_MAX_LABEL,
  ACTIVITY_FILE_TITLE_MAX,
  validateActivityFileLibraryFile,
} from "@/lib/activity-files/upload-rules";
import type {
  ActivityFileLibraryReason,
  ActivityFileSummary,
  DailyFitnessRow,
} from "@/lib/activity-files/types";
import {
  formatActivityDate,
  formatDayLong,
  getLocalTimeLabel,
} from "@/lib/calendar-format";
import { PmcChart } from "@/components/fitness/pmc-chart";
import { describeForm } from "@/lib/fitness";
import { isValidDateKey } from "@/lib/date-keys";
import { getSportGroup, getSportLabel } from "@/lib/sports";
import { formatDistanceShort, formatDuration } from "@/lib/units";
import { cn } from "@/lib/utils";

function unavailabilityCta(reason: ActivityFileLibraryReason) {
  if (reason === "demo" || reason === "account_required") {
    return (
      <Link
        href="/login"
        className={buttonClassName({ variant: "outline", size: "sm", className: "mt-3" })}
      >
        Sign in
      </Link>
    );
  }
  return null;
}

function UploadSkeleton() {
  return (
    <div
      aria-busy="true"
      aria-label="Loading activity files"
      className="space-y-5"
    >
      <span className="sr-only">Loading activity files...</span>
      <div aria-hidden="true" className="space-y-5">
        <div className="rounded-xl border border-outline bg-surface p-4 shadow-panel sm:p-6">
          <Skeleton className="h-5 w-40" rounded="md" />
          <Skeleton className="mt-2 h-3 w-80 max-w-full" rounded="md" />
          <Skeleton className="mt-4 h-24 w-full" rounded="2xl" />
        </div>
        <div className="rounded-xl border border-outline bg-surface shadow-panel">
          {Array.from({ length: 4 }, (_, index) => (
            <div
              key={index}
              className="flex items-start gap-4 border-b border-outline px-4 py-4 last:border-b-0 sm:px-5"
            >
              <Skeleton className="size-10 shrink-0" rounded="xl" />
              <div className="min-w-0 flex-1">
                <Skeleton className="h-4 w-48 max-w-full" rounded="md" />
                <Skeleton className="mt-2 h-3 w-36 max-w-full" rounded="md" />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function FitnessCard({ daily }: { daily: readonly DailyFitnessRow[] }) {
  const series = buildDailyFitnessSeries(daily);
  const latest = series.latest;
  if (!latest || series.points.length === 0) return null;
  const formLabel = describeForm(latest.form);

  return (
    <section
      aria-labelledby="daily-fitness-heading"
      className="rounded-xl border border-outline bg-surface p-4 shadow-panel sm:p-6"
    >
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <h2
            id="daily-fitness-heading"
            className="display-title text-[1.35rem] text-on-surface"
          >
            Daily fitness
          </h2>
          <p className="mt-1 max-w-2xl text-sm leading-relaxed text-muted">
            Fitness (42-day) and fatigue (7-day) from the training load of your
            uploaded files. Form is fitness minus fatigue.
          </p>
        </div>
        <dl className="flex flex-wrap gap-2">
          <div className="min-w-[5.5rem] rounded-xl bg-surface-container/45 px-3 py-2">
            <dt className="text-[0.62rem] font-semibold text-muted">Fitness</dt>
            <dd className="tnum mt-0.5 text-base font-semibold text-on-surface">
              {latest.fitness.toFixed(1)}
            </dd>
          </div>
          <div className="min-w-[5.5rem] rounded-xl bg-surface-container/45 px-3 py-2">
            <dt className="text-[0.62rem] font-semibold text-muted">Fatigue</dt>
            <dd className="tnum mt-0.5 text-base font-semibold text-on-surface">
              {latest.fatigue.toFixed(1)}
            </dd>
          </div>
          <div className="min-w-[5.5rem] rounded-xl bg-surface-container/45 px-3 py-2">
            <dt className="text-[0.62rem] font-semibold text-muted">
              Form{formLabel ? ` · ${formLabel.label}` : ""}
            </dt>
            <dd className="tnum mt-0.5 text-base font-semibold text-on-surface">
              {formatSignedOne(latest.form)}
            </dd>
          </div>
        </dl>
      </div>
      <div className="mt-4">
        <PmcChart
          points={series.points}
          rangeStartMs={series.rangeStartMs}
          todayMs={series.latestMs}
        />
      </div>
      <p className="mt-2 text-xs leading-relaxed text-muted">
        Training load uses the device value when the file has one. Otherwise it
        is estimated from moving time with average heart rate or power.
      </p>
    </section>
  );
}

function FileRow({
  file,
  unitSystem,
  todayKey,
  confirming,
  deleting,
  index,
  onAskDelete,
  onCancelDelete,
  onConfirmDelete,
}: {
  file: ActivityFileSummary;
  unitSystem: ReturnType<typeof useUnitSystem>;
  todayKey: string | null;
  confirming: boolean;
  deleting: boolean;
  index: number;
  onAskDelete: () => void;
  onCancelDelete: () => void;
  onConfirmDelete: () => void;
}) {
  const active = file.status === "pending" || file.status === "processing";
  const failed = file.status === "failed";
  const day = file.startedAtLocal ? file.startedAtLocal.slice(0, 10) : null;
  const dateLabel =
    day && isValidDateKey(day)
      ? todayKey
        ? formatActivityDate(day, todayKey)
        : formatDayLong(day)
      : null;
  const timeLabel = file.startedAtLocal
    ? getLocalTimeLabel(file.startedAtLocal)
    : null;
  const meta = [
    file.sport ? getSportLabel(file.sport) : null,
    dateLabel,
    timeLabel,
    activityFileFormatLabel(file),
  ].filter(Boolean) as string[];
  const metrics = [
    {
      label: "Distance",
      value: formatDistanceShort(file.distanceMeters, unitSystem),
    },
    {
      label: "Time",
      value: formatDuration(file.movingTimeSeconds),
    },
    {
      label: "Avg HR",
      value:
        file.averageHeartRate !== null
          ? `${Math.round(file.averageHeartRate)} bpm`
          : "—",
    },
    {
      label: "Load",
      value:
        file.trainingLoad !== null
          ? String(Math.round(file.trainingLoad))
          : "—",
    },
  ];

  return (
    <li
      style={{ animationDelay: `${Math.min(index, 8) * 28}ms` }}
      className="row-enter group relative flex items-start gap-3 px-4 py-4 transition-colors duration-150 hover:bg-surface-muted/60 sm:gap-4 sm:px-5"
    >
      <Link
        href={`/activities/files/${file.id}`}
        aria-label={`View details for ${file.title}`}
        className="absolute inset-0 z-10 rounded-none focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-primary"
      />
      <SportTile
        group={getSportGroup(file.sport)}
        size="md"
        className="mt-0.5"
      />

      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
              <p className="min-w-0 break-words text-[0.97rem] font-semibold leading-snug text-on-surface transition-colors duration-150 group-hover:text-primary">
                {file.title}
              </p>
              {file.status !== "ready" ? (
                <span
                  className={cn(
                    "inline-flex shrink-0 items-center gap-1 rounded-md border px-1.5 py-0.5 text-[0.68rem] font-medium leading-none",
                    failed
                      ? "border-[color-mix(in_oklab,var(--error)_35%,transparent)] bg-error-container/60 text-on-error-container"
                      : "border-outline bg-surface-muted text-muted",
                  )}
                >
                  {active ? (
                    <LoaderCircle
                      aria-hidden="true"
                      className="size-3 animate-spin"
                    />
                  ) : (
                    <CircleAlert aria-hidden="true" className="size-3" />
                  )}
                  {activityFileStatusLabel(file.status)}
                </span>
              ) : null}
            </div>
            <p className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-muted">
              {meta.map((part, index) => (
                <span
                  key={`${part}-${index}`}
                  className="inline-flex items-center gap-1.5"
                >
                  {index > 0 ? <span aria-hidden="true">·</span> : null}
                  <span
                    className={
                      index === meta.length - 1 ? "uppercase tracking-wide" : undefined
                    }
                  >
                    {part}
                  </span>
                </span>
              ))}
            </p>
          </div>

          <div className="relative z-20 flex shrink-0 items-center gap-1.5">
            {confirming ? (
              <>
                <Button
                  variant="danger"
                  size="sm"
                  onClick={onConfirmDelete}
                  disabled={deleting}
                >
                  {deleting ? (
                    <LoaderCircle
                      aria-hidden="true"
                      className="size-3.5 animate-spin"
                    />
                  ) : (
                    <Trash2 aria-hidden="true" className="size-3.5" />
                  )}
                  Delete
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={onCancelDelete}
                  disabled={deleting}
                >
                  Cancel
                </Button>
              </>
            ) : (
              <Button
                variant="ghost"
                size="sm"
                onClick={onAskDelete}
                aria-label={`Delete ${file.title}`}
                title="Delete file"
                className="px-2.5 text-muted hover:text-on-surface"
              >
                <Trash2 aria-hidden="true" className="size-4" />
              </Button>
            )}
          </div>
        </div>

        {active ? (
          <p className="mt-3 border-t border-outline/70 pt-3 text-xs leading-relaxed text-muted">
            {file.status === "pending"
              ? "Waiting to start. "
              : "Parsing the file and building charts. "}
            This list updates on its own.
          </p>
        ) : failed ? (
          <p className="mt-3 border-t border-outline/70 pt-3 text-xs leading-relaxed text-on-error-container">
            <span className="font-semibold">Processing failed.</span>{" "}
            {file.errorMessage ?? "The file could not be processed."} Open the
            file to retry or delete it.
          </p>
        ) : (
          <dl className="mt-3 grid grid-cols-2 gap-2 border-t border-outline/70 pt-3 sm:grid-cols-4 sm:gap-3">
            {metrics.map((metric) => (
              <div key={metric.label} className="min-w-0">
                <dt className="truncate text-[0.7rem] font-medium text-muted">
                  {metric.label}
                </dt>
                <dd className="tnum mt-0.5 truncate text-xs font-semibold text-on-surface sm:text-sm">
                  {metric.value}
                </dd>
              </div>
            ))}
          </dl>
        )}
      </div>
    </li>
  );
}

export function ActivityFilesView() {
  const unitSystem = useUnitSystem(false);
  const todayKey = useTodayKey();
  const overviewQuery = useActivityFilesOverview();
  const uploadMutation = useUploadActivityFile();
  const deleteMutation = useDeleteActivityFile();

  const fileInputRef = useRef<HTMLInputElement>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [title, setTitle] = useState("");
  const [formError, setFormError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [dragActive, setDragActive] = useState(false);
  const [confirmingId, setConfirmingId] = useState<string | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const overview = overviewQuery.data;

  function chooseFile(file: File | null) {
    setSuccessMessage(null);
    setDeleteError(null);
    if (!file) {
      setSelectedFile(null);
      setFormError(null);
      return;
    }
    const error = validateActivityFileLibraryFile({
      name: file.name,
      size: file.size,
    });
    if (error) {
      setSelectedFile(null);
      setFormError(error);
      if (fileInputRef.current) fileInputRef.current.value = "";
      return;
    }
    setSelectedFile(file);
    setFormError(null);
  }

  function handleDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setDragActive(false);
    const file = event.dataTransfer.files?.[0] ?? null;
    if (file) chooseFile(file);
  }

  function handleUpload(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (uploadMutation.isPending) return;
    setSuccessMessage(null);
    setDeleteError(null);
    const error = validateActivityFileLibraryFile(
      selectedFile
        ? { name: selectedFile.name, size: selectedFile.size }
        : null,
    );
    if (error || !selectedFile) {
      setFormError(error ?? "Choose a FIT, GPX, or TCX file to upload.");
      return;
    }
    if (title.trim().length > ACTIVITY_FILE_TITLE_MAX) {
      setFormError(
        `Keep the title to ${ACTIVITY_FILE_TITLE_MAX} characters or fewer.`,
      );
      return;
    }
    setFormError(null);
    uploadMutation.mutate(
      { file: selectedFile, title },
      {
        onSuccess: (created) => {
          setSelectedFile(null);
          setTitle("");
          setSuccessMessage(
            `Uploaded ${created.title}. Processing has started.`,
          );
          if (fileInputRef.current) fileInputRef.current.value = "";
        },
      },
    );
  }

  function handleDelete(file: ActivityFileSummary) {
    if (deleteMutation.isPending) return;
    setDeleteError(null);
    setSuccessMessage(null);
    deleteMutation.mutate(file.id, {
      onSuccess: () => {
        setConfirmingId(null);
        setSuccessMessage(`Deleted ${file.title}.`);
      },
      onError: (error) => setDeleteError(error.message),
    });
  }

  if (overviewQuery.isPending) {
    return (
      <div className="space-y-5 sm:space-y-6">
        <ActivityFilesTabs />
        <UploadSkeleton />
      </div>
    );
  }

  if (overviewQuery.isError) {
    return (
      <div className="space-y-5 sm:space-y-6">
        <ActivityFilesTabs />
        <DataError
          title="Could not load your activity files"
          error={overviewQuery.error}
          onRetry={() => void overviewQuery.refetch()}
          isRetrying={overviewQuery.isFetching}
        />
      </div>
    );
  }

  if (!overview || !overview.available) {
    const reason = overview?.reason ?? "storage_not_configured";
    return (
      <div className="space-y-5 sm:space-y-6">
        <ActivityFilesTabs />
        <section
          aria-labelledby="activity-files-unavailable"
          className="rounded-xl border border-outline bg-surface p-6 shadow-panel sm:p-8"
        >
          <MascotBadge pose="rest" size={56} className="mb-4" />
          <h1
            id="activity-files-unavailable"
            className="display-title text-[1.55rem] text-on-surface"
          >
            Activity files are not available
          </h1>
          <p className="mt-2 max-w-xl text-sm leading-relaxed text-muted">
            {overview?.message ??
              "Activity file storage is not set up on this deployment."}
          </p>
          {unavailabilityCta(reason)}
        </section>
        <StorageNote />
      </div>
    );
  }

  const { files, daily } = overview;
  const uploadError = formError ?? uploadMutation.error?.message ?? null;
  const deletingId = deleteMutation.isPending
    ? (deleteMutation.variables ?? null)
    : null;

  return (
    <div className="space-y-5 sm:space-y-6">
      <ActivityFilesTabs />

      <section
        aria-labelledby="upload-file-heading"
        className="rounded-xl border border-outline bg-surface p-4 shadow-panel sm:p-6"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h1
              id="upload-file-heading"
              className="display-title text-[1.45rem] text-on-surface sm:text-[1.6rem]"
            >
              Activity files
            </h1>
            <p className="mt-1 max-w-2xl text-sm leading-relaxed text-muted">
              Upload a FIT, GPX, or TCX file to keep the original safe, chart
              every second, and add its training load to your daily fitness
              scores.
            </p>
          </div>
          <MascotBadge
            pose="run"
            size={40}
            className="hidden shrink-0 sm:inline-grid"
          />
        </div>

        <form onSubmit={handleUpload} className="mt-4 space-y-3" noValidate>
          <div
            onDragEnter={(event) => {
              event.preventDefault();
              setDragActive(true);
            }}
            onDragOver={(event) => {
              event.preventDefault();
              setDragActive(true);
            }}
            onDragLeave={(event) => {
              if (event.currentTarget.contains(event.relatedTarget as Node | null)) {
                return;
              }
              setDragActive(false);
            }}
            onDrop={handleDrop}
            className={cn(
              "rounded-2xl border border-dashed px-4 py-5 text-center transition-colors sm:px-6",
              dragActive
                ? "border-primary bg-surface-muted"
                : "border-outline-strong bg-surface-container/35",
            )}
          >
            <input
              ref={fileInputRef}
              id="activity-file-input"
              type="file"
              accept={ACTIVITY_FILE_LIBRARY_ACCEPT}
              onChange={(event) => chooseFile(event.target.files?.[0] ?? null)}
              className="peer sr-only"
              aria-describedby="activity-file-input-hint"
            />
            <FileUp
              aria-hidden="true"
              className="mx-auto size-6 text-muted"
              strokeWidth={1.75}
            />
            <p className="mt-2 text-sm text-on-surface">
              <label
                htmlFor="activity-file-input"
                className="cursor-pointer font-semibold text-secondary underline-offset-4 hover:underline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-4 peer-focus-visible:outline-primary"
              >
                Choose a file
              </label>{" "}
              or drag it here
            </p>
            <p
              id="activity-file-input-hint"
              className="mt-1 text-xs leading-relaxed text-muted"
            >
              FIT, GPX, or TCX, optionally .gz compressed. Up to{" "}
              {ACTIVITY_FILE_LIBRARY_MAX_LABEL}. Unzip ZIP archives first.
              Processing runs in the background, so you can keep using the
              page.
            </p>
            {selectedFile ? (
              <p className="tnum mt-3 inline-flex max-w-full flex-wrap items-center justify-center gap-x-2 gap-y-1 rounded-lg border border-outline bg-surface px-3 py-1.5 text-xs font-medium text-on-surface">
                <span className="truncate">{selectedFile.name}</span>
                <span className="text-muted">{formatBytes(selectedFile.size)}</span>
              </p>
            ) : null}
          </div>

          <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
            <label className="block min-w-0">
              <span className="mb-1 block text-xs font-medium text-muted">
                Title (optional)
              </span>
              <input
                type="text"
                value={title}
                maxLength={ACTIVITY_FILE_TITLE_MAX}
                onChange={(event) => setTitle(event.target.value)}
                placeholder="Uses the name inside the file or the start time"
                className="h-9 w-full rounded-lg border border-outline-strong bg-surface px-3 text-sm text-on-surface placeholder:text-muted transition-colors hover:border-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              />
            </label>
            <Button type="submit" disabled={uploadMutation.isPending || !selectedFile}>
              {uploadMutation.isPending ? (
                <LoaderCircle
                  aria-hidden="true"
                  className="size-4 animate-spin"
                />
              ) : (
                <Upload aria-hidden="true" className="size-4" />
              )}
              {uploadMutation.isPending ? "Uploading..." : "Upload file"}
            </Button>
          </div>
        </form>

        {uploadError ? (
          <InlineAlert tone="error" className="mt-3">
            {uploadError}
          </InlineAlert>
        ) : null}
        {successMessage ? (
          <InlineAlert tone="success" className="mt-3">
            {successMessage}
          </InlineAlert>
        ) : null}
        {deleteError ? (
          <InlineAlert tone="error" className="mt-3">
            {deleteError}
          </InlineAlert>
        ) : null}
      </section>

      {daily.length > 0 ? <FitnessCard daily={daily} /> : null}

      <section aria-labelledby="activity-file-list-heading" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
          <h2
            id="activity-file-list-heading"
            className="display-title text-[1.35rem] text-on-surface"
          >
            Files
          </h2>
          <p role="status" aria-live="polite" className="text-sm text-muted">
            {files.length === 0 ? (
              "No files yet"
            ) : (
              <>
                <span className="tnum font-semibold text-on-surface">
                  {files.length}
                </span>{" "}
                {files.length === 1 ? "file" : "files"}
                {files.length >= 200 ? " · showing the 200 most recent" : ""}
              </>
            )}
          </p>
        </div>

        {files.length === 0 ? (
          <div className="flex flex-col items-center rounded-xl border border-outline bg-surface px-5 py-10 text-center shadow-panel sm:px-8">
            <MascotBadge pose="rest" size={56} className="mb-3" />
            <p className="text-sm font-semibold text-on-surface">
              No activity files yet
            </p>
            <p className="mt-1 max-w-md text-sm leading-relaxed text-muted">
              Upload your first FIT, GPX, or TCX file above. It appears here
              with charts, splits, and daily fitness scores.
            </p>
          </div>
        ) : (
          <ul
            aria-label="Activity files"
            className="divide-y divide-outline overflow-hidden rounded-xl border border-outline bg-surface shadow-panel"
          >
            {files.map((file, index) => (
              <FileRow
                key={file.id}
                file={file}
                unitSystem={unitSystem}
                todayKey={todayKey}
                confirming={confirmingId === file.id}
                deleting={deletingId === file.id}
                onAskDelete={() => {
                  setConfirmingId(file.id);
                  setDeleteError(null);
                  setSuccessMessage(null);
                }}
                onCancelDelete={() => setConfirmingId(null)}
                onConfirmDelete={() => handleDelete(file)}
                index={index}
              />
            ))}
          </ul>
        )}
      </section>

      <StorageNote />
    </div>
  );
}

function StorageNote() {
  return (
    <section
      aria-labelledby="activity-storage-heading"
      className="rounded-xl border border-outline bg-surface-container/35 p-4 sm:p-5"
    >
      <div className="flex items-start gap-3">
        <div className="grid size-9 shrink-0 place-items-center rounded-xl bg-surface text-muted">
          <HardDrive aria-hidden="true" className="size-4" />
        </div>
        <div className="min-w-0">
          <h2
            id="activity-storage-heading"
            className="text-sm font-semibold text-on-surface"
          >
            How your files are stored
          </h2>
          <ul className="mt-1.5 space-y-1 text-xs leading-relaxed text-muted">
            <li>
              Original FIT, GPX, and TCX files stay private in object storage and
              download on demand.
            </li>
            <li>
              Summaries and daily fitness scores live in Postgres, so this list
              loads fast without opening any file.
            </li>
            <li>
              Second-by-second streams live in one gzip blob per file and load
              only when you open its charts.
            </li>
            <li>
              Parsing and chart encoding run in a background job. Fix failed
              files with Retry or delete them; the original stays available.
            </li>
          </ul>
          <Link
            href="/activities"
            className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-secondary underline-offset-4 hover:underline"
          >
            Browse connected activities
            <ArrowUpRight aria-hidden="true" className="size-3.5" />
          </Link>
        </div>
      </div>
    </section>
  );
}
