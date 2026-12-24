import { z } from "zod";
import { isValidDateKey } from "@/lib/date-keys";
import {
  INSTA_ALIGN_OPTIONS,
  INSTA_BRANDING_OPTIONS,
  INSTA_CUSTOM_DEFAULTS,
  INSTA_CUSTOM_LAYOUT_OPTIONS,
  INSTA_FORMATS,
  INSTA_MOODS,
  INSTA_POSITION_OPTIONS,
  INSTA_STYLES,
  sanitizeOffsets,
  type InstaAlign,
  type InstaBranding,
  type InstaCustomLayout,
  type InstaDesign,
  type InstaFormatId,
  type InstaMoodId,
  type InstaOffsets,
  type InstaPosition,
  type InstaStyleId,
} from "@/lib/instagram-post";

/**
 * Local storage for the Insta tool: the last design autosaves on this device,
 * and named designs (presets) can be applied to any post. Nothing is uploaded.
 */

export const INSTA_AUTOSAVE_STORAGE_KEY = "splitline:insta-autosave:v1";
export const INSTA_PRESETS_STORAGE_KEY = "splitline:insta-presets:v1";
export const MAX_INSTA_PRESETS = 12;
export const MAX_INSTA_PRESET_NAME = 40;
export const MAX_INSTA_TEXT_LENGTH = 120;
export const MAX_INSTA_CUSTOM_TEXTS = 60;

function enumFrom<T extends string>(values: readonly T[]): [T, ...T[]] {
  return values as unknown as [T, ...T[]];
}

const STYLE_IDS = enumFrom(INSTA_STYLES.map((style) => style.id));
const FORMAT_IDS = enumFrom(INSTA_FORMATS.map((format) => format.id));
const MOOD_IDS = enumFrom(INSTA_MOODS.map((mood) => mood.id));
const POSITION_IDS = enumFrom(INSTA_POSITION_OPTIONS.map((option) => option.value));
const ALIGN_IDS = enumFrom(INSTA_ALIGN_OPTIONS.map((option) => option.value));
const BRANDING_IDS = enumFrom(INSTA_BRANDING_OPTIONS.map((option) => option.value));
const CUSTOM_LAYOUT_IDS = enumFrom(
  INSTA_CUSTOM_LAYOUT_OPTIONS.map((option) => option.value),
);

const hexColor = z
  .string()
  .regex(/^#[0-9a-fA-F]{6}$/)
  .transform((value) => value.toLowerCase());

const customThemeSchema = z
  .object({
    layout: z.enum(CUSTOM_LAYOUT_IDS).catch(INSTA_CUSTOM_DEFAULTS.layout),
    backgroundTop: hexColor.catch(INSTA_CUSTOM_DEFAULTS.backgroundTop),
    backgroundBottom: hexColor.catch(INSTA_CUSTOM_DEFAULTS.backgroundBottom),
    accent: hexColor.catch(INSTA_CUSTOM_DEFAULTS.accent),
    text: hexColor.catch(INSTA_CUSTOM_DEFAULTS.text),
    muted: hexColor.catch(INSTA_CUSTOM_DEFAULTS.muted),
    panel: hexColor.catch(INSTA_CUSTOM_DEFAULTS.panel),
  })
  .catch({ ...INSTA_CUSTOM_DEFAULTS });

const designSchema = z.object({
  style: z.enum(STYLE_IDS).catch("scoreboard"),
  format: z.enum(FORMAT_IDS).catch("square"),
  mood: z.enum(MOOD_IDS).catch("papaya"),
  background: z.boolean().catch(true),
  position: z.enum(POSITION_IDS).catch("center"),
  align: z.enum(ALIGN_IDS).catch("left"),
  showEyebrow: z.boolean().catch(true),
  showTitle: z.boolean().catch(true),
  showHero: z.boolean().catch(true),
  showStats: z.boolean().catch(true),
  branding: z.enum(BRANDING_IDS).catch("zone2"),
  custom: customThemeSchema,
  offsets: z.record(z.string(), z.unknown()).catch({}),
  backgroundShade: z.number().catch(35),
});

function clampShade(value: number): number {
  if (!Number.isFinite(value)) return 35;
  return Math.max(0, Math.min(90, Math.round(value)));
}

/** Read a full post design from saved data; invalid fields fall back safely. */
export function parseInstaDesign(input: unknown): InstaDesign | null {
  if (!input || typeof input !== "object" || Array.isArray(input)) return null;
  const parsed = designSchema.safeParse(input);
  if (!parsed.success) return null;
  const data = parsed.data;
  return {
    style: data.style as InstaStyleId,
    format: data.format as InstaFormatId,
    mood: data.mood as InstaMoodId,
    background: data.background,
    position: data.position as InstaPosition,
    align: data.align as InstaAlign,
    showEyebrow: data.showEyebrow,
    showTitle: data.showTitle,
    showHero: data.showHero,
    showStats: data.showStats,
    branding: data.branding as InstaBranding,
    custom: {
      layout: data.custom.layout as InstaCustomLayout,
      backgroundTop: data.custom.backgroundTop,
      backgroundBottom: data.custom.backgroundBottom,
      accent: data.custom.accent,
      text: data.custom.text,
      muted: data.custom.muted,
      panel: data.custom.panel,
    },
    offsets: sanitizeOffsets(data.offsets as InstaOffsets),
    backgroundShade: clampShade(data.backgroundShade),
  };
}

/** Keep per-activity custom text short, non-empty, and bounded in count. */
export function sanitizeCustomTexts(input: unknown): Record<string, string> {
  const result: Record<string, string> = {};
  if (!input || typeof input !== "object" || Array.isArray(input)) return result;
  for (const [key, value] of Object.entries(
    input as Record<string, unknown>,
  )) {
    if (Object.keys(result).length >= MAX_INSTA_CUSTOM_TEXTS) break;
    if (typeof value !== "string" || !key || key.length > 80) continue;
    if (!value.trim()) continue;
    result[key] = value.slice(0, MAX_INSTA_TEXT_LENGTH);
  }
  return result;
}

export type InstaAutosaveState = {
  design: InstaDesign;
  customTexts: Record<string, string>;
  selectedId: string | null;
  batchMode: boolean;
  weekStart: string | null;
  snapEnabled: boolean;
};

const autosaveSchema = z.object({
  design: z.unknown().optional(),
  customTexts: z.unknown().optional(),
  selectedId: z.string().nullable().catch(null),
  batchMode: z.boolean().catch(false),
  weekStart: z.string().nullable().catch(null),
  snapEnabled: z.boolean().catch(true),
});

/** Read the saved draft of options and text for the Insta tool. */
export function parseInstaAutosave(raw: string | null): InstaAutosaveState | null {
  if (!raw) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    return null;
  }
  const result = autosaveSchema.safeParse(parsed);
  if (!result.success) return null;
  const design = parseInstaDesign(result.data.design);
  if (!design) return null;
  const selectedId = result.data.selectedId;
  const weekStart = result.data.weekStart;
  return {
    design,
    customTexts: sanitizeCustomTexts(result.data.customTexts),
    selectedId:
      selectedId && selectedId.trim().length > 0 && selectedId.length <= 80
        ? selectedId
        : null,
    batchMode: result.data.batchMode,
    weekStart: weekStart && isValidDateKey(weekStart) ? weekStart : null,
    snapEnabled: result.data.snapEnabled,
  };
}

export function serializeInstaAutosave(state: InstaAutosaveState): string {
  return JSON.stringify({
    design: state.design,
    customTexts: sanitizeCustomTexts(state.customTexts),
    selectedId: state.selectedId,
    batchMode: state.batchMode,
    weekStart:
      state.weekStart && isValidDateKey(state.weekStart) ? state.weekStart : null,
    snapEnabled: state.snapEnabled,
  });
}

export type InstaPreset = {
  id: string;
  name: string;
  createdAt: string;
  design: InstaDesign;
};

/** Clean a preset name: one line of text, 40 characters at most. */
export function sanitizePresetName(name: string): string {
  return name.replace(/\s+/g, " ").trim().slice(0, MAX_INSTA_PRESET_NAME).trim();
}

const presetSchema = z.object({
  id: z.string(),
  name: z.string(),
  createdAt: z.string().optional().catch(""),
  design: z.unknown().optional(),
});

function parsePreset(value: unknown): InstaPreset | null {
  const parsed = presetSchema.safeParse(value);
  if (!parsed.success) return null;
  const id = parsed.data.id.trim();
  if (!id || id.length > 80) return null;
  const name = sanitizePresetName(parsed.data.name);
  if (!name) return null;
  const design = parseInstaDesign(parsed.data.design);
  if (!design) return null;
  const createdAt = parsed.data.createdAt;
  const validDate =
    createdAt && !Number.isNaN(Date.parse(createdAt))
      ? createdAt
      : new Date(0).toISOString();
  return { id, name, createdAt: validDate, design };
}

/** Read saved designs from local storage. Bad entries are dropped. */
export function parseInstaPresets(raw: string | null): InstaPreset[] {
  if (!raw) return [];
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return [];
  }
  if (!Array.isArray(data)) return [];
  const seen = new Set<string>();
  const result: InstaPreset[] = [];
  for (const item of data) {
    if (result.length >= MAX_INSTA_PRESETS) break;
    const preset = parsePreset(item);
    if (!preset || seen.has(preset.id)) continue;
    seen.add(preset.id);
    result.push(preset);
  }
  return result;
}

export function serializeInstaPresets(presets: readonly InstaPreset[]): string {
  return JSON.stringify(presets.slice(0, MAX_INSTA_PRESETS));
}

/** Make a new saved design. An empty name becomes "My design". */
export function createInstaPreset(
  name: string,
  design: InstaDesign,
  options: { id?: string; now?: Date } = {},
): InstaPreset {
  const now = options.now ?? new Date();
  const id =
    options.id?.trim() ||
    `preset-${now.getTime().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
  return {
    id,
    name: sanitizePresetName(name) || "My design",
    createdAt: now.toISOString(),
    design,
  };
}

/** Put a new design first and keep the list at or under `max`. */
export function addInstaPreset(
  presets: readonly InstaPreset[],
  preset: InstaPreset,
  max = MAX_INSTA_PRESETS,
): InstaPreset[] {
  return [preset, ...presets.filter((item) => item.id !== preset.id)].slice(
    0,
    Math.max(1, max),
  );
}
