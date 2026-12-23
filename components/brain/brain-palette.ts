import {
  BRAIN_CATEGORY_OPTIONS,
  type BrainCategory,
} from "@/lib/brain";

/**
 * Dot colours for the black brain stage. These are the bright, dark-theme
 * counterparts of each category, so every dot and its legend swatch read
 * clearly on black in both light and dark app themes.
 */
export const BRAIN_DOT_COLORS: Record<BrainCategory, string> = {
  profile: "#f4f4f5",
  training: "#ff9a70",
  health: "#ff6b8a",
  goals: "#f2c14e",
  preferences: "#5fe0cc",
  other: "#9bb2b0",
};

export const BRAIN_CATEGORY_LABELS: Record<BrainCategory, string> =
  Object.fromEntries(
    BRAIN_CATEGORY_OPTIONS.map((option) => [option.value, option.label]),
  ) as Record<BrainCategory, string>;

/** A category colour as shader-ready 0..1 RGB. */
export function brainDotRgb(category: BrainCategory): [number, number, number] {
  const hex = BRAIN_DOT_COLORS[category];
  return [
    parseInt(hex.slice(1, 3), 16) / 255,
    parseInt(hex.slice(3, 5), 16) / 255,
    parseInt(hex.slice(5, 7), 16) / 255,
  ];
}
