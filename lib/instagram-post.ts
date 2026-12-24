import { getActivityDateKey } from "@/lib/calendar";
import { addDays } from "@/lib/date-keys";
import type { ActivitySummary } from "@/lib/intervals/types";
import { getSportGroup, getSportLabel, type SportGroupId } from "@/lib/sports";
import {
  formatDistanceShort,
  formatDurationShort,
  formatElevation,
  formatPace,
  formatSpeed,
  formatSwimPace,
  type UnitSystem,
} from "@/lib/units";

/* -------------------------------------------------------------------------- */
/* Options                                                                    */
/* -------------------------------------------------------------------------- */

export type InstaFormatId = "square" | "portrait" | "story";
export type InstaStyleId =
  | "scoreboard"
  | "paper"
  | "block"
  | "neon"
  | "postcard"
  | "minimal"
  | "dawn"
  | "trail"
  | "tide"
  | "news"
  | "custom";
export type InstaPosition = "top" | "center" | "bottom";
export type InstaAlign = "left" | "center";
export type InstaMoodId = "papaya" | "teal" | "citron" | "rose" | "sky";
export type InstaBranding = "zone2" | "strava" | "both" | "none";

/** Movable parts of the post on the preview canvas. */
export type InstaBlockId =
  | "eyebrow"
  | "title"
  | "hero"
  | "stats"
  | "custom"
  | "brand";

export const INSTA_BLOCK_IDS: readonly InstaBlockId[] = [
  "eyebrow",
  "title",
  "hero",
  "stats",
  "custom",
  "brand",
];

/** Drag offsets as a fraction of the canvas width (x) and height (y). */
export type InstaBlockOffset = { x: number; y: number };
export type InstaOffsets = Partial<Record<InstaBlockId, InstaBlockOffset>>;

export type InstaBlockBox = {
  id: InstaBlockId;
  x: number;
  y: number;
  width: number;
  height: number;
};

export type InstaCustomLayout = "hero" | "editorial" | "postcard";

/** Colors and layout for the Custom style. */
export type InstaCustomTheme = {
  layout: InstaCustomLayout;
  backgroundTop: string;
  backgroundBottom: string;
  accent: string;
  text: string;
  muted: string;
  panel: string;
};

export const INSTA_CUSTOM_DEFAULTS: InstaCustomTheme = {
  layout: "hero",
  backgroundTop: "#101f24",
  backgroundBottom: "#0a1418",
  accent: "#ff7a45",
  text: "#f5f7f4",
  muted: "#9bb2b0",
  panel: "#1b3036",
};

export type InstaFormatDef = {
  id: InstaFormatId;
  label: string;
  size: string;
  width: number;
  height: number;
};

export const INSTA_FORMATS: readonly InstaFormatDef[] = [
  { id: "square", label: "Square", size: "1080 × 1080", width: 1080, height: 1080 },
  { id: "portrait", label: "Portrait", size: "1080 × 1350", width: 1080, height: 1350 },
  { id: "story", label: "Story", size: "1080 × 1920", width: 1080, height: 1920 },
];

export const INSTA_POSITION_OPTIONS: readonly {
  value: InstaPosition;
  label: string;
}[] = [
  { value: "top", label: "Top" },
  { value: "center", label: "Center" },
  { value: "bottom", label: "Bottom" },
];

export const INSTA_ALIGN_OPTIONS: readonly {
  value: InstaAlign;
  label: string;
}[] = [
  { value: "left", label: "Left" },
  { value: "center", label: "Center" },
];

export type InstaStyleDef = {
  id: InstaStyleId;
  label: string;
  description: string;
  layout: InstaCustomLayout;
  scheme: "dark" | "light";
  /** Three-color preview chip shown in the style picker. */
  swatch: readonly [string, string, string];
  bgTop: string;
  bgBottom: string;
  ink: string;
  muted: string;
  panel: string;
  line: string;
};

/** Ink, chalk, and petrol bases that match the rest of zone2.fyi. */
export const INSTA_STYLES: readonly InstaStyleDef[] = [
  {
    id: "scoreboard",
    label: "Scoreboard",
    description: "Dark stadium board with a huge result.",
    layout: "hero",
    scheme: "dark",
    swatch: ["#0b191d", "#ff7a45", "#edf4f1"],
    bgTop: "#0b191d",
    bgBottom: "#10262c",
    ink: "#edf4f1",
    muted: "#9bb2b0",
    panel: "rgba(255, 255, 255, 0.07)",
    line: "rgba(213, 235, 230, 0.16)",
  },
  {
    id: "paper",
    label: "Paper",
    description: "Light editorial sheet with ruled lines.",
    layout: "editorial",
    scheme: "light",
    swatch: ["#f3efe4", "#b84312", "#16211f"],
    bgTop: "#f4f0e6",
    bgBottom: "#ebe5d6",
    ink: "#16211f",
    muted: "#5a6663",
    panel: "#ffffff",
    line: "rgba(21, 26, 25, 0.16)",
  },
  {
    id: "block",
    label: "Bold block",
    description: "Full color field with oversized type.",
    layout: "hero",
    scheme: "light",
    swatch: ["#ff7a45", "#10201d", "#ffe9df"],
    bgTop: "#ff7a45",
    bgBottom: "#f0693a",
    ink: "#10201d",
    muted: "rgba(16, 32, 29, 0.7)",
    panel: "rgba(255, 255, 255, 0.24)",
    line: "rgba(16, 32, 29, 0.28)",
  },
  {
    id: "neon",
    label: "Neon night",
    description: "Dark night with a glowing result.",
    layout: "hero",
    scheme: "dark",
    swatch: ["#060b11", "#2fd3bd", "#f2fbff"],
    bgTop: "#060b11",
    bgBottom: "#0a1620",
    ink: "#f2fbff",
    muted: "#8fb7c4",
    panel: "rgba(255, 255, 255, 0.05)",
    line: "rgba(160, 230, 255, 0.18)",
  },
  {
    id: "postcard",
    label: "Postcard",
    description: "Framed card with a date stamp.",
    layout: "postcard",
    scheme: "light",
    swatch: ["#f6f0e2", "#b84312", "#2a2118"],
    bgTop: "#f7f1e3",
    bgBottom: "#ece2cd",
    ink: "#2a2118",
    muted: "#6d6052",
    panel: "#fffaf0",
    line: "rgba(42, 33, 24, 0.22)",
  },
  {
    id: "minimal",
    label: "Minimal",
    description: "Quiet space and one small accent.",
    layout: "editorial",
    scheme: "light",
    swatch: ["#fbfbf8", "#ff7a45", "#151a19"],
    bgTop: "#fbfbf8",
    bgBottom: "#f3f3ed",
    ink: "#151a19",
    muted: "#59635f",
    panel: "#ffffff",
    line: "rgba(21, 26, 25, 0.12)",
  },
  {
    id: "dawn",
    label: "Dawn",
    description: "Warm sunrise gradient with a low sun.",
    layout: "hero",
    scheme: "light",
    swatch: ["#ffe3b8", "#e0573f", "#2b1410"],
    bgTop: "#ffe3b8",
    bgBottom: "#f6b58d",
    ink: "#2b1410",
    muted: "#6b3a2b",
    panel: "rgba(255, 255, 255, 0.42)",
    line: "rgba(43, 20, 16, 0.22)",
  },
  {
    id: "trail",
    label: "Trail",
    description: "Deep forest green with map contours.",
    layout: "editorial",
    scheme: "dark",
    swatch: ["#0f231a", "#dbe85f", "#eef4e6"],
    bgTop: "#0f231a",
    bgBottom: "#173327",
    ink: "#eef4e6",
    muted: "#a5b8a0",
    panel: "rgba(255, 255, 255, 0.07)",
    line: "rgba(214, 236, 205, 0.18)",
  },
  {
    id: "tide",
    label: "Tide",
    description: "Pool-blue lanes with ripples.",
    layout: "hero",
    scheme: "dark",
    swatch: ["#06344d", "#6fe3d2", "#f2fbff"],
    bgTop: "#06344d",
    bgBottom: "#0b5a78",
    ink: "#f2fbff",
    muted: "#a8d3e4",
    panel: "rgba(255, 255, 255, 0.1)",
    line: "rgba(180, 230, 250, 0.24)",
  },
  {
    id: "news",
    label: "Newsprint",
    description: "Black and white editorial with a red rule.",
    layout: "editorial",
    scheme: "light",
    swatch: ["#f7f5ef", "#d7261e", "#111111"],
    bgTop: "#f7f5ef",
    bgBottom: "#ece8dc",
    ink: "#111111",
    muted: "#555555",
    panel: "#ffffff",
    line: "rgba(17, 17, 17, 0.25)",
  },
  {
    id: "custom",
    label: "Custom",
    description: "Your own colors, layout, and type.",
    layout: "hero",
    scheme: "dark",
    swatch: ["#101f24", "#ff7a45", "#f5f7f4"],
    bgTop: "#101f24",
    bgBottom: "#0a1418",
    ink: "#f5f7f4",
    muted: "#9bb2b0",
    panel: "#1b3036",
    line: "rgba(245, 247, 244, 0.2)",
  },
];

export const INSTA_CUSTOM_LAYOUT_OPTIONS: readonly {
  value: InstaCustomLayout;
  label: string;
}[] = [
  { value: "hero", label: "Hero" },
  { value: "editorial", label: "Editorial" },
  { value: "postcard", label: "Postcard" },
];

export const INSTA_CUSTOM_COLOR_FIELDS: readonly {
  key: keyof Pick<
    InstaCustomTheme,
    "backgroundTop" | "backgroundBottom" | "accent" | "text" | "muted" | "panel"
  >;
  label: string;
}[] = [
  { key: "backgroundTop", label: "Background" },
  { key: "backgroundBottom", label: "Background bottom" },
  { key: "accent", label: "Accent" },
  { key: "text", label: "Text" },
  { key: "muted", label: "Muted text" },
  { key: "panel", label: "Card" },
];

export type InstaMoodDef = {
  id: InstaMoodId;
  label: string;
  accent: string;
  onAccent: string;
};

/** Accent moods. The style keeps its own ink and backdrop. */
export const INSTA_MOODS: readonly InstaMoodDef[] = [
  { id: "papaya", label: "Papaya", accent: "#ff7a45", onAccent: "#1d0700" },
  { id: "teal", label: "Teal", accent: "#2fd3bd", onAccent: "#03231f" },
  { id: "citron", label: "Citron", accent: "#dbe85f", onAccent: "#1a2000" },
  { id: "rose", label: "Rose", accent: "#ff7fa8", onAccent: "#3a0016" },
  { id: "sky", label: "Sky", accent: "#6fb8ff", onAccent: "#04192e" },
];

export type InstaTextToggleKey =
  | "showEyebrow"
  | "showTitle"
  | "showHero"
  | "showStats";

/** Text blocks on the post that the user can turn on or off. */
export const INSTA_TEXT_TOGGLES: readonly {
  key: InstaTextToggleKey;
  label: string;
  description: string;
}[] = [
  {
    key: "showEyebrow",
    label: "Sport & date",
    description: "Sport and date line at the top.",
  },
  {
    key: "showTitle",
    label: "Title",
    description: "The activity name.",
  },
  {
    key: "showHero",
    label: "Main result",
    description: "The large distance or time number.",
  },
  {
    key: "showStats",
    label: "Stats",
    description: "Time, pace, heart rate, and other numbers.",
  },
];

/** Branding that can appear on the post. */
export const INSTA_BRANDING_OPTIONS: readonly {
  value: InstaBranding;
  label: string;
}[] = [
  { value: "zone2", label: "zone2.fyi" },
  { value: "strava", label: "Strava" },
  { value: "both", label: "Both" },
  { value: "none", label: "None" },
];

export type InstaPostOptions = {
  style: InstaStyleId;
  format: InstaFormatId;
  mood: InstaMoodId;
  background: boolean;
  position: InstaPosition;
  align: InstaAlign;
  showEyebrow: boolean;
  showTitle: boolean;
  showHero: boolean;
  showStats: boolean;
  /** Brand mark shown on the post: zone2.fyi, Strava, both, or none. */
  branding: InstaBranding;
  /** Colors and layout used when style is "custom". */
  custom: InstaCustomTheme;
  /** Drag positions for each block, as fractions of the canvas size. */
  offsets: InstaOffsets;
  /** Extra lines of your own text, one per line, shown at the bottom. */
  customText: string;
  /** 0 to 90: how much the style color covers a custom background image. */
  backgroundShade: number;
};

/** Shared post design: every option except the per-activity custom text. */
export type InstaDesign = Omit<InstaPostOptions, "customText">;

export const DEFAULT_INSTA_OPTIONS: InstaPostOptions = {
  style: "scoreboard",
  format: "square",
  mood: "papaya",
  background: true,
  position: "center",
  align: "left",
  showEyebrow: true,
  showTitle: true,
  showHero: true,
  showStats: true,
  branding: "zone2",
  custom: { ...INSTA_CUSTOM_DEFAULTS },
  offsets: {},
  customText: "",
  backgroundShade: 35,
};

/** An uploaded background image, already loaded for canvas drawing. */
export type InstaBackgroundImage = {
  image: CanvasImageSource;
  width: number;
  height: number;
};

/* -------------------------------------------------------------------------- */
/* Post data                                                                  */
/* -------------------------------------------------------------------------- */

export type InstaStat = { label: string; value: string };

export type InstaPostData = {
  id: string;
  title: string;
  sport: string;
  group: SportGroupId;
  dateKey: string | null;
  dateLabel: string;
  /** Short day and month for the postcard stamp, for example "14 DEC". */
  dateShort: string;
  year: string;
  heroValue: string;
  heroUnit: string;
  stats: InstaStat[];
};

function splitHero(text: string): { value: string; unit: string } {
  const trimmed = text.trim();
  const index = trimmed.lastIndexOf(" ");
  if (index <= 0) return { value: trimmed, unit: "" };
  return {
    value: trimmed.slice(0, index),
    unit: trimmed.slice(index + 1),
  };
}

function formatDateParts(key: string | null): {
  dateLabel: string;
  dateShort: string;
  year: string;
} {
  if (!key) return { dateLabel: "Recent activity", dateShort: "", year: "" };
  const date = new Date(`${key}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) {
    return { dateLabel: key, dateShort: "", year: "" };
  }
  try {
    return {
      dateLabel: new Intl.DateTimeFormat("en-US", {
        weekday: "short",
        day: "numeric",
        month: "short",
        year: "numeric",
        timeZone: "UTC",
      }).format(date),
      dateShort: `${date.getUTCDate()} ${new Intl.DateTimeFormat("en-US", {
        month: "short",
        timeZone: "UTC",
      })
        .format(date)
        .toUpperCase()}`,
      year: String(date.getUTCFullYear()),
    };
  } catch {
    return { dateLabel: key, dateShort: "", year: "" };
  }
}

function paceOrSpeedStat(
  activity: ActivitySummary,
  group: SportGroupId,
  units: UnitSystem,
): InstaStat | null {
  const speed = activity.averageSpeedMps;
  if (typeof speed !== "number" || !Number.isFinite(speed) || speed <= 0) {
    return null;
  }
  if (group === "run" || group === "walk") {
    return { label: "Pace", value: formatPace(1000 / speed, units) };
  }
  if (group === "swim") {
    return { label: "Pace", value: formatSwimPace(100 / speed, units) };
  }
  return { label: "Speed", value: formatSpeed(speed, units) };
}

/**
 * Shape one activity into the small set of facts drawn on the post. Missing
 * metrics (common for limited Strava stubs or strength sessions) are left out
 * instead of shown as empty values.
 */
export function buildInstagramPostData(
  activity: ActivitySummary,
  units: UnitSystem,
): InstaPostData {
  const group = getSportGroup(activity.type);
  const sport = getSportLabel(activity.type);
  const title = activity.name.trim() || `${sport} session`;
  const dateKey = getActivityDateKey(activity);
  const date = formatDateParts(dateKey);

  const hasDistance =
    typeof activity.distanceMeters === "number" &&
    Number.isFinite(activity.distanceMeters) &&
    activity.distanceMeters > 0;
  const hasTime =
    typeof activity.movingTimeSeconds === "number" &&
    Number.isFinite(activity.movingTimeSeconds) &&
    activity.movingTimeSeconds > 0;

  let hero: { value: string; unit: string };
  if (hasDistance) {
    hero = splitHero(formatDistanceShort(activity.distanceMeters, units));
  } else if (hasTime) {
    hero = { value: formatDurationShort(activity.movingTimeSeconds), unit: "" };
  } else {
    hero = { value: sport, unit: "" };
  }

  const ordered: (InstaStat | null)[] = [];
  const paceStat = paceOrSpeedStat(activity, group, units);
  if (hasDistance) {
    if (hasTime) {
      ordered.push({
        label: "Time",
        value: formatDurationShort(activity.movingTimeSeconds),
      });
    }
    ordered.push(paceStat);
    if (
      typeof activity.averageWatts === "number" &&
      activity.averageWatts > 0 &&
      group !== "run" &&
      group !== "walk" &&
      group !== "swim"
    ) {
      ordered.push({
        label: "Power",
        value: `${Math.round(activity.averageWatts)} W`,
      });
    }
    if (
      typeof activity.averageHeartRate === "number" &&
      activity.averageHeartRate > 0
    ) {
      ordered.push({
        label: "Avg HR",
        value: `${Math.round(activity.averageHeartRate)} bpm`,
      });
    }
    if (
      typeof activity.elevationGainMeters === "number" &&
      activity.elevationGainMeters > 0
    ) {
      ordered.push({
        label: "Elevation",
        value: formatElevation(activity.elevationGainMeters, units),
      });
    }
    if (
      typeof activity.averageWatts === "number" &&
      activity.averageWatts > 0 &&
      (group === "run" || group === "walk" || group === "swim")
    ) {
      ordered.push({
        label: "Power",
        value: `${Math.round(activity.averageWatts)} W`,
      });
    }
  } else {
    ordered.push(paceStat);
    if (
      typeof activity.averageHeartRate === "number" &&
      activity.averageHeartRate > 0
    ) {
      ordered.push({
        label: "Avg HR",
        value: `${Math.round(activity.averageHeartRate)} bpm`,
      });
    }
    if (
      typeof activity.averageWatts === "number" &&
      activity.averageWatts > 0
    ) {
      ordered.push({
        label: "Power",
        value: `${Math.round(activity.averageWatts)} W`,
      });
    }
    if (
      typeof activity.elevationGainMeters === "number" &&
      activity.elevationGainMeters > 0
    ) {
      ordered.push({
        label: "Elevation",
        value: formatElevation(activity.elevationGainMeters, units),
      });
    }
  }
  if (
    typeof activity.trainingLoad === "number" &&
    activity.trainingLoad > 0
  ) {
    ordered.push({
      label: "Load",
      value: String(Math.round(activity.trainingLoad)),
    });
  }

  const stats = ordered
    .filter((stat): stat is InstaStat => stat !== null)
    .slice(0, 4);

  return {
    id: activity.id,
    title,
    sport,
    group,
    dateKey,
    ...date,
    heroValue: hero.value,
    heroUnit: hero.unit,
    stats,
  };
}

export function getInstagramPostFilename(
  data: InstaPostData,
  options: Pick<InstaPostOptions, "format" | "style">,
): string {
  const day = data.dateKey ?? "activity";
  return `zone2-${options.style}-${options.format}-${day}.png`;
}

/* -------------------------------------------------------------------------- */
/* Canvas drawing                                                             */
/* -------------------------------------------------------------------------- */

type OpBase = { block: InstaBlockId };
type TextOp = OpBase & {
  kind: "text";
  text: string;
  x: number;
  y: number;
  font: string;
  fill: string;
  align: CanvasTextAlign;
  baseline: CanvasTextBaseline;
  shadowColor?: string;
  shadowBlur?: number;
};
type ImageOp = OpBase & {
  kind: "image";
  image: CanvasImageSource;
  x: number;
  y: number;
  w: number;
  h: number;
  r: number;
  stroke?: string;
};
type RectOp = OpBase & {
  kind: "rect";
  x: number;
  y: number;
  w: number;
  h: number;
  r: number;
  fill?: string;
  stroke?: string;
  lineWidth?: number;
  dash?: number[];
};
type LineOp = OpBase & {
  kind: "line";
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  stroke: string;
  width: number;
  dash?: number[];
  cap?: CanvasLineCap;
};
type CircleOp = OpBase & {
  kind: "circle";
  x: number;
  y: number;
  r: number;
  fill?: string;
  stroke?: string;
  lineWidth?: number;
};
type Op = TextOp | ImageOp | RectOp | LineOp | CircleOp;

type Colors = {
  bgTop: string;
  bgBottom: string;
  ink: string;
  muted: string;
  panel: string;
  line: string;
  accent: string;
  onAccent: string;
};

type Plan = { ops: Op[]; height: number };

type PlanParams = {
  ctx: CanvasRenderingContext2D;
  data: InstaPostData;
  style: InstaStyleDef;
  colors: Colors;
  width: number;
  format: InstaFormatDef;
  align: InstaAlign;
  family: string;
  show: Record<InstaTextToggleKey, boolean>;
  customLines: readonly string[];
  branding: InstaBranding;
  brandMark: CanvasImageSource | null;
};

function hexToRgba(hex: string, alpha: number): string {
  const value = hex.replace("#", "");
  if (value.length !== 6) return hex;
  const r = Number.parseInt(value.slice(0, 2), 16);
  const g = Number.parseInt(value.slice(2, 4), 16);
  const b = Number.parseInt(value.slice(4, 6), 16);
  if (![r, g, b].every(Number.isFinite)) return hex;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function shade(hex: string, factor: number): string {
  const value = hex.replace("#", "");
  if (value.length !== 6) return hex;
  const channels = [0, 2, 4].map((start) =>
    Math.max(
      0,
      Math.min(255, Math.round(Number.parseInt(value.slice(start, start + 2), 16) * factor)),
    ),
  );
  return `#${channels.map((c) => c.toString(16).padStart(2, "0")).join("")}`;
}

function normalizeHex(value: string, fallback: string): string {
  const raw = value.trim().replace("#", "");
  const full =
    raw.length === 3
      ? raw
          .split("")
          .map((part) => `${part}${part}`)
          .join("")
      : raw;
  if (!/^[0-9a-fA-F]{6}$/.test(full)) return fallback;
  return `#${full.toLowerCase()}`;
}

function colorLuminance(hex: string): number | null {
  const normalized = normalizeHex(hex, "");
  if (!normalized) return null;
  const channels = [0, 2, 4].map((start) => {
    const channel = Number.parseInt(normalized.slice(start + 1, start + 3), 16) / 255;
    return channel <= 0.03928
      ? channel / 12.92
      : ((channel + 0.055) / 1.055) ** 2.4;
  });
  const [r = 0, g = 0, b = 0] = channels;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function isDarkColor(hex: string): boolean {
  const luminance = colorLuminance(hex);
  return luminance === null ? true : luminance < 0.4;
}

/** Pick dark or light text that stays readable on the given color. */
function readableOn(hex: string): string {
  const luminance = colorLuminance(hex);
  return luminance !== null && luminance > 0.42 ? "#10201d" : "#ffffff";
}

function resolveColors(
  style: InstaStyleDef,
  mood: InstaMoodDef,
  custom: InstaCustomTheme,
): Colors {
  if (style.id === "custom") {
    const accent = normalizeHex(custom.accent, INSTA_CUSTOM_DEFAULTS.accent);
    const text = normalizeHex(custom.text, INSTA_CUSTOM_DEFAULTS.text);
    return {
      bgTop: normalizeHex(
        custom.backgroundTop,
        INSTA_CUSTOM_DEFAULTS.backgroundTop,
      ),
      bgBottom: normalizeHex(
        custom.backgroundBottom,
        INSTA_CUSTOM_DEFAULTS.backgroundBottom,
      ),
      ink: text,
      muted: normalizeHex(custom.muted, INSTA_CUSTOM_DEFAULTS.muted),
      panel: normalizeHex(custom.panel, INSTA_CUSTOM_DEFAULTS.panel),
      line: hexToRgba(text, 0.22),
      accent,
      onAccent: readableOn(accent),
    };
  }
  if (style.id === "block") {
    return {
      bgTop: mood.accent,
      bgBottom: shade(mood.accent, 0.87),
      ink: mood.onAccent,
      muted: hexToRgba(mood.onAccent, 0.72),
      panel: hexToRgba("#ffffff", 0.22),
      line: hexToRgba(mood.onAccent, 0.26),
      accent: mood.accent,
      onAccent: mood.onAccent,
    };
  }
  return {
    bgTop: style.bgTop,
    bgBottom: style.bgBottom,
    ink: style.ink,
    muted: style.muted,
    panel: style.panel,
    line: style.line,
    accent: mood.accent,
    onAccent: mood.onAccent,
  };
}

function fontOf(weight: number, size: number, family: string): string {
  return `${weight} ${Math.round(size)}px ${family}`;
}

function textWidth(
  ctx: CanvasRenderingContext2D,
  text: string,
  font: string,
): number {
  ctx.font = font;
  return ctx.measureText(text).width;
}

function fitFont(
  ctx: CanvasRenderingContext2D,
  text: string,
  size: number,
  maxWidth: number,
  weight: number,
  family: string,
  minSize = 20,
): string {
  let current = size;
  let font = fontOf(weight, current, family);
  while (current > minSize && textWidth(ctx, text, font) > maxWidth) {
    current -= 1;
    font = fontOf(weight, current, family);
  }
  return font;
}

function ellipsize(
  ctx: CanvasRenderingContext2D,
  text: string,
  font: string,
  maxWidth: number,
): string {
  if (textWidth(ctx, text, font) <= maxWidth) return text;
  const chars = Array.from(text);
  while (chars.length > 1) {
    chars.pop();
    const candidate = `${chars.join("").trimEnd()}…`;
    if (textWidth(ctx, candidate, font) <= maxWidth) return candidate;
  }
  return "…";
}

/** Wrap text into at most maxLines lines, with a safe ellipsis on overflow. */
function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  font: string,
  maxWidth: number,
  maxLines: number,
): string[] {
  ctx.font = font;
  const words = text.split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const lines: string[] = [];
  let current = "";

  for (let index = 0; index < words.length; index += 1) {
    const word = words[index] ?? "";
    const candidate = current ? `${current} ${word}` : word;
    if (textWidth(ctx, candidate, font) <= maxWidth) {
      current = candidate;
      continue;
    }
    if (current) {
      lines.push(current);
      current = "";
      if (lines.length === maxLines) {
        const last = lines[maxLines - 1] ?? "";
        const rest = words.slice(index).join(" ");
        lines[maxLines - 1] = ellipsize(ctx, `${last} ${rest}`, font, maxWidth);
        return lines;
      }
    }
    if (textWidth(ctx, word, font) > maxWidth) {
      current = ellipsize(ctx, word, font, maxWidth);
    } else {
      current = word;
    }
  }
  if (current) {
    if (lines.length < maxLines) lines.push(current);
    else {
      const last = lines[maxLines - 1] ?? "";
      lines[maxLines - 1] = ellipsize(ctx, `${last} ${current}`, font, maxWidth);
    }
  }
  return lines;
}

function roundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
): void {
  const r = Math.max(0, Math.min(radius, width / 2, height / 2));
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + width - r, y);
  ctx.quadraticCurveTo(x + width, y, x + width, y + r);
  ctx.lineTo(x + width, y + height - r);
  ctx.quadraticCurveTo(x + width, y + height, x + width - r, y + height);
  ctx.lineTo(x + r, y + height);
  ctx.quadraticCurveTo(x, y + height, x, y + height - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

/** Sport and date line shared by the layouts. Returns the next y position. */
function planEyebrow({
  ops,
  ctx,
  data,
  colors,
  width: B,
  align,
  family,
  sportColor,
}: {
  ops: Op[];
  ctx: CanvasRenderingContext2D;
  data: InstaPostData;
  colors: Colors;
  width: number;
  align: InstaAlign;
  family: string;
  sportColor: string;
}): number {
  const sportText = data.sport.toUpperCase();
  const dateText = data.dateLabel.toUpperCase();
  const sportFont = fontOf(750, 30, family);
  const dateFont = fontOf(600, 26, family);
  const sportW = textWidth(ctx, sportText, sportFont);
  const dateW = textWidth(ctx, dateText, dateFont);
  const gap = 22;
  const totalW = sportW + gap + dateW;
  const startX = align === "center" ? Math.max(0, (B - totalW) / 2) : 0;
  ops.push({
    kind: "text",
    block: "eyebrow",
    text: sportText,
    x: startX,
    y: 0,
    font: sportFont,
    fill: sportColor,
    align: "left",
    baseline: "top",
  });
  ops.push({
    kind: "text",
    block: "eyebrow",
    text: dateText,
    x: startX + sportW + gap,
    y: 3,
    font: dateFont,
    fill: colors.muted,
    align: "left",
    baseline: "top",
  });
  return 44;
}

function planHeroNumber({
  ops,
  ctx,
  data,
  width: B,
  align,
  family,
  size,
  y,
  valueColor,
  unitColor,
  glow,
}: {
  ops: Op[];
  ctx: CanvasRenderingContext2D;
  data: InstaPostData;
  width: number;
  align: InstaAlign;
  family: string;
  size: number;
  y: number;
  valueColor: string;
  unitColor: string;
  glow?: string;
}): number {
  const unitText = data.heroUnit;
  let valueSize = size;
  let valueFont = fontOf(800, valueSize, family);
  const unitSize = Math.round(size * 0.32);
  const unitFont = fontOf(750, unitSize, family);
  const gap = Math.round(size * 0.06);
  const unitW = unitText ? textWidth(ctx, unitText, unitFont) : 0;
  let valueW = textWidth(ctx, data.heroValue, valueFont);
  const allowed = B - (unitText ? gap + unitW : 0);
  while (valueW > allowed && valueSize > 80) {
    valueSize -= 6;
    valueFont = fontOf(800, valueSize, family);
    valueW = textWidth(ctx, data.heroValue, valueFont);
  }
  const totalW = valueW + (unitText ? gap + unitW : 0);
  const startX = align === "center" ? Math.max(0, (B - totalW) / 2) : 0;
  const baseline = y + Math.round(valueSize * 0.78);
  ops.push({
    kind: "text",
    block: "hero",
    text: data.heroValue,
    x: startX,
    y: baseline,
    font: valueFont,
    fill: valueColor,
    align: "left",
    baseline: "alphabetic",
    shadowColor: glow,
    shadowBlur: glow ? 44 : undefined,
  });
  if (unitText) {
    ops.push({
      kind: "text",
      block: "hero",
      text: unitText,
      x: startX + valueW + gap,
      y: baseline,
      font: unitFont,
      fill: unitColor,
      align: "left",
      baseline: "alphabetic",
    });
  }
  return baseline + Math.round(valueSize * 0.08);
}

const STRAVA_ORANGE = "#fc4c02";
const STRAVA_INK = "#ffffff";

/**
 * Brand row: the zone2.fyi hare mark with its wordmark, a Strava badge, both,
 * or nothing. The row is laid out from its measured width so center and left
 * align both stay exact.
 */
function planBrand({
  ops,
  ctx,
  colors,
  width: B,
  align,
  family,
  y,
  branding,
  brandMark,
}: {
  ops: Op[];
  ctx: CanvasRenderingContext2D;
  colors: Colors;
  width: number;
  align: InstaAlign;
  family: string;
  y: number;
  branding: InstaBranding;
  brandMark: CanvasImageSource | null;
}): number {
  if (branding === "none") return y;

  const markSize = 46;
  const padX = 16;
  const pillH = 44;
  const gap = 20;
  const zone2Font = fontOf(800, 30, family);
  const stravaFont = `italic 800 27px ${family}`;
  const zone2Text = "zone2";
  const tldText = ".fyi";
  const stravaText = "STRAVA";

  const zone2TextW = textWidth(ctx, zone2Text, zone2Font);
  const tldW = textWidth(ctx, tldText, zone2Font);
  const zone2TextTotal = zone2TextW + tldW;
  const zone2W = (brandMark ? markSize + 12 : 0) + zone2TextTotal;

  const chevronW = 26;
  const chevronGap = 9;
  const stravaTextW = textWidth(ctx, stravaText, stravaFont);
  const stravaW = padX * 2 + chevronW + chevronGap + stravaTextW;

  const totalW =
    branding === "both"
      ? zone2W + gap + stravaW
      : branding === "strava"
        ? stravaW
        : zone2W;
  const startX = align === "center" ? Math.max(0, (B - totalW) / 2) : 0;
  const midY = y + markSize / 2;

  const drawZone2 = (x: number) => {
    let cursor = x;
    if (brandMark) {
      ops.push({
        kind: "image",
        block: "brand",
        image: brandMark,
        x: cursor,
        y,
        w: markSize,
        h: markSize,
        r: 12,
        stroke: colors.line,
      });
      cursor += markSize + 12;
    }
    ops.push({
      kind: "text",
      block: "brand",
      text: zone2Text,
      x: cursor,
      y: midY,
      font: zone2Font,
      fill: colors.ink,
      align: "left",
      baseline: "middle",
    });
    ops.push({
      kind: "text",
      block: "brand",
      text: tldText,
      x: cursor + zone2TextW,
      y: midY,
      font: zone2Font,
      fill: colors.accent,
      align: "left",
      baseline: "middle",
    });
  };

  const drawStrava = (x: number) => {
    ops.push({
      kind: "rect",
      block: "brand",
      x,
      y: y + 1,
      w: stravaW,
      h: pillH,
      r: 14,
      fill: STRAVA_ORANGE,
    });
    const chevronX = x + padX;
    const chevronTop = midY - 11;
    const chevronBottom = midY + 9;
    ops.push({
      kind: "line",
      block: "brand",
      x1: chevronX + 2,
      y1: chevronBottom,
      x2: chevronX + chevronW / 2,
      y2: chevronTop,
      stroke: STRAVA_INK,
      width: 7,
      cap: "round",
    });
    ops.push({
      kind: "line",
      block: "brand",
      x1: chevronX + chevronW / 2,
      y1: chevronTop,
      x2: chevronX + chevronW - 2,
      y2: chevronBottom,
      stroke: STRAVA_INK,
      width: 7,
      cap: "round",
    });
    ops.push({
      kind: "text",
      block: "brand",
      text: stravaText,
      x: chevronX + chevronW + chevronGap,
      y: midY + 1,
      font: stravaFont,
      fill: STRAVA_INK,
      align: "left",
      baseline: "middle",
    });
  };

  if (branding === "zone2") {
    drawZone2(startX);
  } else if (branding === "strava") {
    drawStrava(startX);
  } else {
    drawZone2(startX);
    drawStrava(startX + zone2W + gap);
  }
  return y + markSize + 8;
}

/** Custom text lines above the brand line. Returns the next y position. */
function planCustomText({
  ops,
  ctx,
  colors,
  width: B,
  align,
  family,
  lines,
  y,
}: {
  ops: Op[];
  ctx: CanvasRenderingContext2D;
  colors: Colors;
  width: number;
  align: InstaAlign;
  family: string;
  lines: readonly string[];
  y: number;
}): number {
  if (lines.length === 0) return y;
  const size = 34;
  const font = fontOf(720, size, family);
  const lineH = Math.round(size * 1.3);
  let cursor = y;
  for (const line of lines.slice(0, 3)) {
    const [text] = wrapText(ctx, line, font, B, 1);
    if (!text) continue;
    ops.push({
      kind: "text",
      block: "custom",
      text,
      x: align === "center" ? B / 2 : 0,
      y: cursor,
      font,
      fill: colors.ink,
      align: align === "center" ? "center" : "left",
      baseline: "top",
    });
    cursor += lineH;
  }
  return cursor;
}

/* ---------------------------------- Hero ---------------------------------- */

function heroLayout(p: PlanParams): Plan {
  const { ctx, data, colors, style, width: B, align, family, format, show } = p;
  const ratio = format.height / format.width;
  const tall = ratio >= 1.2;
  const heroSize = ratio >= 1.7 ? 310 : tall ? 262 : 228;
  const titleSize = tall ? 62 : 56;
  const ops: Op[] = [];
  let y = 0;

  if (show.showEyebrow) {
    y += planEyebrow({
      ops,
      ctx,
      data,
      colors,
      width: B,
      align,
      family,
      sportColor: style.id === "block" || style.id === "neon" ? colors.ink : colors.accent,
    });
    y += tall ? 52 : 32;
  }

  if (show.showHero) {
    const darkHero =
      style.id === "custom"
        ? isDarkColor(colors.bgTop)
        : style.scheme === "dark";
    y = planHeroNumber({
      ops,
      ctx,
      data,
      width: B,
      align,
      family,
      size: heroSize,
      y,
      valueColor:
        style.id === "block" || style.id === "neon"
          ? colors.ink
          : darkHero
            ? colors.accent
            : colors.ink,
      unitColor:
        style.id === "block" || style.id === "neon" || darkHero
          ? colors.ink
          : colors.accent,
      glow: style.id === "neon" ? colors.accent : undefined,
    });
    y += tall ? 52 : 32;
  }

  if (show.showTitle) {
    const titleFont = fontOf(680, titleSize, family);
    const titleLines = wrapText(ctx, data.title, titleFont, B, 2);
    const lineH = Math.round(titleSize * 1.13);
    for (const line of titleLines) {
      ops.push({
        kind: "text",
        block: "title",
        text: line,
        x: align === "center" ? B / 2 : 0,
        y,
        font: titleFont,
        fill: colors.ink,
        align: align === "center" ? "center" : "left",
        baseline: "top",
      });
      y += lineH;
    }
    y += tall ? 64 : 46;
  }

  if (show.showStats && data.stats.length > 0) {
    const gap = 16;
    const count = data.stats.length;
    const cardW = (B - gap * (count - 1)) / count;
    const cardH = 138;
    const labelSize = 21;
    const valueSize = count >= 4 ? 36 : 42;
    data.stats.forEach((stat, index) => {
      const cx = index * (cardW + gap);
      ops.push({
        kind: "rect",
        block: "stats",
        x: cx,
        y,
        w: cardW,
        h: cardH,
        r: 26,
        fill: colors.panel,
        stroke: colors.line,
        lineWidth: 2,
      });
      ops.push({
        kind: "text",
        block: "stats",
        text: stat.label.toUpperCase(),
        x: cx + 22,
        y: y + 26,
        font: fontOf(700, labelSize, family),
        fill: colors.muted,
        align: "left",
        baseline: "top",
      });
      ops.push({
        kind: "text",
        block: "stats",
        text: stat.value,
        x: cx + 22,
        y: y + cardH - 26,
        font: fitFont(ctx, stat.value, valueSize, cardW - 44, 780, family),
        fill: colors.ink,
        align: "left",
        baseline: "alphabetic",
      });
    });
    y += cardH + (tall ? 70 : 52);
  }

  const customY = planCustomText({
    ops,
    ctx,
    colors,
    width: B,
    align,
    family,
    lines: p.customLines,
    y,
  });
  if (customY > y) y = customY + (tall ? 34 : 24);

  if (p.branding !== "none") {
    y = planBrand({
      ops,
      ctx,
      colors,
      width: B,
      align,
      family,
      y,
      branding: p.branding,
      brandMark: p.brandMark,
    });
  }
  return { ops, height: y };
}

/* -------------------------------- Editorial ------------------------------- */

function editorialLayout(p: PlanParams): Plan {
  const { ctx, data, colors, style, width: B, align, family, format, show } = p;
  const ratio = format.height / format.width;
  const tall = ratio >= 1.2;
  const titleSize = ratio >= 1.7 ? 104 : tall ? 92 : 82;
  const heroSize = ratio >= 1.7 ? 214 : tall ? 178 : 150;
  const ops: Op[] = [];
  let y = 0;

  if (show.showEyebrow) {
    y += planEyebrow({
      ops,
      ctx,
      data,
      colors,
      width: B,
      align,
      family,
      sportColor: colors.accent,
    });
    y += tall ? 34 : 24;
  }

  if (show.showEyebrow || show.showTitle) {
    if (style.id === "minimal") {
      ops.push({
        kind: "circle",
        block: "eyebrow",
        x: align === "center" ? B / 2 : 10,
        y: y + 10,
        r: 10,
        fill: colors.accent,
      });
      y += 20 + (tall ? 34 : 28);
    } else {
      const lineW = 96;
      const x1 = align === "center" ? (B - lineW) / 2 : 0;
      ops.push({
        kind: "line",
        block: "eyebrow",
        x1,
        y1: y + 4,
        x2: x1 + lineW,
        y2: y + 4,
        stroke: colors.accent,
        width: 8,
      });
      y += 8 + (tall ? 36 : 28);
    }
  }

  if (show.showTitle) {
    const titleFont = fontOf(720, titleSize, family);
    const titleLines = wrapText(ctx, data.title, titleFont, B, 3);
    const lineH = Math.round(titleSize * 1.08);
    for (const line of titleLines) {
      ops.push({
        kind: "text",
        block: "title",
        text: line,
        x: align === "center" ? B / 2 : 0,
        y,
        font: titleFont,
        fill: colors.ink,
        align: align === "center" ? "center" : "left",
        baseline: "top",
      });
      y += lineH;
    }
    y += tall ? 40 : 28;
  }

  if (show.showHero) {
    y = planHeroNumber({
      ops,
      ctx,
      data,
      width: B,
      align,
      family,
      size: heroSize,
      y,
      valueColor: colors.ink,
      unitColor: colors.accent,
    });
    y += tall ? 56 : 42;
  }

  if (show.showStats && data.stats.length > 0) {
    const cols = data.stats.length === 1 ? 1 : 2;
    const colW = B / cols;
    const rows = Math.ceil(data.stats.length / cols);
    const rowH = tall ? 122 : 108;
    data.stats.forEach((stat, index) => {
      const col = index % cols;
      const row = Math.floor(index / cols);
      const cx = col * colW;
      const cy = y + row * rowH;
      ops.push({
        kind: "line",
        block: "stats",
        x1: cx,
        y1: cy,
        x2: cx + colW - 28,
        y2: cy,
        stroke: colors.line,
        width: 2,
      });
      ops.push({
        kind: "text",
        block: "stats",
        text: stat.label.toUpperCase(),
        x: cx,
        y: cy + 20,
        font: fontOf(700, 21, family),
        fill: colors.muted,
        align: "left",
        baseline: "top",
      });
      ops.push({
        kind: "text",
        block: "stats",
        text: stat.value,
        x: cx,
        y: cy + rowH - 24,
        font: fitFont(ctx, stat.value, 40, colW - 28, 760, family),
        fill: colors.ink,
        align: "left",
        baseline: "alphabetic",
      });
    });

    y += rows * rowH + 18;
  }

  const customY = planCustomText({
    ops,
    ctx,
    colors,
    width: B,
    align,
    family,
    lines: p.customLines,
    y,
  });
  if (customY > y) y = customY + (tall ? 30 : 22);

  if (p.branding !== "none") {
    y = planBrand({
      ops,
      ctx,
      colors,
      width: B,
      align,
      family,
      y,
      branding: p.branding,
      brandMark: p.brandMark,
    });
  }
  return { ops, height: y };
}

/* --------------------------------- Postcard -------------------------------- */

function postcardLayout(p: PlanParams): Plan {
  const { ctx, data, colors, width: B, align, family, format, show } = p;
  const ratio = format.height / format.width;
  const tall = ratio >= 1.2;
  const ops: Op[] = [];
  let y = 0;

  if (show.showEyebrow) {
    const stampW = 196;
    const stampH = 118;
    const stampX = B - stampW;
    ops.push({
      kind: "rect",
      block: "eyebrow",
      x: stampX,
      y: 0,
      w: stampW,
      h: stampH,
      r: 20,
      fill: colors.panel,
      stroke: colors.accent,
      lineWidth: 5,
      dash: [14, 9],
    });
    ops.push({
      kind: "text",
      block: "eyebrow",
      text: data.dateShort || data.sport.toUpperCase(),
      x: stampX + stampW / 2,
      y: 32,
      font: fitFont(ctx, data.dateShort || data.sport.toUpperCase(), 36, stampW - 40, 800, family),
      fill: colors.accent,
      align: "center",
      baseline: "top",
    });
    if (data.year) {
      ops.push({
        kind: "text",
        block: "eyebrow",
        text: data.year,
        x: stampX + stampW / 2,
        y: 78,
        font: fontOf(650, 22, family),
        fill: colors.muted,
        align: "center",
        baseline: "top",
      });
    }

    ops.push({
      kind: "text",
      block: "eyebrow",
      text: data.sport.toUpperCase(),
      x: align === "center" ? B / 2 : 4,
      y: 16,
      font: fontOf(750, 30, family),
      fill: colors.ink,
      align: align === "center" ? "center" : "left",
      baseline: "top",
    });
    ops.push({
      kind: "text",
      block: "eyebrow",
      text: data.dateLabel.toUpperCase(),
      x: align === "center" ? B / 2 : 4,
      y: 62,
      font: fontOf(600, 23, family),
      fill: colors.muted,
      align: align === "center" ? "center" : "left",
      baseline: "top",
    });
    y += stampH + (tall ? 56 : 38);
  }

  if (show.showTitle) {
    const titleSize = tall ? 82 : 74;
    const titleFont = fontOf(720, titleSize, family);
    const titleLines = wrapText(ctx, data.title, titleFont, B, 2);
    const lineH = Math.round(titleSize * 1.1);
    for (const line of titleLines) {
      ops.push({
        kind: "text",
        block: "title",
        text: line,
        x: align === "center" ? B / 2 : 0,
        y,
        font: titleFont,
        fill: colors.ink,
        align: align === "center" ? "center" : "left",
        baseline: "top",
      });
      y += lineH;
    }
    y += tall ? 44 : 30;
  }

  if (show.showHero) {
    y = planHeroNumber({
      ops,
      ctx,
      data,
      width: B,
      align,
      family,
      size: ratio >= 1.7 ? 260 : tall ? 220 : 196,
      y,
      valueColor: colors.ink,
      unitColor: colors.accent,
    });
    y += tall ? 56 : 40;
  }

  if (show.showStats && data.stats.length > 0) {
    const count = data.stats.length;
    const colW = B / count;
    data.stats.forEach((stat, index) => {
      const cx = index * colW;
      if (index > 0) {
        ops.push({
          kind: "line",
          block: "stats",
          x1: cx - 14,
          y1: y + 4,
          x2: cx - 14,
          y2: y + 76,
          stroke: colors.line,
          width: 2,
        });
      }
      ops.push({
        kind: "text",
        block: "stats",
        text: stat.label.toUpperCase(),
        x: cx,
        y,
        font: fontOf(700, 20, family),
        fill: colors.muted,
        align: "left",
        baseline: "top",
      });
      ops.push({
        kind: "text",
        block: "stats",
        text: stat.value,
        x: cx,
        y: y + 66,
        font: fitFont(ctx, stat.value, 38, colW - 30, 780, family),
        fill: colors.ink,
        align: "left",
        baseline: "alphabetic",
      });
    });
    y += 92;
  }

  const customY = planCustomText({
    ops,
    ctx,
    colors,
    width: B,
    align,
    family,
    lines: p.customLines,
    y,
  });
  if (customY > y) y = customY + (tall ? 30 : 22);

  if (p.branding !== "none") {
    y = planBrand({
      ops,
      ctx,
      colors,
      width: B,
      align,
      family,
      y,
      branding: p.branding,
      brandMark: p.brandMark,
    });
  }
  return { ops, height: y };
}

function planContent(p: PlanParams): Plan {
  if (p.style.layout === "editorial") return editorialLayout(p);
  if (p.style.layout === "postcard") return postcardLayout(p);
  return heroLayout(p);
}

/* -------------------------------- Painting -------------------------------- */

function paintOps(
  ctx: CanvasRenderingContext2D,
  ops: readonly Op[],
  dx: number,
  dy: number,
  offsets: InstaOffsets,
  W: number,
  H: number,
): void {
  for (const op of ops) {
    const offset = offsets[op.block];
    const ox = dx + (offset ? offset.x * W : 0);
    const oy = dy + (offset ? offset.y * H : 0);
    if (op.kind === "text") {
      ctx.save();
      ctx.font = op.font;
      ctx.fillStyle = op.fill;
      ctx.textAlign = op.align;
      ctx.textBaseline = op.baseline;
      if (op.shadowColor && op.shadowBlur) {
        ctx.shadowColor = op.shadowColor;
        ctx.shadowBlur = op.shadowBlur;
      }
      ctx.fillText(op.text, op.x + ox, op.y + oy);
      ctx.restore();
    } else if (op.kind === "image") {
      ctx.save();
      roundedRectPath(ctx, op.x + ox, op.y + oy, op.w, op.h, op.r);
      ctx.clip();
      ctx.drawImage(op.image, op.x + ox, op.y + oy, op.w, op.h);
      ctx.restore();
      if (op.stroke) {
        ctx.save();
        roundedRectPath(ctx, op.x + ox, op.y + oy, op.w, op.h, op.r);
        ctx.strokeStyle = op.stroke;
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.restore();
      }
    } else if (op.kind === "rect") {
      ctx.save();
      roundedRectPath(ctx, op.x + ox, op.y + oy, op.w, op.h, op.r);
      if (op.fill) {
        ctx.fillStyle = op.fill;
        ctx.fill();
      }
      if (op.stroke) {
        ctx.strokeStyle = op.stroke;
        ctx.lineWidth = op.lineWidth ?? 2;
        if (op.dash) ctx.setLineDash(op.dash);
        ctx.stroke();
      }
      ctx.restore();
    } else if (op.kind === "line") {
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(op.x1 + ox, op.y1 + oy);
      ctx.lineTo(op.x2 + ox, op.y2 + oy);
      ctx.strokeStyle = op.stroke;
      ctx.lineWidth = op.width;
      if (op.cap) ctx.lineCap = op.cap;
      if (op.dash) ctx.setLineDash(op.dash);
      ctx.stroke();
      ctx.restore();
    } else {
      ctx.save();
      ctx.beginPath();
      ctx.arc(op.x + ox, op.y + oy, op.r, 0, Math.PI * 2);
      if (op.fill) {
        ctx.fillStyle = op.fill;
        ctx.fill();
      }
      if (op.stroke) {
        ctx.strokeStyle = op.stroke;
        ctx.lineWidth = op.lineWidth ?? 2;
        ctx.stroke();
      }
      ctx.restore();
    }
  }
}

function paintBackdrop(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  style: InstaStyleDef,
  colors: Colors,
  mood: InstaMoodDef,
): void {
  const background = ctx.createLinearGradient(0, 0, 0, H);
  background.addColorStop(0, colors.bgTop);
  background.addColorStop(1, colors.bgBottom);
  ctx.fillStyle = background;
  ctx.fillRect(0, 0, W, H);

  if (style.id === "scoreboard") {
    // Top signal bar and faint board rules.
    ctx.fillStyle = colors.accent;
    ctx.fillRect(0, 0, W, 20);
    ctx.strokeStyle = colors.line;
    ctx.lineWidth = 2;
    for (let y = 130; y < H; y += 92) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(W, y);
      ctx.stroke();
    }
    ctx.strokeStyle = hexToRgba(mood.accent, 0.3);
    ctx.lineWidth = 18;
    ctx.beginPath();
    ctx.arc(W * 0.9, H * 0.14, 250, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = hexToRgba(mood.accent, 0.1);
    ctx.beginPath();
    ctx.arc(W * 0.08, H * 0.93, 320, 0, Math.PI * 2);
    ctx.fill();
  } else if (style.id === "paper") {
    // Ruled sheet with an accent margin strip.
    ctx.fillStyle = colors.accent;
    ctx.fillRect(0, 0, 20, H);
    ctx.strokeStyle = colors.line;
    ctx.lineWidth = 2;
    for (let y = 132; y < H; y += 108) {
      ctx.beginPath();
      ctx.moveTo(70, y);
      ctx.lineTo(W - 70, y);
      ctx.stroke();
    }
    ctx.fillStyle = hexToRgba(colors.ink, 0.08);
    for (let x = 80; x < W - 60; x += 64) {
      for (let y = H - 72; y > H - 130; y -= 1) {
        ctx.fillRect(x, y, 3, 3);
      }
    }
  } else if (style.id === "block") {
    // Oversized type gets a graphic field of circles.
    ctx.strokeStyle = hexToRgba(colors.ink, 0.22);
    ctx.lineWidth = 28;
    ctx.beginPath();
    ctx.arc(W * 0.92, H * 0.12, 310, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = hexToRgba(colors.ink, 0.12);
    ctx.beginPath();
    ctx.arc(W * 0.04, H * 0.96, 400, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = hexToRgba(colors.ink, 0.35);
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(W * 0.62, 0);
    ctx.lineTo(W, H * 0.32);
    ctx.stroke();
  } else if (style.id === "neon") {
    const glow = ctx.createRadialGradient(W * 0.86, 120, 0, W * 0.86, 120, 620);
    glow.addColorStop(0, hexToRgba(mood.accent, 0.5));
    glow.addColorStop(1, hexToRgba(mood.accent, 0));
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, W, 760);
    const glowBottom = ctx.createRadialGradient(90, H - 60, 0, 90, H - 60, 560);
    glowBottom.addColorStop(0, "rgba(47, 211, 189, 0.36)");
    glowBottom.addColorStop(1, "rgba(47, 211, 189, 0)");
    ctx.fillStyle = glowBottom;
    ctx.fillRect(0, H - 680, W, 680);
    ctx.strokeStyle = hexToRgba(mood.accent, 0.55);
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(0, 86);
    ctx.lineTo(W, 86);
    ctx.stroke();
    ctx.strokeStyle = "rgba(160, 230, 255, 0.22)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, H - 86);
    ctx.lineTo(W, H - 86);
    ctx.stroke();
  } else if (style.id === "postcard") {
    // Inner dashed frame and a corner ribbon.
    ctx.save();
    roundedRectPath(ctx, 38, 38, W - 76, H - 76, 34);
    ctx.strokeStyle = colors.line;
    ctx.lineWidth = 5;
    ctx.setLineDash([20, 14]);
    ctx.stroke();
    ctx.restore();
    ctx.fillStyle = hexToRgba(mood.accent, 0.9);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(210, 0);
    ctx.lineTo(0, 210);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = hexToRgba(colors.ink, 0.2);
    ctx.lineWidth = 3;
    for (let offset = 30; offset < 150; offset += 30) {
      ctx.beginPath();
      ctx.moveTo(offset, 0);
      ctx.lineTo(0, offset);
      ctx.stroke();
    }
  } else if (style.id === "dawn") {
    // Low sun with a warm halo and horizon rules.
    const sunX = W * 0.82;
    const sunY = H * 0.13;
    ctx.fillStyle = hexToRgba(colors.accent, 0.36);
    ctx.beginPath();
    ctx.arc(sunX, sunY, 190, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = hexToRgba(colors.accent, 0.45);
    ctx.lineWidth = 14;
    ctx.beginPath();
    ctx.arc(sunX, sunY, 250, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = colors.line;
    ctx.lineWidth = 2;
    for (let y = H * 0.42; y < H; y += 140) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(W, y);
      ctx.stroke();
    }
  } else if (style.id === "trail") {
    // Map contour rings and a soft valley shadow.
    ctx.strokeStyle = hexToRgba(colors.accent, 0.28);
    ctx.lineWidth = 6;
    for (let r = 180; r <= 560; r += 95) {
      ctx.beginPath();
      ctx.arc(W * 0.92, H * 0.16, r, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.fillStyle = hexToRgba(colors.ink, 0.06);
    ctx.beginPath();
    ctx.arc(W * 0.06, H * 0.94, 360, 0, Math.PI * 2);
    ctx.fill();
  } else if (style.id === "tide") {
    // Pool lane lines and ripple rows.
    ctx.strokeStyle = hexToRgba(colors.ink, 0.1);
    ctx.lineWidth = 38;
    for (let x = 150; x < W; x += 260) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, H);
      ctx.stroke();
    }
    ctx.strokeStyle = hexToRgba(colors.accent, 0.34);
    ctx.lineWidth = 10;
    for (let row = 0; row < 3; row += 1) {
      const baseY = H - 150 - row * 78;
      ctx.beginPath();
      ctx.moveTo(0, baseY);
      for (let x = 90; x <= W; x += 90) {
        ctx.lineTo(x, baseY + Math.sin(x / 180 + row) * 22);
      }
      ctx.stroke();
    }
  } else if (style.id === "news") {
    // Masthead rules, a red footer bar, and a halftone corner.
    ctx.fillStyle = colors.ink;
    ctx.fillRect(0, 0, W, 16);
    ctx.fillRect(0, 30, W, 4);
    ctx.strokeStyle = colors.line;
    ctx.lineWidth = 2;
    for (let x = 0; x < W; x += 64) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, 62);
      ctx.stroke();
    }
    ctx.fillStyle = hexToRgba(colors.accent, 0.85);
    ctx.fillRect(0, H - 26, W, 26);
    ctx.fillStyle = hexToRgba(colors.ink, 0.14);
    for (let x = 34; x < 150; x += 20) {
      for (let y = H - 140; y < H - 50; y += 20) {
        ctx.beginPath();
        ctx.arc(x, y, 4, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  } else if (style.id === "custom") {
    // A clean custom backdrop: accent bar and two soft rings.
    ctx.fillStyle = colors.accent;
    ctx.fillRect(0, 0, W, 12);
    ctx.strokeStyle = hexToRgba(colors.accent, 0.26);
    ctx.lineWidth = 18;
    ctx.beginPath();
    ctx.arc(W * 0.9, H * 0.14, 260, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = hexToRgba(colors.accent, 0.09);
    ctx.beginPath();
    ctx.arc(W * 0.07, H * 0.94, 330, 0, Math.PI * 2);
    ctx.fill();
  } else {
    // Minimal: a single soft wash in the lower corner.
    const wash = ctx.createRadialGradient(W * 0.9, H * 0.9, 0, W * 0.9, H * 0.9, 520);
    wash.addColorStop(0, hexToRgba(mood.accent, 0.16));
    wash.addColorStop(1, hexToRgba(mood.accent, 0));
    ctx.fillStyle = wash;
    ctx.fillRect(0, H - 600, W, 600);
  }
}

function paintPanel(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  colors: Colors,
): void {
  ctx.save();
  roundedRectPath(ctx, x, y, w, h, 48);
  const fill = ctx.createLinearGradient(0, y, 0, y + h);
  fill.addColorStop(0, colors.bgTop);
  fill.addColorStop(1, colors.bgBottom);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = colors.accent;
  ctx.lineWidth = 6;
  ctx.stroke();
  ctx.restore();
}

/** Cover-fit an uploaded background image and tint it for text contrast. */
function paintBackdropImage(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  background: InstaBackgroundImage,
  colors: Colors,
  shadePercent: number,
): void {
  ctx.save();
  // Fill first so transparent and narrow images still have a base color.
  ctx.fillStyle = colors.bgTop;
  ctx.fillRect(0, 0, W, H);
  const { image, width: imageWidth, height: imageHeight } = background;
  if (imageWidth > 0 && imageHeight > 0) {
    const scale = Math.max(W / imageWidth, H / imageHeight);
    const drawW = imageWidth * scale;
    const drawH = imageHeight * scale;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(image, (W - drawW) / 2, (H - drawH) / 2, drawW, drawH);
  }
  const shade = Math.max(0, Math.min(90, shadePercent)) / 100;
  if (shade > 0) {
    ctx.fillStyle = hexToRgba(colors.bgTop, shade);
    ctx.fillRect(0, 0, W, H);
  }
  ctx.restore();
}

/** Drop the custom text so the rest of the design can be saved or applied. */
export function designFromOptions(options: InstaPostOptions): InstaDesign {
  return {
    style: options.style,
    format: options.format,
    mood: options.mood,
    background: options.background,
    position: options.position,
    align: options.align,
    showEyebrow: options.showEyebrow,
    showTitle: options.showTitle,
    showHero: options.showHero,
    showStats: options.showStats,
    branding: options.branding,
    custom: { ...options.custom },
    offsets: sanitizeOffsets(options.offsets),
    backgroundShade: options.backgroundShade,
  };
}

/** Apply a saved design and keep the post's own custom text. */
export function applyDesign(
  options: InstaPostOptions,
  design: InstaDesign,
): InstaPostOptions {
  return { ...options, ...design, customText: options.customText };
}

/** True when two offset maps place every block in the same spot. */
export function offsetsEqual(left: InstaOffsets, right: InstaOffsets): boolean {
  const a = sanitizeOffsets(left);
  const b = sanitizeOffsets(right);
  return INSTA_BLOCK_IDS.every(
    (id) => (a[id]?.x ?? 0) === (b[id]?.x ?? 0) && (a[id]?.y ?? 0) === (b[id]?.y ?? 0),
  );
}

/**
 * Workouts in one seven-day week, oldest first. The week starts at
 * `weekStartKey` and each activity uses its local date.
 */
export function selectWeekActivities(
  activities: readonly ActivitySummary[],
  weekStartKey: string,
): ActivitySummary[] {
  const weekEndKey = addDays(weekStartKey, 6);
  return activities
    .filter((activity) => {
      const key = getActivityDateKey(activity);
      return key !== null && key >= weekStartKey && key <= weekEndKey;
    })
    .sort((a, b) =>
      (a.startDateLocal ?? a.startDate ?? "").localeCompare(
        b.startDateLocal ?? b.startDate ?? "",
      ),
    );
}

export type InstaSnapGuide = {
  /** "x" is a vertical guide at a canvas width fraction; "y" is horizontal. */
  axis: "x" | "y";
  position: number;
};

/**
 * Snap a dragged block to the canvas center line or the center of another
 * block. `box` is the block box when the offset is `from`; `to` is the
 * candidate offset from the pointer. Returns the adjusted offset and the
 * guide lines to draw while dragging.
 */
export function snapOffset(input: {
  box: InstaBlockBox;
  from: InstaBlockOffset;
  to: InstaBlockOffset;
  canvasWidth: number;
  canvasHeight: number;
  otherBoxes?: readonly InstaBlockBox[];
  thresholdPx?: number;
}): { offset: InstaBlockOffset; guides: InstaSnapGuide[] } {
  const { box, from, to, canvasWidth: W, canvasHeight: H } = input;
  const clamp = (value: number) => Math.max(-0.9, Math.min(0.9, value));
  const threshold = input.thresholdPx ?? 14;
  const targetX = clamp(to.x);
  const targetY = clamp(to.y);
  const shiftX = (targetX - from.x) * W;
  const shiftY = (targetY - from.y) * H;
  const centerX = box.x + box.width / 2 + shiftX;
  const centerY = box.y + box.height / 2 + shiftY;

  const xTargets: number[] = [W / 2];
  const yTargets: number[] = [H / 2];
  for (const other of input.otherBoxes ?? []) {
    if (other.id === box.id) continue;
    xTargets.push(other.x + other.width / 2);
    yTargets.push(other.y + other.height / 2);
  }

  function nearest(targets: readonly number[], center: number): number | null {
    let best: number | null = null;
    let bestDistance = threshold;
    for (const target of targets) {
      const distance = Math.abs(center - target);
      if (distance <= bestDistance) {
        bestDistance = distance;
        best = target;
      }
    }
    return best;
  }

  const guides: InstaSnapGuide[] = [];
  let x = targetX;
  let y = targetY;
  const snapX = nearest(xTargets, centerX);
  if (snapX !== null) {
    x = clamp(targetX + (snapX - centerX) / W);
    guides.push({ axis: "x", position: snapX / W });
  }
  const snapY = nearest(yTargets, centerY);
  if (snapY !== null) {
    y = clamp(targetY + (snapY - centerY) / H);
    guides.push({ axis: "y", position: snapY / H });
  }
  return { offset: { x, y }, guides };
}

/** Keep only valid, finite drag offsets and clamp them near the canvas. */
export function sanitizeOffsets(offsets: InstaOffsets | undefined): InstaOffsets {
  const result: InstaOffsets = {};
  if (!offsets || typeof offsets !== "object") return result;
  for (const id of INSTA_BLOCK_IDS) {
    const value = offsets[id];
    if (!value || typeof value !== "object") continue;
    const x = Number(value.x);
    const y = Number(value.y);
    if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
    if (x === 0 && y === 0) continue;
    result[id] = {
      x: Math.max(-0.9, Math.min(0.9, x)),
      y: Math.max(-0.9, Math.min(0.9, y)),
    };
  }
  return result;
}

type Bounds = { x1: number; y1: number; x2: number; y2: number };

function opBounds(ctx: CanvasRenderingContext2D, op: Op): Bounds | null {
  if (op.kind === "text") {
    ctx.save();
    ctx.font = op.font;
    const width = Math.max(ctx.measureText(op.text).width, 1);
    ctx.restore();
    const sizeMatch = /(\d+(?:\.\d+)?)px/.exec(op.font);
    const size = sizeMatch ? Number(sizeMatch[1]) : 24;
    const left =
      op.align === "center"
        ? op.x - width / 2
        : op.align === "right" || op.align === "end"
          ? op.x - width
          : op.x;
    const top =
      op.baseline === "top"
        ? op.y
        : op.baseline === "middle"
          ? op.y - size * 0.5
          : op.baseline === "bottom"
            ? op.y - size
            : op.y - size * 0.8;
    return {
      x1: left,
      y1: top,
      x2: left + width,
      y2: top + size * 1.12,
    };
  }
  if (op.kind === "image" || op.kind === "rect") {
    return { x1: op.x, y1: op.y, x2: op.x + op.w, y2: op.y + op.h };
  }
  if (op.kind === "line") {
    const half = op.width / 2;
    return {
      x1: Math.min(op.x1, op.x2) - half,
      y1: Math.min(op.y1, op.y2) - half,
      x2: Math.max(op.x1, op.x2) + half,
      y2: Math.max(op.y1, op.y2) + half,
    };
  }
  return { x1: op.x - op.r, y1: op.y - op.r, x2: op.x + op.r, y2: op.y + op.r };
}

/** Screen-space boxes for each visible block, used by the drag preview. */
function collectBlocks(
  ctx: CanvasRenderingContext2D,
  ops: readonly Op[],
  offsets: InstaOffsets,
  baseX: number,
  baseY: number,
  W: number,
  H: number,
): InstaBlockBox[] {
  const boxes = new Map<InstaBlockId, Bounds>();
  for (const op of ops) {
    const bounds = opBounds(ctx, op);
    if (!bounds) continue;
    const offset = offsets[op.block];
    const dx = baseX + (offset ? offset.x * W : 0);
    const dy = baseY + (offset ? offset.y * H : 0);
    const shifted: Bounds = {
      x1: bounds.x1 + dx,
      y1: bounds.y1 + dy,
      x2: bounds.x2 + dx,
      y2: bounds.y2 + dy,
    };
    const existing = boxes.get(op.block);
    if (!existing) {
      boxes.set(op.block, shifted);
    } else {
      boxes.set(op.block, {
        x1: Math.min(existing.x1, shifted.x1),
        y1: Math.min(existing.y1, shifted.y1),
        x2: Math.max(existing.x2, shifted.x2),
        y2: Math.max(existing.y2, shifted.y2),
      });
    }
  }
  const pad = 8;
  return INSTA_BLOCK_IDS.flatMap((id) => {
    const box = boxes.get(id);
    if (!box) return [];
    const x = Math.max(0, Math.min(W - 1, box.x1 - pad));
    const y = Math.max(0, Math.min(H - 1, box.y1 - pad));
    const x2 = Math.max(x + 1, Math.min(W, box.x2 + pad));
    const y2 = Math.max(y + 1, Math.min(H, box.y2 + pad));
    return [{ id, x, y, width: x2 - x, height: y2 - y }];
  });
}

export type InstaRenderResult = {
  canvas: HTMLCanvasElement;
  blocks: InstaBlockBox[];
};

/**
 * Draw the post at full export size and return the visible block boxes in
 * canvas pixels. The preview uses the boxes to let the athlete drag blocks.
 */
export function renderInstagramPostDetailed(
  data: InstaPostData,
  options: InstaPostOptions,
  backgroundImage: InstaBackgroundImage | null = null,
  brandMark: CanvasImageSource | null = null,
): InstaRenderResult {
  const format =
    INSTA_FORMATS.find((item) => item.id === options.format) ??
    INSTA_FORMATS[0]!;
  const style =
    INSTA_STYLES.find((item) => item.id === options.style) ?? INSTA_STYLES[0]!;
  const mood =
    INSTA_MOODS.find((item) => item.id === options.mood) ?? INSTA_MOODS[0]!;
  const custom: InstaCustomTheme = {
    ...INSTA_CUSTOM_DEFAULTS,
    ...(options.custom ?? {}),
  };
  const layoutStyle: InstaStyleDef =
    style.id === "custom" ? { ...style, layout: custom.layout } : style;

  const canvas = document.createElement("canvas");
  canvas.width = format.width;
  canvas.height = format.height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return { canvas, blocks: [] };

  const family =
    (typeof document !== "undefined" &&
      window.getComputedStyle(document.body).fontFamily) ||
    "system-ui, sans-serif";
  const colors = resolveColors(style, mood, custom);
  const marginX = format.id === "story" ? 76 : 88;
  const contentWidth = format.width - marginX * 2;
  const customLines = options.customText
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .slice(0, 3);
  const branding: InstaBranding = options.branding ?? "zone2";
  const plan = planContent({
    ctx,
    data,
    style: layoutStyle,
    colors,
    width: contentWidth,
    format,
    align: options.align,
    family,
    show: {
      showEyebrow: options.showEyebrow,
      showTitle: options.showTitle,
      showHero: options.showHero,
      showStats: options.showStats,
    },
    customLines,
    branding,
    brandMark,
  });
  const offsets = sanitizeOffsets(options.offsets);
  const W = format.width;
  const H = format.height;
  let blockY: number;

  if (options.background) {
    if (backgroundImage) {
      paintBackdropImage(ctx, W, H, backgroundImage, colors, options.backgroundShade);
    } else {
      paintBackdrop(ctx, W, H, style, colors, mood);
    }
    const topMargin = format.id === "story" ? 170 : 96;
    const bottomMargin = format.id === "story" ? 220 : 96;
    const maxY = H - bottomMargin - plan.height;
    if (options.position === "top") blockY = topMargin;
    else if (options.position === "bottom") blockY = H - bottomMargin - plan.height;
    else blockY = (H - plan.height) / 2;
    blockY = Math.max(48, Math.min(blockY, Math.max(48, maxY)));
  } else {
    ctx.clearRect(0, 0, W, H);
    const padX = 54;
    const padY = 56;
    const gapEdge = format.id === "story" ? 64 : 40;
    if (options.position === "top") blockY = gapEdge + padY;
    else if (options.position === "bottom") blockY = H - gapEdge - padY - plan.height;
    else blockY = (H - plan.height) / 2;
    paintPanel(
      ctx,
      marginX - padX,
      blockY - padY,
      contentWidth + padX * 2,
      plan.height + padY * 2,
      colors,
    );
  }

  paintOps(ctx, plan.ops, marginX, blockY, offsets, W, H);
  const blocks = collectBlocks(ctx, plan.ops, offsets, marginX, blockY, W, H);
  return { canvas, blocks };
}

/** Draw one Instagram post on a fresh canvas at full export resolution. */
export function renderInstagramPost(
  data: InstaPostData,
  options: InstaPostOptions,
  backgroundImage: InstaBackgroundImage | null = null,
  brandMark: CanvasImageSource | null = null,
): HTMLCanvasElement {
  return renderInstagramPostDetailed(data, options, backgroundImage, brandMark)
    .canvas;
}
