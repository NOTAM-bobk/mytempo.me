"use client";

import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
} from "react";
import {
  Camera,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  Image as ImageIcon,
  ImagePlus,
  Magnet,
  Move,
  Redo2,
  RotateCcw,
  Search,
  Undo2,
  X,
} from "lucide-react";
import { EmptyPanel } from "@/components/fitness/empty-panel";
import { SectionError } from "@/components/fitness/section-error";
import { usePreferences } from "@/components/providers/preferences-provider";
import { InstagramSavedDesigns } from "@/components/tools/instagram-saved-designs";
import { Button } from "@/components/ui/button";
import {
  SegmentedControl,
  type SegmentedOption,
} from "@/components/ui/segmented-control";
import { inputClassName } from "@/components/ui/secret-input";
import { Skeleton } from "@/components/ui/skeleton";
import { ToggleSwitch } from "@/components/ui/toggle-switch";
import { useActivitiesRange } from "@/hooks/use-activities";
import { useTodayKey } from "@/hooks/use-today-key";
import { useUnitSystem } from "@/hooks/use-unit-system";
import { getActivityDateKey } from "@/lib/calendar";
import { formatDayShort, formatWeekLabel } from "@/lib/calendar-format";
import { addDays, startOfWeekKey } from "@/lib/date-keys";
import {
  applyDesign,
  buildInstagramPostData,
  designFromOptions,
  DEFAULT_INSTA_OPTIONS,
  getInstagramPostFilename,
  INSTA_ALIGN_OPTIONS,
  INSTA_BRANDING_OPTIONS,
  INSTA_CUSTOM_COLOR_FIELDS,
  INSTA_CUSTOM_LAYOUT_OPTIONS,
  INSTA_FORMATS,
  INSTA_MOODS,
  INSTA_POSITION_OPTIONS,
  INSTA_STYLES,
  INSTA_TEXT_TOGGLES,
  offsetsEqual,
  renderInstagramPostDetailed,
  sanitizeOffsets,
  selectWeekActivities,
  snapOffset,
  type InstaAlign,
  type InstaBackgroundImage,
  type InstaBlockBox,
  type InstaBlockId,
  type InstaBranding,
  type InstaCustomLayout,
  type InstaFormatId,
  type InstaOffsets,
  type InstaPosition,
  type InstaPostOptions,
  type InstaSnapGuide,
  type InstaTextToggleKey,
} from "@/lib/instagram-post";
import {
  addInstaPreset,
  createInstaPreset,
  INSTA_AUTOSAVE_STORAGE_KEY,
  INSTA_PRESETS_STORAGE_KEY,
  MAX_INSTA_TEXT_LENGTH,
  parseInstaAutosave,
  parseInstaPresets,
  serializeInstaAutosave,
  serializeInstaPresets,
  type InstaAutosaveState,
  type InstaPreset,
} from "@/lib/instagram-presets";
import type { ActivitySummary } from "@/lib/intervals/types";
import { getSportLabel } from "@/lib/sports";
import { formatDistanceShort, formatDurationShort } from "@/lib/units";
import { cn } from "@/lib/utils";

const RECENT_COUNT = 12;
const MAX_BACKGROUND_BYTES = 12 * 1024 * 1024;
const MAX_OFFSET = 0.9;
const MAX_HISTORY = 50;
const AUTOSAVE_DELAY_MS = 300;
const DOWNLOAD_GAP_MS = 180;

const BLOCK_LABELS: Record<InstaBlockId, string> = {
  eyebrow: "Sport & date",
  title: "Title",
  hero: "Main result",
  stats: "Stats",
  custom: "Custom text",
  brand: "Branding",
};

const TOOL_BUTTON_CLASS =
  "inline-flex items-center gap-1 rounded-full border border-outline bg-surface px-2.5 py-1 text-xs font-medium text-muted transition-colors duration-150 hover:text-on-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-45";

type InstaMode = "single" | "week";

const MODE_OPTIONS: readonly SegmentedOption<InstaMode>[] = [
  { value: "single", label: "One post" },
  { value: "week", label: "Week batch" },
];

type CustomBackground = {
  image: InstaBackgroundImage;
};

type DragState = {
  id: InstaBlockId;
  pointerId: number;
  startX: number;
  startY: number;
  originX: number;
  originY: number;
  rectWidth: number;
  rectHeight: number;
  box: InstaBlockBox;
  otherBoxes: InstaBlockBox[];
  startOffsets: InstaOffsets;
  latestX: number;
  latestY: number;
};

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

function draftMeta(activity: ActivitySummary, units: "metric" | "imperial") {
  const parts: string[] = [];
  const day = getActivityDateKey(activity);
  if (day) parts.push(formatDayShort(day));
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

function clampOffsetValue(value: number): number {
  return Math.max(-MAX_OFFSET, Math.min(MAX_OFFSET, value));
}

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

function readLocalStorage(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeLocalStorage(key: string, value: string): void {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Storage can be full or blocked; the tool still works this session.
  }
}

/** Saved design and text for the first client render. Null on the server. */
function readInitialInstaState(): {
  options: InstaPostOptions;
  customTexts: Record<string, string>;
  selectedId: string | null;
  batchMode: boolean;
  weekStartKey: string | null;
  snapEnabled: boolean;
} | null {
  if (typeof window === "undefined") return null;
  const saved = parseInstaAutosave(
    readLocalStorage(INSTA_AUTOSAVE_STORAGE_KEY),
  );
  if (!saved) return null;
  return {
    options: applyDesign(DEFAULT_INSTA_OPTIONS, saved.design),
    customTexts: saved.customTexts,
    selectedId: saved.selectedId,
    batchMode: saved.batchMode,
    weekStartKey: saved.weekStart,
    snapEnabled: saved.snapEnabled,
  };
}

function readInitialInstaPresets(): InstaPreset[] {
  if (typeof window === "undefined") return [];
  return parseInstaPresets(readLocalStorage(INSTA_PRESETS_STORAGE_KEY));
}

function PostModeControl({
  batchMode,
  onChange,
}: {
  batchMode: boolean;
  onChange: (batchMode: boolean) => void;
}) {
  return (
    <div className="mt-4">
      <span
        id="insta-mode-label"
        className="block text-xs font-medium text-muted"
      >
        Post mode
      </span>
      <SegmentedControl<InstaMode>
        name="insta-mode"
        value={batchMode ? "week" : "single"}
        options={MODE_OPTIONS}
        onChange={(mode) => onChange(mode === "week")}
        labelledBy="insta-mode-label"
        className="mt-2"
      />
    </div>
  );
}

function WeekNav({
  weekStart,
  count,
  canGoNext,
  isCurrentWeek,
  onWeek,
  onThisWeek,
}: {
  weekStart: string;
  count: number;
  canGoNext: boolean;
  isCurrentWeek: boolean;
  onWeek: (delta: number) => void;
  onThisWeek: () => void;
}) {
  const navButtonClass =
    "grid size-8 shrink-0 place-items-center rounded-lg text-muted transition-colors duration-150 hover:bg-surface hover:text-on-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent disabled:hover:text-muted";
  return (
    <div className="mt-3">
      <div className="flex items-center justify-between gap-2 rounded-xl border border-outline bg-surface-muted/35 p-1.5">
        <button
          type="button"
          onClick={() => onWeek(-1)}
          aria-label="Previous week"
          className={navButtonClass}
        >
          <ChevronLeft
            aria-hidden="true"
            className="size-4"
            strokeWidth={1.9}
          />
        </button>
        <div className="min-w-0 text-center">
          <p className="truncate text-sm font-medium text-on-surface">
            {formatWeekLabel(weekStart)}
          </p>
          <p className="tnum text-[0.68rem] leading-snug text-muted">
            {count} {count === 1 ? "draft" : "drafts"}
          </p>
        </div>
        <button
          type="button"
          onClick={() => onWeek(1)}
          disabled={!canGoNext}
          aria-label="Next week"
          className={navButtonClass}
        >
          <ChevronRight
            aria-hidden="true"
            className="size-4"
            strokeWidth={1.9}
          />
        </button>
      </div>
      {isCurrentWeek ? null : (
        <button
          type="button"
          onClick={onThisWeek}
          className="mt-1.5 inline-flex items-center rounded-lg px-1.5 py-1 text-xs font-medium text-muted transition-colors duration-150 hover:text-on-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        >
          Back to this week
        </button>
      )}
    </div>
  );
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
  const { preferences } = usePreferences();
  const weekStartsOn = preferences.firstDayOfWeek;

  const range = useMemo(
    () => (today ? { from: addDays(today, -365), to: today } : null),
    [today],
  );
  const query = useActivitiesRange(range);

  const [initial] = useState(readInitialInstaState);
  const [search, setSearch] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(
    () => initial?.selectedId ?? null,
  );
  const [options, setOptions] = useState<InstaPostOptions>(
    () => initial?.options ?? DEFAULT_INSTA_OPTIONS,
  );
  const [customTexts, setCustomTexts] = useState<Record<string, string>>(
    () => initial?.customTexts ?? {},
  );
  const [batchMode, setBatchMode] = useState(
    () => initial?.batchMode ?? false,
  );
  const [weekStartKey, setWeekStartKey] = useState<string | null>(
    () => initial?.weekStartKey ?? null,
  );
  const [snapEnabled, setSnapEnabled] = useState(
    () => initial?.snapEnabled ?? true,
  );
  const [presets, setPresets] = useState<InstaPreset[]>(
    readInitialInstaPresets,
  );
  const [past, setPast] = useState<InstaOffsets[]>([]);
  const [future, setFuture] = useState<InstaOffsets[]>([]);
  const [guides, setGuides] = useState<InstaSnapGuide[]>([]);
  const [downloadingAll, setDownloadingAll] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [background, setBackground] = useState<CustomBackground | null>(null);
  const [backgroundError, setBackgroundError] = useState<string | null>(null);
  const [brandMark, setBrandMark] = useState<HTMLImageElement | null>(null);
  const [activeBlock, setActiveBlock] = useState<InstaBlockId | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const backgroundFileRef = useRef<HTMLInputElement>(null);
  const backgroundUrlRef = useRef<string | null>(null);
  const dragRef = useRef<DragState | null>(null);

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

  const selectedActivity = useMemo(
    () => activities.find((activity) => activity.id === selectedId) ?? null,
    [activities, selectedId],
  );

  const currentWeekStart = today
    ? startOfWeekKey(today, weekStartsOn)
    : null;

  // Before a week is picked, start from the selected activity's week.
  const fallbackWeekStart = useMemo(() => {
    const anchorDate =
      (selectedActivity && getActivityDateKey(selectedActivity)) ??
      (recent[0] && getActivityDateKey(recent[0])) ??
      today;
    return anchorDate ? startOfWeekKey(anchorDate, weekStartsOn) : null;
  }, [selectedActivity, recent, today, weekStartsOn]);
  const activeWeekStart = weekStartKey ?? fallbackWeekStart;
  const weekActivities = useMemo(
    () =>
      activeWeekStart
        ? selectWeekActivities(activities, activeWeekStart)
        : [],
    [activities, activeWeekStart],
  );
  const canGoNextWeek = Boolean(
    activeWeekStart &&
      currentWeekStart &&
      addDays(activeWeekStart, 7) <= currentWeekStart,
  );

  const singleEffectiveId = selectedId ?? recent[0]?.id ?? null;
  const batchEffectiveId = useMemo(
    () =>
      weekActivities.find((activity) => activity.id === selectedId)?.id ??
      weekActivities[0]?.id ??
      null,
    [weekActivities, selectedId],
  );
  const effectiveId = batchMode ? batchEffectiveId : singleEffectiveId;
  const selected =
    activities.find((activity) => activity.id === effectiveId) ?? null;

  const postData = useMemo(
    () =>
      selected ? buildInstagramPostData(selected, unitSystem) : null,
    [selected, unitSystem],
  );
  const selectedCustomText = effectiveId
    ? (customTexts[effectiveId] ?? "")
    : "";
  const postOptions = useMemo<InstaPostOptions>(
    () => ({ ...options, customText: selectedCustomText }),
    [options, selectedCustomText],
  );

  // The drawn post and its block boxes are pure outputs of the options, so
  // dragging only needs to change options and the preview redraws with them.
  const rendered = useMemo(() => {
    if (!postData || typeof document === "undefined") return null;
    return renderInstagramPostDetailed(
      postData,
      postOptions,
      background ? background.image : null,
      brandMark,
    );
  }, [postData, postOptions, background, brandMark]);
  const blocks = rendered?.blocks ?? [];
  const offsets = useMemo(
    () => sanitizeOffsets(options.offsets),
    [options.offsets],
  );
  const formatDef =
    INSTA_FORMATS.find((item) => item.id === options.format) ??
    INSTA_FORMATS[0]!;
  const activeStyle =
    INSTA_STYLES.find((item) => item.id === options.style) ?? INSTA_STYLES[0]!;
  const activeId =
    activeBlock && blocks.some((box) => box.id === activeBlock)
      ? activeBlock
      : null;
  const activeBox = activeId
    ? (blocks.find((box) => box.id === activeId) ?? null)
    : null;
  const activeHasOffset = Boolean(activeId && offsets[activeId]);
  const hasOffsets = Object.keys(offsets).length > 0;
  const draftIndex = batchMode
    ? weekActivities.findIndex((activity) => activity.id === effectiveId)
    : -1;
  const draftNumber = draftIndex >= 0 ? draftIndex + 1 : 0;

  useEffect(() => {
    const timer = window.setTimeout(() => {
      const state: InstaAutosaveState = {
        design: designFromOptions(options),
        customTexts,
        selectedId,
        batchMode,
        weekStart: weekStartKey,
        snapEnabled,
      };
      writeLocalStorage(
        INSTA_AUTOSAVE_STORAGE_KEY,
        serializeInstaAutosave(state),
      );
    }, AUTOSAVE_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [
    options,
    customTexts,
    selectedId,
    batchMode,
    weekStartKey,
    snapEnabled,
  ]);

  useEffect(() => {
    writeLocalStorage(
      INSTA_PRESETS_STORAGE_KEY,
      serializeInstaPresets(presets),
    );
  }, [presets]);

  useEffect(
    () => () => {
      if (backgroundUrlRef.current) {
        URL.revokeObjectURL(backgroundUrlRef.current);
      }
    },
    [],
  );

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !rendered) return;
    canvas.width = rendered.canvas.width;
    canvas.height = rendered.canvas.height;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(rendered.canvas, 0, 0);
  }, [rendered]);

  useEffect(() => {
    let active = true;
    const image = new Image();
    image.onload = () => {
      if (active) setBrandMark(image);
    };
    image.src = "/icons/brand-mark.png";
    return () => {
      active = false;
      image.onload = null;
    };
  }, []);

  function resetFeedback() {
    setStatus(null);
    setCopied(false);
  }

  function updateOptions(patch: Partial<InstaPostOptions>) {
    setOptions((current) => ({ ...current, ...patch }));
    resetFeedback();
  }

  function updateToggle(key: InstaTextToggleKey, value: boolean) {
    setOptions((current) => ({ ...current, [key]: value }));
    resetFeedback();
  }

  function updateCustomText(value: string) {
    if (!effectiveId) return;
    const clipped = value.slice(0, MAX_INSTA_TEXT_LENGTH);
    setCustomTexts((current) => {
      const next = { ...current };
      if (clipped.length === 0) delete next[effectiveId];
      else next[effectiveId] = clipped;
      return next;
    });
    resetFeedback();
  }

  function updateCustomField(
    key:
      | "backgroundTop"
      | "backgroundBottom"
      | "accent"
      | "text"
      | "muted"
      | "panel",
    value: string,
  ) {
    setOptions((current) => ({
      ...current,
      custom: { ...current.custom, [key]: value },
    }));
    resetFeedback();
  }

  /** Dragging changes the offset every move; history is recorded on release. */
  function setLiveBlockOffset(id: InstaBlockId, x: number, y: number) {
    const nextX = clampOffsetValue(x);
    const nextY = clampOffsetValue(y);
    setOptions((current) => {
      const nextOffsets = { ...current.offsets };
      if (nextX === 0 && nextY === 0) delete nextOffsets[id];
      else nextOffsets[id] = { x: nextX, y: nextY };
      return { ...current, offsets: nextOffsets };
    });
    resetFeedback();
  }

  /** Change offsets with one undo step. */
  function commitOffsets(next: InstaOffsets) {
    const clean = sanitizeOffsets(next);
    const previous = sanitizeOffsets(options.offsets);
    if (offsetsEqual(previous, clean)) return;
    setPast((stack) => [...stack.slice(-(MAX_HISTORY - 1)), previous]);
    setFuture([]);
    setOptions((current) => ({ ...current, offsets: clean }));
    setGuides([]);
    resetFeedback();
  }

  function setBlockOffset(id: InstaBlockId, x: number, y: number) {
    const next: InstaOffsets = { ...sanitizeOffsets(options.offsets) };
    const nextX = clampOffsetValue(x);
    const nextY = clampOffsetValue(y);
    if (nextX === 0 && nextY === 0) delete next[id];
    else next[id] = { x: nextX, y: nextY };
    commitOffsets(next);
  }

  function resetBlock(id: InstaBlockId) {
    const next: InstaOffsets = { ...sanitizeOffsets(options.offsets) };
    delete next[id];
    commitOffsets(next);
  }

  function resetLayout() {
    commitOffsets({});
    setActiveBlock(null);
  }

  function undo() {
    const previous = past[past.length - 1];
    if (!previous) return;
    setPast((stack) => stack.slice(0, -1));
    setFuture((stack) =>
      [sanitizeOffsets(options.offsets), ...stack].slice(0, MAX_HISTORY),
    );
    setOptions((current) => ({
      ...current,
      offsets: sanitizeOffsets(previous),
    }));
    setGuides([]);
    resetFeedback();
  }

  function redo() {
    const next = future[0];
    if (!next) return;
    setFuture((stack) => stack.slice(1));
    setPast((stack) => [
      ...stack.slice(-(MAX_HISTORY - 1)),
      sanitizeOffsets(options.offsets),
    ]);
    setOptions((current) => ({
      ...current,
      offsets: sanitizeOffsets(next),
    }));
    setGuides([]);
    resetFeedback();
  }

  function handleSavePreset(name: string) {
    const preset = createInstaPreset(name, designFromOptions(options));
    setPresets((current) => addInstaPreset(current, preset));
    setStatus(`Saved “${preset.name}” on this device.`);
    setCopied(false);
  }

  function handleApplyPreset(preset: InstaPreset) {
    const nextOffsets = sanitizeOffsets(preset.design.offsets);
    const previousOffsets = sanitizeOffsets(options.offsets);
    if (!offsetsEqual(previousOffsets, nextOffsets)) {
      setPast((stack) => [
        ...stack.slice(-(MAX_HISTORY - 1)),
        previousOffsets,
      ]);
      setFuture([]);
    }
    setOptions((current) => ({
      ...applyDesign(current, preset.design),
      offsets: nextOffsets,
    }));
    setActiveBlock(null);
    setGuides([]);
    setStatus(`Applied “${preset.name}”.`);
    setCopied(false);
  }

  function handleDeletePreset(id: string) {
    setPresets((current) => current.filter((preset) => preset.id !== id));
  }

  function handleBatchMode(next: boolean) {
    if (next === batchMode) return;
    setBatchMode(next);
    if (next) {
      const anchorDate = (selected && getActivityDateKey(selected)) ?? today;
      if (anchorDate) setWeekStartKey(startOfWeekKey(anchorDate, weekStartsOn));
    } else if (effectiveId) {
      setSelectedId(effectiveId);
    }
    setActiveBlock(null);
    setGuides([]);
    resetFeedback();
  }

  function handleWeekStep(delta: number) {
    if (!activeWeekStart) return;
    let next = addDays(activeWeekStart, delta * 7);
    if (delta > 0 && currentWeekStart && next > currentWeekStart) {
      next = currentWeekStart;
    }
    setWeekStartKey(next);
    setActiveBlock(null);
    setGuides([]);
    resetFeedback();
  }

  function handleThisWeek() {
    if (currentWeekStart) setWeekStartKey(currentWeekStart);
    setGuides([]);
    resetFeedback();
  }

  function handleBackgroundFile(file: File | null) {
    if (!file) return;
    setBackgroundError(null);
    if (!file.type.startsWith("image/")) {
      setBackgroundError("Choose an image file, such as PNG, JPG, or WebP.");
      return;
    }
    if (file.size > MAX_BACKGROUND_BYTES) {
      setBackgroundError("That image is over 12 MB. Choose a smaller file.");
      return;
    }
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      if (backgroundUrlRef.current) {
        URL.revokeObjectURL(backgroundUrlRef.current);
      }
      backgroundUrlRef.current = url;
      setBackground({
        image: {
          image,
          width: image.naturalWidth,
          height: image.naturalHeight,
        },
      });
      resetFeedback();
    };
    image.onerror = () => {
      URL.revokeObjectURL(url);
      setBackgroundError("Could not read that image. Try another file.");
    };
    image.src = url;
  }

  function removeBackground() {
    if (backgroundUrlRef.current) {
      URL.revokeObjectURL(backgroundUrlRef.current);
      backgroundUrlRef.current = null;
    }
    setBackground(null);
    setBackgroundError(null);
    resetFeedback();
  }

  function handleSelect(id: string) {
    setSelectedId(id);
    setGuides([]);
    resetFeedback();
  }

  function handleDownload() {
    const canvas = canvasRef.current;
    if (!canvas || !postData) return;
    const link = document.createElement("a");
    link.href = canvas.toDataURL("image/png");
    link.download = getInstagramPostFilename(postData, postOptions);
    link.click();
    setCopied(false);
    setStatus("PNG downloaded.");
  }

  async function handleDownloadAll() {
    if (weekActivities.length === 0) return;
    setDownloadingAll(true);
    resetFeedback();
    try {
      for (let index = 0; index < weekActivities.length; index += 1) {
        const activity = weekActivities[index];
        if (!activity) continue;
        const data = buildInstagramPostData(activity, unitSystem);
        const draftOptions: InstaPostOptions = {
          ...options,
          customText: customTexts[activity.id] ?? "",
        };
        const result = renderInstagramPostDetailed(
          data,
          draftOptions,
          background ? background.image : null,
          brandMark,
        );
        const link = document.createElement("a");
        link.href = result.canvas.toDataURL("image/png");
        link.download = getInstagramPostFilename(data, draftOptions);
        link.click();
        if (index < weekActivities.length - 1) await wait(DOWNLOAD_GAP_MS);
      }
      setCopied(false);
      setStatus(
        `${weekActivities.length} ${
          weekActivities.length === 1 ? "PNG" : "PNGs"
        } downloaded.`,
      );
    } catch {
      setStatus("Could not download all drafts. Try one draft at a time.");
    } finally {
      setDownloadingAll(false);
    }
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

  function hitBlock(clientX: number, clientY: number) {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    const x = ((clientX - rect.left) / rect.width) * formatDef.width;
    const y = ((clientY - rect.top) / rect.height) * formatDef.height;
    for (let index = blocks.length - 1; index >= 0; index -= 1) {
      const box = blocks[index];
      if (!box) continue;
      if (
        x >= box.x &&
        x <= box.x + box.width &&
        y >= box.y &&
        y <= box.y + box.height
      ) {
        return { box, rect };
      }
    }
    return null;
  }

  function handlePointerDown(event: ReactPointerEvent<HTMLDivElement>) {
    const hit = hitBlock(event.clientX, event.clientY);
    if (!hit) {
      setActiveBlock(null);
      return;
    }
    event.preventDefault();
    event.currentTarget.focus();
    event.currentTarget.setPointerCapture(event.pointerId);
    const origin = offsets[hit.box.id] ?? { x: 0, y: 0 };
    dragRef.current = {
      id: hit.box.id,
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      originX: origin.x,
      originY: origin.y,
      rectWidth: hit.rect.width,
      rectHeight: hit.rect.height,
      box: hit.box,
      otherBoxes: blocks.filter((box) => box.id !== hit.box.id),
      startOffsets: sanitizeOffsets(options.offsets),
      latestX: origin.x,
      latestY: origin.y,
    };
    setActiveBlock(hit.box.id);
    setGuides([]);
  }

  function handlePointerMove(event: ReactPointerEvent<HTMLDivElement>) {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    const dx = (event.clientX - drag.startX) / drag.rectWidth;
    const dy = (event.clientY - drag.startY) / drag.rectHeight;
    const rawX = clampOffsetValue(drag.originX + dx);
    const rawY = clampOffsetValue(drag.originY + dy);
    let nextX = rawX;
    let nextY = rawY;
    let nextGuides: InstaSnapGuide[] = [];
    if (snapEnabled) {
      const snapped = snapOffset({
        box: drag.box,
        from: { x: drag.originX, y: drag.originY },
        to: { x: rawX, y: rawY },
        canvasWidth: formatDef.width,
        canvasHeight: formatDef.height,
        otherBoxes: drag.otherBoxes,
      });
      nextX = snapped.offset.x;
      nextY = snapped.offset.y;
      nextGuides = snapped.guides;
    }
    drag.latestX = nextX;
    drag.latestY = nextY;
    setGuides(nextGuides);
    setLiveBlockOffset(drag.id, nextX, nextY);
  }

  function endDrag(event: ReactPointerEvent<HTMLDivElement>) {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    dragRef.current = null;
    setGuides([]);
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    const finalOffsets: InstaOffsets = { ...drag.startOffsets };
    if (drag.latestX === 0 && drag.latestY === 0) delete finalOffsets[drag.id];
    else finalOffsets[drag.id] = { x: drag.latestX, y: drag.latestY };
    if (!offsetsEqual(finalOffsets, drag.startOffsets)) {
      setPast((stack) => [...stack.slice(-(MAX_HISTORY - 1)), drag.startOffsets]);
      setFuture([]);
    }
  }

  function handleDoubleClick(event: ReactMouseEvent<HTMLDivElement>) {
    const hit = hitBlock(event.clientX, event.clientY);
    if (!hit) return;
    resetBlock(hit.box.id);
    setActiveBlock(hit.box.id);
  }

  function handleKeyDown(event: ReactKeyboardEvent<HTMLDivElement>) {
    const key = event.key.toLowerCase();
    if ((event.metaKey || event.ctrlKey) && key === "z") {
      event.preventDefault();
      if (event.shiftKey) redo();
      else undo();
      return;
    }
    if ((event.metaKey || event.ctrlKey) && key === "y") {
      event.preventDefault();
      redo();
      return;
    }
    if (!activeId) return;
    if (event.key === "Escape") {
      setActiveBlock(null);
      return;
    }
    const step = event.shiftKey ? 0.02 : 0.005;
    let dx = 0;
    let dy = 0;
    if (event.key === "ArrowLeft") dx = -step;
    else if (event.key === "ArrowRight") dx = step;
    else if (event.key === "ArrowUp") dy = -step;
    else if (event.key === "ArrowDown") dy = step;
    else return;
    event.preventDefault();
    const origin = offsets[activeId] ?? { x: 0, y: 0 };
    setBlockOffset(activeId, origin.x + dx, origin.y + dy);
  }

  if (!today || query.isPending) return <PostSkeleton />;

  if (query.isError) {
    return (
      <section
        aria-label="Instagram post error"
        className="rounded-2xl surface-3d p-4 shadow-panel sm:p-6"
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

  if (activities.length === 0) {
    return (
      <section
        aria-label="No activities to post"
        className="rounded-2xl surface-3d p-4 shadow-panel sm:p-6"
      >
        <EmptyPanel
          pose="search"
          icon={Camera}
          title="No activities to post yet"
          body="Sync or upload an activity to intervals.icu, then come back to turn it into an Instagram post."
        />
      </section>
    );
  }

  if (batchMode && activeWeekStart && weekActivities.length === 0) {
    return (
      <div className="grid gap-4 lg:grid-cols-[minmax(0,420px)_minmax(0,1fr)] lg:items-start lg:gap-5">
        <section
          aria-labelledby="insta-activity-heading"
          className="rounded-2xl surface-3d p-4 shadow-panel sm:p-5"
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
                Build this week
              </h2>
              <p className="mt-0.5 text-sm leading-relaxed text-muted">
                Each workout in the week becomes its own post draft. Design
                once and apply it to all.
              </p>
            </div>
          </div>
          <PostModeControl batchMode={batchMode} onChange={handleBatchMode} />
          <WeekNav
            weekStart={activeWeekStart}
            count={weekActivities.length}
            canGoNext={canGoNextWeek}
            isCurrentWeek={activeWeekStart === currentWeekStart}
            onWeek={handleWeekStep}
            onThisWeek={handleThisWeek}
          />
          <p className="mt-3 rounded-lg border border-dashed border-outline px-3 py-4 text-center text-sm text-muted">
            No workouts this week. Move to another week to build drafts.
          </p>
        </section>
        <section
          aria-labelledby="insta-preview-heading"
          className="min-w-0 rounded-2xl surface-3d p-4 shadow-panel sm:p-5"
        >
          <h2
            id="insta-preview-heading"
            className="display-title text-[1.2rem] text-on-surface"
          >
            Preview
          </h2>
          <div className="mt-4 rounded-xl border border-dashed border-outline px-4 py-10 text-center">
            <Camera
              aria-hidden="true"
              className="mx-auto size-6 text-muted"
              strokeWidth={1.75}
            />
            <p className="mt-2.5 text-sm font-medium text-on-surface">
              No workouts this week
            </p>
            <p className="mx-auto mt-1 max-w-xs text-xs leading-relaxed text-muted">
              Pick another week to build drafts. Each workout in the week
              becomes its own post.
            </p>
          </div>
        </section>
      </div>
    );
  }

  if (!selected || !postData) {
    return (
      <section
        aria-label="No activities to post"
        className="rounded-2xl surface-3d p-4 shadow-panel sm:p-6"
      >
        <EmptyPanel
          pose="search"
          icon={Camera}
          title="No activities to post yet"
          body="Sync or upload an activity to intervals.icu, then come back to turn it into an Instagram post."
        />
      </section>
    );
  }

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,420px)_minmax(0,1fr)] lg:items-start lg:gap-5">
      <div className="min-w-0 space-y-4">
        {/* Activity picker */}
        <section
          aria-labelledby="insta-activity-heading"
          className="rounded-2xl surface-3d p-4 shadow-panel sm:p-5"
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
                {batchMode ? "Build this week" : "Pick an activity"}
              </h2>
              <p className="mt-0.5 text-sm leading-relaxed text-muted">
                {batchMode
                  ? "Each workout in the week becomes its own post draft. Design once and apply it to all."
                  : "Choose from your recent sessions or search the last year."}
              </p>
            </div>
          </div>

          <PostModeControl batchMode={batchMode} onChange={handleBatchMode} />

          {batchMode && activeWeekStart ? (
            <>
              <WeekNav
                weekStart={activeWeekStart}
                count={weekActivities.length}
                canGoNext={canGoNextWeek}
                isCurrentWeek={activeWeekStart === currentWeekStart}
                onWeek={handleWeekStep}
                onThisWeek={handleThisWeek}
              />
              <p className="mt-3 text-xs font-medium text-muted">
                Drafts for this week
              </p>
              <ul className="mt-2 flex max-h-72 flex-col gap-1.5 overflow-y-auto pr-1">
                {weekActivities.map((activity) => {
                  const isSelected = activity.id === effectiveId;
                  return (
                    <li key={activity.id}>
                      <button
                        type="button"
                        onClick={() => handleSelect(activity.id)}
                        aria-pressed={isSelected}
                        aria-label={`Draft: ${activity.name || getSportLabel(activity.type)}`}
                        className={cn(
                          "flex w-full items-center gap-2.5 rounded-lg border px-3 py-2 text-left transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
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
                            {draftMeta(activity, unitSystem)}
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
            </>
          ) : (
            <>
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
                            "flex w-full items-center gap-2.5 rounded-lg border px-3 py-2 text-left transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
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
            </>
          )}
        </section>

        {/* Design options */}
        <section
          aria-labelledby="insta-design-heading"
          className="rounded-2xl surface-3d p-4 shadow-panel sm:p-5"
        >
          <h2
            id="insta-design-heading"
            className="display-title text-[1.2rem] text-on-surface"
          >
            Design your post
          </h2>
          {batchMode ? (
            <p className="mt-1 text-xs leading-relaxed text-muted">
              These settings apply to every draft in the week. Each draft keeps
              its own custom text.
            </p>
          ) : null}

          <InstagramSavedDesigns
            presets={presets}
            onApply={handleApplyPreset}
            onSave={handleSavePreset}
            onDelete={handleDeletePreset}
          />

          <fieldset className="mt-4">
            <legend className="text-xs font-medium text-muted">Style</legend>
            <div className="mt-2 grid grid-cols-2 gap-2">
              {INSTA_STYLES.map((style) => {
                const active = style.id === options.style;
                const swatch =
                  style.id === "custom"
                    ? ([
                        options.custom.backgroundTop,
                        options.custom.accent,
                        options.custom.text,
                      ] as const)
                    : style.swatch;
                return (
                  <button
                    key={style.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => updateOptions({ style: style.id })}
                    className={cn(
                      "flex flex-col items-stretch gap-1.5 rounded-lg border p-2 text-left transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
                      active
                        ? "border-primary bg-primary-container/25 ring-1 ring-primary"
                        : "border-outline bg-surface hover:bg-surface-muted/60",
                    )}
                  >
                    <span
                      aria-hidden="true"
                      className="flex h-7 w-full overflow-hidden rounded-md border border-outline"
                    >
                      {swatch.map((color, index) => (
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

          {options.style === "custom" ? (
            <div className="mt-4 rounded-xl border border-outline bg-surface-muted/35 p-3">
              <span
                id="insta-custom-layout-label"
                className="block text-xs font-medium text-muted"
              >
                Custom layout
              </span>
              <SegmentedControl<InstaCustomLayout>
                name="insta-custom-layout"
                value={options.custom.layout}
                options={INSTA_CUSTOM_LAYOUT_OPTIONS}
                onChange={(layout) =>
                  updateOptions({
                    custom: { ...options.custom, layout },
                  })
                }
                labelledBy="insta-custom-layout-label"
                className="mt-2"
              />
              <p className="mt-3 text-xs font-medium text-muted">
                Custom colors
              </p>
              <div className="mt-2 grid gap-2 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
                {INSTA_CUSTOM_COLOR_FIELDS.map((field) => (
                  <label
                    key={field.key}
                    className="flex items-center gap-2.5 rounded-lg border border-outline bg-surface px-2.5 py-2"
                  >
                    <input
                      type="color"
                      value={options.custom[field.key]}
                      onChange={(event) =>
                        updateCustomField(field.key, event.target.value)
                      }
                      className="size-8 shrink-0 cursor-pointer rounded-md border border-outline bg-transparent p-0.5"
                    />
                    <span className="min-w-0">
                      <span className="block text-xs font-medium text-on-surface">
                        {field.label}
                      </span>
                      <span className="tnum block font-mono text-[0.65rem] uppercase text-muted">
                        {options.custom[field.key]}
                      </span>
                    </span>
                  </label>
                ))}
              </div>
            </div>
          ) : null}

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
            {options.style === "custom" ? null : (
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
                            "grid size-8 place-items-center rounded-full border-2 border-surface shadow-panel peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-ring",
                            checked &&
                              "ring-2 ring-primary ring-offset-2 ring-offset-surface",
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
            )}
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

          <fieldset className="mt-4 border-t border-outline pt-4">
            <legend className="text-xs font-medium text-muted">
              Text on the post
            </legend>
            <p className="mt-0.5 text-xs leading-relaxed text-muted">
              Turn any part of the post text on or off, or add your own line.
            </p>
            <div className="mt-2.5 grid gap-1.5 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
              {INSTA_TEXT_TOGGLES.map((toggle) => (
                <div
                  key={toggle.key}
                  className="flex items-center justify-between gap-3 rounded-lg border border-outline bg-surface-muted/35 px-3 py-2"
                >
                  <span className="min-w-0">
                    <span
                      id={`insta-text-${toggle.key}`}
                      className="block text-xs font-semibold text-on-surface"
                    >
                      {toggle.label}
                    </span>
                    <span className="block text-[0.68rem] leading-snug text-muted">
                      {toggle.description}
                    </span>
                  </span>
                  <ToggleSwitch
                    labelledBy={`insta-text-${toggle.key}`}
                    checked={options[toggle.key]}
                    onChange={(value) => updateToggle(toggle.key, value)}
                  />
                </div>
              ))}
            </div>
            <label
              htmlFor="insta-custom-text"
              className="mt-3 block text-xs font-semibold text-on-surface"
            >
              Custom text
            </label>
            <textarea
              id="insta-custom-text"
              value={selectedCustomText}
              onChange={(event) => updateCustomText(event.target.value)}
              rows={2}
              maxLength={MAX_INSTA_TEXT_LENGTH}
              placeholder="Add your own line, such as a race, shout-out, or @handle"
              className="mt-1.5 w-full resize-y rounded-2xl surface-3d px-3 py-2 text-sm font-normal text-on-surface outline-none transition-colors placeholder:text-muted/70 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            />
            <p className="mt-1 text-[0.68rem] text-muted">
              {batchMode
                ? "Up to 3 lines. Each draft in the week keeps its own custom text."
                : "Up to 3 lines. Shown at the bottom of the post."}
            </p>
          </fieldset>

          <div className="mt-4 border-t border-outline pt-4">
            <span
              id="insta-branding-label"
              className="block text-xs font-medium text-muted"
            >
              Branding
            </span>
            <p className="mt-0.5 text-xs leading-relaxed text-muted">
              Add the zone2.fyi hare mark, a Strava badge, or both. Drag the
              branding on the preview to move it.
            </p>
            <SegmentedControl<InstaBranding>
              name="insta-branding"
              value={options.branding}
              options={INSTA_BRANDING_OPTIONS}
              onChange={(branding) => updateOptions({ branding })}
              labelledBy="insta-branding-label"
              className="mt-2"
            />
          </div>

          <div className="mt-4 border-t border-outline pt-4">
            <div className="flex items-start justify-between gap-4">
              <div className="min-w-0">
                <p
                  id="insta-bg-label"
                  className="text-sm font-medium text-on-surface"
                >
                  Background
                </p>
                <p className="mt-0.5 text-xs leading-relaxed text-muted">
                  {options.background
                    ? background
                      ? "Your own background image, fitted to the post."
                      : "Full backdrop in the style colors."
                    : "Off gives a transparent PNG with only the content card."}
                </p>
              </div>
              <ToggleSwitch
                checked={options.background}
                onChange={(enabled) => updateOptions({ background: enabled })}
                labelledBy="insta-bg-label"
              />
            </div>

            <div className="mt-3 flex flex-wrap items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => backgroundFileRef.current?.click()}
              >
                <ImagePlus
                  aria-hidden="true"
                  className="size-3.5"
                  strokeWidth={1.9}
                />
                {background ? "Change background" : "Use my background"}
              </Button>
              {background ? (
                <Button variant="ghost" size="sm" onClick={removeBackground}>
                  <X aria-hidden="true" className="size-3.5" strokeWidth={2} />
                  Remove
                </Button>
              ) : null}
              <input
                ref={backgroundFileRef}
                id="insta-bg-file"
                type="file"
                accept="image/*"
                className="sr-only"
                onChange={(event) => {
                  const file = event.target.files?.[0] ?? null;
                  event.target.value = "";
                  handleBackgroundFile(file);
                }}
              />
            </div>
            {background ? (
              <div className="mt-3">
                <label
                  htmlFor="insta-bg-shade"
                  className="flex items-center justify-between gap-3 text-xs font-medium text-on-surface"
                >
                  <span>Background shade</span>
                  <span className="tnum text-muted">
                    {options.backgroundShade}%
                  </span>
                </label>
                <input
                  id="insta-bg-shade"
                  type="range"
                  min={0}
                  max={90}
                  step={5}
                  value={options.backgroundShade}
                  onChange={(event) =>
                    updateOptions({
                      backgroundShade: Number(event.target.value),
                    })
                  }
                  className="mt-2 w-full accent-[var(--primary)]"
                />
                <p className="mt-1 text-[0.68rem] text-muted">
                  Tints your image with the style color so the text stays easy
                  to read.
                </p>
              </div>
            ) : null}
            {backgroundError ? (
              <p role="alert" className="mt-2 text-xs text-error">
                {backgroundError}
              </p>
            ) : null}
            <p className="mt-2 text-[0.68rem] leading-relaxed text-muted">
              Your background image stays on this device and is not saved with
              the design. Nothing is uploaded.
            </p>
          </div>
        </section>
      </div>

      {/* Preview */}
      <section
        aria-labelledby="insta-preview-heading"
        className="min-w-0 rounded-2xl surface-3d p-4 shadow-panel sm:p-5 lg:sticky lg:top-20"
      >
        <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
          <h2
            id="insta-preview-heading"
            className="display-title text-[1.2rem] text-on-surface"
          >
            Preview
          </h2>
          <p className="tnum text-xs font-medium text-muted">
            {draftNumber > 0
              ? `Draft ${draftNumber} of ${weekActivities.length} · `
              : ""}
            {activeStyle.label} · {formatDef.size} px · PNG
          </p>
        </div>

        <div
          className="mt-4 flex min-h-[240px] items-center justify-center overflow-hidden rounded-xl border border-outline p-3 sm:p-5"
          style={CHECKER_STYLE}
        >
          <div className="relative inline-flex max-w-full">
            <canvas
              ref={canvasRef}
              role="img"
              aria-label={`Instagram post preview for ${postData.title}: ${postData.sport}, ${postData.heroValue} ${postData.heroUnit} in the ${activeStyle.label} style`}
              className="block h-auto max-h-[62vh] w-auto max-w-full rounded-lg shadow-panel"
            />
            <div
              role="group"
              aria-label="Post preview canvas. Drag a block to move it, or pick a block below and use the arrow keys."
              tabIndex={0}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={endDrag}
              onPointerCancel={endDrag}
              onDoubleClick={handleDoubleClick}
              onKeyDown={handleKeyDown}
              className="absolute inset-0 cursor-grab touch-none rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-ring/60 active:cursor-grabbing"
            >
              {guides.map((guide) =>
                guide.axis === "x" ? (
                  <span
                    key={`guide-x-${guide.position}`}
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-y-0 w-px bg-primary"
                    style={{ left: `${guide.position * 100}%` }}
                  />
                ) : (
                  <span
                    key={`guide-y-${guide.position}`}
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-x-0 h-px bg-primary"
                    style={{ top: `${guide.position * 100}%` }}
                  />
                ),
              )}
              {activeBox ? (
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute rounded-md border-2 border-dashed border-primary bg-primary/5"
                  style={{
                    left: `${(activeBox.x / formatDef.width) * 100}%`,
                    top: `${(activeBox.y / formatDef.height) * 100}%`,
                    width: `${(activeBox.width / formatDef.width) * 100}%`,
                    height: `${(activeBox.height / formatDef.height) * 100}%`,
                  }}
                />
              ) : null}
            </div>
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={undo}
            disabled={past.length === 0}
            title="Undo layout (Ctrl+Z)"
            className={TOOL_BUTTON_CLASS}
          >
            <Undo2 aria-hidden="true" className="size-3.5" strokeWidth={1.9} />
            Undo
          </button>
          <button
            type="button"
            onClick={redo}
            disabled={future.length === 0}
            title="Redo layout (Ctrl+Shift+Z)"
            className={TOOL_BUTTON_CLASS}
          >
            <Redo2 aria-hidden="true" className="size-3.5" strokeWidth={1.9} />
            Redo
          </button>
          <button
            type="button"
            onClick={() => setSnapEnabled((value) => !value)}
            aria-pressed={snapEnabled}
            title="Snap blocks to the center and to each other while dragging"
            className={cn(
              TOOL_BUTTON_CLASS,
              snapEnabled && "border-primary bg-primary-container/30 text-on-surface",
            )}
          >
            <Magnet aria-hidden="true" className="size-3.5" strokeWidth={1.9} />
            Snap
          </button>
          <button
            type="button"
            onClick={() => {
              if (activeId) resetBlock(activeId);
            }}
            disabled={!activeId || !activeHasOffset}
            title="Reset the selected block"
            className={TOOL_BUTTON_CLASS}
          >
            <RotateCcw
              aria-hidden="true"
              className="size-3.5"
              strokeWidth={1.9}
            />
            Reset block
          </button>
          {hasOffsets ? (
            <button
              type="button"
              onClick={resetLayout}
              className={cn(TOOL_BUTTON_CLASS, "ml-auto")}
            >
              <RotateCcw
                aria-hidden="true"
                className="size-3.5"
                strokeWidth={1.9}
              />
              Reset layout
            </button>
          ) : null}
        </div>

        {blocks.length > 0 ? (
          <div className="mt-2.5">
            <div className="flex flex-wrap items-center gap-1.5">
              {blocks.map((box) => {
                const active = box.id === activeId;
                return (
                  <button
                    key={box.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setActiveBlock(active ? null : box.id)}
                    className={cn(
                      "rounded-full border px-2.5 py-1 text-xs font-medium transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
                      active
                        ? "border-primary bg-primary-container/30 text-on-surface"
                        : "border-outline bg-surface text-muted hover:text-on-surface",
                    )}
                  >
                    {BLOCK_LABELS[box.id]}
                  </button>
                );
              })}
            </div>
            <p className="mt-2 flex items-start gap-1.5 text-xs leading-relaxed text-muted">
              <Move
                aria-hidden="true"
                className="mt-0.5 size-3.5 shrink-0"
                strokeWidth={1.8}
              />
              Drag a block on the preview to move it. Snap lines show when a
              block lines up with the center or another block. Pick a block
              name, then use the arrow keys to nudge it. Double-click a block to
              reset it.
            </p>
          </div>
        ) : null}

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
          {batchMode ? (
            <Button
              onClick={() => void handleDownloadAll()}
              disabled={downloadingAll || weekActivities.length === 0}
            >
              <Download
                aria-hidden="true"
                className="size-3.5"
                strokeWidth={1.9}
              />
              {downloadingAll
                ? "Preparing..."
                : `Download all (${weekActivities.length})`}
            </Button>
          ) : null}
          <Button
            variant={batchMode ? "outline" : undefined}
            onClick={handleDownload}
          >
            <Download
              aria-hidden="true"
              className="size-3.5"
              strokeWidth={1.9}
            />
            {batchMode ? "Download this draft" : "Download PNG"}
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
          {batchMode
            ? " Download all saves one PNG for each draft in the week. Your browser may ask to allow multiple downloads."
            : ""}
        </p>
      </section>
    </div>
  );
}
