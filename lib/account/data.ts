/** Client-safe account data types shared by sync code and server routes. */

export const ACCOUNT_DATA_SECTIONS = [
  "settings",
  "progress",
  "brain",
  "automation",
  "customMetrics",
] as const;

export type AccountDataSection = (typeof ACCOUNT_DATA_SECTIONS)[number];

export type AccountDataSnapshot = {
  settings: unknown | null;
  progress: unknown | null;
  brain: unknown | null;
  automation: unknown | null;
  customMetrics: unknown | null;
  updatedAt?: string | null;
};

/** Largest accepted payload for one synced section. */
export const ACCOUNT_SECTION_MAX_BYTES: Record<AccountDataSection, number> = {
  settings: 64 * 1024,
  progress: 128 * 1024,
  brain: 256 * 1024,
  automation: 192 * 1024,
  customMetrics: 64 * 1024,
};

export function isAccountDataSection(value: unknown): value is AccountDataSection {
  return (
    typeof value === "string" &&
    (ACCOUNT_DATA_SECTIONS as readonly string[]).includes(value)
  );
}
