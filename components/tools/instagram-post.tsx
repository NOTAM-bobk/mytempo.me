"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  Camera,
  Check,
  Copy,
  Download,
  Image as ImageIcon,
  Search,
} from "lucide-react";
import { EmptyPanel } from "@/components/fitness/empty-panel";
import { SectionError } from "@/components/fitness/section-error";
import { Button } from "@/components/ui/button";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { inputClassName } from "@/components/ui/secret-input";
import { Skeleton } from "@/components/ui/skeleton";
import { ToggleSwitch } from "@/components/ui/toggle-switch";
import { useActivitiesRange } from "@/hooks/use-activities";
import { useTodayKey } from "@/hooks/use-today-key";
import { useUnitSystem } from "@/hooks/use-unit-system";
import { getActivityDateKey } from "@/lib/calendar";
import { addDays } from "@/lib/date-keys";
import {
  buildInstagramPostData,
  DEFAULT_INSTA_OPTIONS,
  getInstagramPostFilename,
  INSTA_ALIGN_OPTIONS,
  INSTA_FORMATS,
  INSTA_MOODS,
  INSTA_POSITION_OPTIONS,
  INSTA_STYLES,
  renderInstagramPost,
  type InstaAlign,
  type InstaFormatId,
  type InstaPosition,
  type InstaPostOptions,
} from "@/lib/instagram-post";
import type { ActivitySummary } from "@/lib/intervals/types";
import { getSportLabel } from "@/lib/sports";
import { formatDistanceShort, formatDurationShort } from "@/lib/units";
import { cn } from "@/lib/utils";

const RECENT_COUNT = 12;

const CHECKER_STYLE = {
  backgroundImage:
    "linear-gradient(45deg, rgba(128,128,128,0.12) 25%, transparent 25%, transparent 75%, rgba(128,128,128,0.12) 75%), linear-gradient(45deg, rgba(128,128,128,0.12) 25%, transparent 25%, transparent 75%, rgba(128,128,128,0.12) 75%)",
  backgroundSize: "22px 22px",
  backgroundPosition: "0 0, 11px 11px",
} as const;

function startStamp(activity: ActivitySummary): string {
  return activity.startDateLocal ?? activity.startDate ?? "";
}

function activityMeta(activity: ActivitySummary, units: "metric" | "imperial") {
  const parts: string[] = [];
  const day = getActivityDateKey(activity);
  if (day) parts.push(day);
  parts.push(getSportLabel(activity.type));
  if (
    typeof activity.distanceMeters === "number" &&
    activity.distanceMeters > 0
  ) {
    parts.push(formatDistanceShort(activity.distanceMeters, units));
  } else if (
    typeof activity.movingTimeSeconds === "number" &&
    activity.movingTimeSeconds > 0
  ) {
    parts.push(formatDurationShort(activity.movingTimeSeconds));
  }
  return parts.join(" · ");
}

function PostSkeleton() {
  return (
    <div
      aria-busy="true"
      aria-label="Loading Instagram post tool"
      className="space-y-4"
    >
      <span className="sr-only">Loading activities...</span>
      <div
        aria-hidden="true"
        className="grid gap-4 lg:grid-cols-[minmax(0,420px)_minmax(0,1fr)] lg:items-start lg:gap-5"
      >
        <div className="space-y-4">
          <Skeleton className="h-72 w-full" rounded="xl" />
          <Skeleton className="h-96 w-full" rounded="xl" />
        </div>
        <Skeleton className="h-[420px] w-full" rounded="xl" />
      </div>
    </div>
  );
}

export function InstagramPost() {
  const today = useTodayKey();
  const unitSystem = useUnitSystem();

  const range = useMemo(
    () => (today ? { from: addDays(today, -365), to: today } : null),
    [today],
  );
  const query = useActivitiesRange(range);

  const [search, setSearch] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [options, setOptions] = useState<InstaPostOptions>(
    DEFAULT_INSTA_OPTIONS,
  );
  const [status, setStatus] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const activities = useMemo(() => {
    const list = query.data ?? [];
    return [...list].sort((a, b) =>
      startStamp(b).localeCompare(startStamp(a)),
    );
  }, [query.data]);

  const recent = useMemo(
    () => activities.slice(0, RECENT_COUNT),
    [activities],
  );

  const trimmedSearch = search.trim().toLowerCase();
  const visibleActivities = useMemo(() => {
    if (!trimmedSearch) return recent;
    return activities
      .filter((activity) => {
        const haystack = [
          activity.name,
          activity.type ?? "",
          getSportLabel(activity.type),
          getActivityDateKey(activity) ?? "",
        ]
          .join(" ")
          .toLowerCase();
        return haystack.includes(trimmedSearch);
      })
      .slice(0, 40);
  }, [activities, recent, trimmedSearch]);

  const effectiveId = selectedId ?? recent[0]?.id ?? null;
  const selected =
    activities.find((activity) => activity.id === effectiveId) ?? null;

  const postData = useMemo(
    () =>
      selected ? buildInstagramPostData(selected, unitSystem) : null,
    [selected, unitSystem],
  );

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !postData) return;
    const rendered = renderInstagramPost(postData, options);
    canvas.width = rendered.width;
    canvas.height = rendered.height;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(rendered, 0, 0);
  }, [postData, options]);

  function updateOptions(patch: Partial<InstaPostOptions>) {
    setOptions((current) => ({ ...current, ...patch }));
    setStatus(null);
    setCopied(false);
  }

  function handleSelect(id: string) {
    setSelectedId(id);
    setStatus(null);
    setCopied(false);
  }

  function handleDownload() {
    const canvas = canvasRef.current;
    if (!canvas || !postData) return;
    const link = document.createElement("a");
    link.href = canvas.toDataURL("image/png");
    link.download = getInstagramPostFilename(postData, options);
    link.click();
    setCopied(false);
    setStatus("PNG downloaded.");
  }

  async function handleCopy() {
    const canvas = canvasRef.current;
    if (!canvas || !postData) return;
    try {
      if (
        typeof ClipboardItem === "undefined" ||
        typeof navigator.clipboard?.write !== "function"
      ) {
        throw new Error("Clipboard images are not supported.");
      }
      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob(resolve, "image/png"),
      );
      if (!blob) throw new Error("Could not create the image.");
      await navigator.clipboard.write([
        new ClipboardItem({ "image/png": blob }),
      ]);
      setCopied(true);
      setStatus("Image copied. Paste it into Instagram.");
    } catch {
      setCopied(false);
      setStatus(
        "Copy is not available in this browser. Use Download PNG instead.",
      );
    }
  }

  if (!today || query.isPending) return <PostSkeleton />;

  if (query.isError) {
    return (
      <section
        aria-label="Instagram post error"
        className="rounded-xl border border-outline bg-surface p-4 shadow-panel sm:p-6"
      >
        <SectionError
          title="Activities could not load"
          error={query.error}
          onRetry={() => void query.refetch()}
          isRetrying={query.isFetching}
        />
      </section>
    );
  }

  if (activities.length === 0 || !selected || !postData) {
    return (
      <section
        aria-label="No activities to post"
        className="rounded-xl border border-outline bg-surface p-4 shadow-panel sm:p-6"
      >
        <EmptyPanel
          icon={Camera}
          title="No activities to post yet"
          body="Sync or upload an activity to intervals.icu, then come back to turn it into an Instagram post."
        />
      </section>
    );
  }

  const formatDef =
    INSTA_FORMATS.find((item) => item.id === options.format) ??
    INSTA_FORMATS[0]!;
  const activeStyle =
    INSTA_STYLES.find((item) => item.id === options.style) ?? INSTA_STYLES[0]!;

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,420px)_minmax(0,1fr)] lg:items-start lg:gap-5">
      <div className="min-w-0 space-y-4">
        {/* Activity picker */}
        <section
          aria-labelledby="insta-activity-heading"
          className="rounded-xl border border-outline bg-surface p-4 shadow-panel sm:p-5"
        >
          <div className="flex items-start gap-3">
            <span
              aria-hidden="true"
              className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary-container text-on-primary-container"
            >
              <Camera className="size-5" strokeWidth={1.75} />
            </span>
            <div className="min-w-0">
              <h2
                id="insta-activity-heading"
                className="display-title text-[1.2rem] text-on-surface"
              >
                Pick an activity
              </h2>
              <p className="mt-0.5 text-sm leading-relaxed text-muted">
                Choose from your recent sessions or search the last year.
              </p>
            </div>
          </div>

          <div className="relative mt-4">
            <label htmlFor="insta-search" className="sr-only">
              Search activities
            </label>
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted"
              strokeWidth={1.9}
            />
            <input
              id="insta-search"
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search by name, sport, or date"
              autoComplete="off"
              spellCheck={false}
              className={inputClassName(false, "pl-10")}
            />
          </div>

          <p className="mt-3 text-xs font-medium text-muted">
            {trimmedSearch
              ? `${visibleActivities.length} ${
                  visibleActivities.length === 1 ? "match" : "matches"
                }`
              : "Recent"}
          </p>
          {visibleActivities.length === 0 ? (
            <p className="mt-2 rounded-lg border border-dashed border-outline px-3 py-4 text-center text-sm text-muted">
              No activities match “{search.trim()}”.
            </p>
          ) : (
            <ul className="mt-2 flex max-h-72 flex-col gap-1.5 overflow-y-auto pr-1">
              {visibleActivities.map((activity) => {
                const isSelected = activity.id === effectiveId;
                return (
                  <li key={activity.id}>
                    <button
                      type="button"
                      onClick={() => handleSelect(activity.id)}
                      aria-pressed={isSelected}
                      className={cn(
                        "flex w-full items-center gap-2.5 rounded-lg border px-3 py-2 text-left transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary",
                        isSelected
                          ? "border-primary bg-primary-container/30"
                          : "border-outline bg-surface hover:bg-surface-muted/60",
                      )}
                    >
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium text-on-surface">
                          {activity.name || getSportLabel(activity.type)}
                        </span>
                        <span className="tnum mt-0.5 block truncate text-xs text-muted">
                          {activityMeta(activity, unitSystem)}
                        </span>
                      </span>
                      {isSelected ? (
                        <Check
                          aria-hidden="true"
                          className="size-4 shrink-0 text-primary"
                          strokeWidth={2.2}
                        />
                      ) : null}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        {/* Design options */}
        <section
          aria-labelledby="insta-design-heading"
          className="rounded-xl border border-outline bg-surface p-4 shadow-panel sm:p-5"
        >
          <h2
            id="insta-design-heading"
            className="display-title text-[1.2rem] text-on-surface"
          >
            Design your post
          </h2>

          <fieldset className="mt-4">
            <legend className="text-xs font-medium text-muted">Style</legend>
            <div className="mt-2 grid grid-cols-2 gap-2">
              {INSTA_STYLES.map((style) => {
                const active = style.id === options.style;
                return (
                  <button
                    key={style.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => updateOptions({ style: style.id })}
                    className={cn(
                      "flex flex-col items-stretch gap-1.5 rounded-lg border p-2 text-left transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary",
                      active
                        ? "border-primary bg-primary-container/25 ring-1 ring-primary"
                        : "border-outline bg-surface hover:bg-surface-muted/60",
                    )}
                  >
                    <span
                      aria-hidden="true"
                      className="flex h-7 w-full overflow-hidden rounded-md border border-outline"
                    >
                      {style.swatch.map((color, index) => (
                        <span
                          key={index}
                          className="flex-1"
                          style={{ backgroundColor: color }}
                        />
                      ))}
                    </span>
                    <span className="text-sm font-medium leading-none text-on-surface">
                      {style.label}
                    </span>
                    <span className="text-[0.68rem] leading-snug text-muted">
                      {style.description}
                    </span>
                  </button>
                );
              })}
            </div>
          </fieldset>

          <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
            <div>
              <span
                id="insta-format-label"
                className="block text-xs font-medium text-muted"
              >
                Format
              </span>
              <SegmentedControl<InstaFormatId>
                name="insta-format"
                value={options.format}
                options={INSTA_FORMATS.map((format) => ({
                  value: format.id,
                  label: format.label,
                }))}
                onChange={(format) => updateOptions({ format })}
                labelledBy="insta-format-label"
                className="mt-2"
              />
            </div>
            <div>
              <span
                id="insta-mood-label"
                className="block text-xs font-medium text-muted"
              >
                Accent
              </span>
              <div
                role="radiogroup"
                aria-labelledby="insta-mood-label"
                className="mt-2 flex flex-wrap items-center gap-1.5"
              >
                {INSTA_MOODS.map((mood) => {
                  const checked = mood.id === options.mood;
                  return (
                    <label
                      key={mood.id}
                      title={mood.label}
                      className="relative cursor-pointer select-none"
                    >
                      <input
                        type="radio"
                        name="insta-mood"
                        value={mood.id}
                        checked={checked}
                        onChange={() => updateOptions({ mood: mood.id })}
                        className="peer sr-only"
                      />
                      <span
                        aria-hidden="true"
                        className={cn(
                          "grid size-8 place-items-center rounded-full border-2 border-surface shadow-panel transition-transform duration-150 peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-primary peer-hover:scale-105",
                          checked && "ring-2 ring-primary ring-offset-2 ring-offset-surface",
                        )}
                        style={{ backgroundColor: mood.accent }}
                      >
                        {checked ? (
                          <Check
                            className="size-4"
                            style={{ color: mood.onAccent }}
                            strokeWidth={2.6}
                          />
                        ) : null}
                      </span>
                      <span className="sr-only">{mood.label}</span>
                    </label>
                  );
                })}
              </div>
            </div>
            <div>
              <span
                id="insta-position-label"
                className="block text-xs font-medium text-muted"
              >
                Position
              </span>
              <SegmentedControl<InstaPosition>
                name="insta-position"
                value={options.position}
                options={INSTA_POSITION_OPTIONS}
                onChange={(position) => updateOptions({ position })}
                labelledBy="insta-position-label"
                className="mt-2"
              />
            </div>
            <div>
              <span
                id="insta-align-label"
                className="block text-xs font-medium text-muted"
              >
                Text align
              </span>
              <SegmentedControl<InstaAlign>
                name="insta-align"
                value={options.align}
                options={INSTA_ALIGN_OPTIONS}
                onChange={(align) => updateOptions({ align })}
                labelledBy="insta-align-label"
                className="mt-2"
              />
            </div>
          </div>

          <div className="mt-4 flex items-start justify-between gap-4 border-t border-outline pt-4">
            <div className="min-w-0">
              <p
                id="insta-bg-label"
                className="text-sm font-medium text-on-surface"
              >
                Background
              </p>
              <p className="mt-0.5 text-xs leading-relaxed text-muted">
                {options.background
                  ? "Full backdrop in the style colors."
                  : "Off gives a transparent PNG with only the content card."}
              </p>
            </div>
            <ToggleSwitch
              checked={options.background}
              onChange={(background) => updateOptions({ background })}
              labelledBy="insta-bg-label"
            />
          </div>
        </section>
      </div>

      {/* Preview */}
      <section
        aria-labelledby="insta-preview-heading"
        className="min-w-0 rounded-xl border border-outline bg-surface p-4 shadow-panel sm:p-5 lg:sticky lg:top-20"
      >
        <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
          <h2
            id="insta-preview-heading"
            className="display-title text-[1.2rem] text-on-surface"
          >
            Preview
          </h2>
          <p className="tnum text-xs font-medium text-muted">
            {activeStyle.label} · {formatDef.size} px · PNG
          </p>
        </div>

        <div
          className="mt-4 flex min-h-[240px] items-center justify-center overflow-hidden rounded-xl border border-outline p-3 sm:p-5"
          style={CHECKER_STYLE}
        >
          <canvas
            ref={canvasRef}
            role="img"
            aria-label={`Instagram post preview for ${postData.title}: ${postData.sport}, ${postData.heroValue} ${postData.heroUnit} in the ${activeStyle.label} style`}
            className="block h-auto max-h-[62vh] w-auto max-w-full rounded-lg shadow-panel"
          />
        </div>

        {status ? (
          <p
            role="status"
            className="mt-3 flex items-center gap-1.5 text-center text-xs text-muted"
          >
            {copied ? (
              <Check
                aria-hidden="true"
                className="size-3.5 shrink-0 text-secondary"
                strokeWidth={2.2}
              />
            ) : (
              <ImageIcon
                aria-hidden="true"
                className="size-3.5 shrink-0"
                strokeWidth={1.8}
              />
            )}
            {status}
          </p>
        ) : null}

        <div className="mt-4 flex flex-wrap items-center gap-2">
          <Button onClick={handleDownload}>
            <Download
              aria-hidden="true"
              className="size-3.5"
              strokeWidth={1.9}
            />
            Download PNG
          </Button>
          <Button variant="outline" onClick={() => void handleCopy()}>
            <Copy aria-hidden="true" className="size-3.5" strokeWidth={1.9} />
            Copy image
          </Button>
          {options.background ? null : (
            <span className="ml-auto text-xs text-muted">
              Transparent background
            </span>
          )}
        </div>

        <p className="mt-3 text-xs leading-relaxed text-muted">
          The image is drawn on this device at full size. Nothing is uploaded.
          Save the PNG, then share it as a post, carousel slide, or story.
        </p>
      </section>
    </div>
  );
}
