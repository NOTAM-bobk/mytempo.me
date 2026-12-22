/** Every tool tab id, in tab order. Shared by the tools page and view. */
export const TOOL_IDS = [
  "zones",
  "insta",
  "curves",
  "heatmap",
  "predictor",
  "splits",
  "gear",
  "convert",
  "form",
  "stamina",
  "age",
  "paces",
  "gap",
  "track",
  "band",
  "calories",
] as const;

export type ToolId = (typeof TOOL_IDS)[number];
