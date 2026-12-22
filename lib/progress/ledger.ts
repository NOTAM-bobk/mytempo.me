import { z } from "zod";
import {
  isAvatarBadgeId,
  normalizeOwnedBadgeIds,
  type AvatarBadgeId,
} from "./shop";
import {
  defaultStreakState,
  normalizeStreakState,
  type StreakState,
} from "./streak";
import type {
  Achievement,
  QuestRecord,
  SilentPr,
} from "./types";

export const PROGRESS_STORAGE_KEY = "splitline:progress:v1";
export const PROGRESS_LEDGER_VERSION = 1 as const;

const dateKeySchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Expected YYYY-MM-DD");

const questRecordSchema = z.object({
  presetId: z.enum(["base-8", "build-12", "race-taper"]),
  name: z.string().min(1).max(200),
  startDateIso: dateKeySchema,
  endDateIso: dateKeySchema,
  raceName: z.string().max(200).nullable().optional(),
  raceEventId: z.string().max(200).nullable().optional(),
});

const storedPrSchema = z.object({
  id: z.string().min(1).max(200),
  type: z.enum([
    "power_hr_20m",
    "fastest_5k_block",
    "fastest_10k_block",
    "longest_run",
    "longest_ride",
    "biggest_climb",
    "biggest_week",
    "best_swim_pace",
    "lowest_rhr_7d",
    "aerobic_efficiency",
  ]),
  title: z.string().min(1).max(200),
  metricLabel: z.string().max(200),
  achievedDateIso: dateKeySchema,
  activityId: z.string().max(200).optional(),
  unlockedAtIso: z.string().min(1).max(64),
});

export type StoredPr = z.infer<typeof storedPrSchema>;

export type ProgressLedgerState = {
  version: typeof PROGRESS_LEDGER_VERSION;
  quest: QuestRecord | null;
  /** Achievement id to the ISO timestamp it was first unlocked. */
  achievements: Record<string, string>;
  /** Silent PR id to the stored PR record. */
  prs: Record<string, StoredPr>;
  /** XP spent on avatar badges in the shop. */
  spentXp: number;
  /** Avatar badges bought with XP. */
  ownedBadgeIds: AvatarBadgeId[];
  /** Badge shown on the avatar, or null for none. */
  equippedBadgeId: AvatarBadgeId | null;
  /** Activity streak, freeze inventory, and weekly free-freeze grants. */
  streak: StreakState;
};

const progressStateSchema = z.object({
  version: z.literal(PROGRESS_LEDGER_VERSION),
  quest: questRecordSchema.nullable().default(null),
  achievements: z.record(z.string(), z.string().min(1).max(64)).default({}),
  prs: z.record(z.string(), storedPrSchema).default({}),
  spentXp: z.number().finite().min(0).default(0),
  ownedBadgeIds: z.array(z.unknown()).default([]),
  equippedBadgeId: z.string().max(40).nullable().default(null),
  // Unknown here so a malformed streak block never discards badges or PRs.
  streak: z.unknown().optional(),
});

export function defaultProgressState(): ProgressLedgerState {
  return {
    version: PROGRESS_LEDGER_VERSION,
    quest: null,
    achievements: {},
    prs: {},
    spentXp: 0,
    ownedBadgeIds: [],
    equippedBadgeId: null,
    streak: defaultStreakState(),
  };
}

function normalizeQuest(quest: z.infer<typeof questRecordSchema>): QuestRecord {
  return {
    presetId: quest.presetId,
    name: quest.name,
    startDateIso: quest.startDateIso,
    endDateIso: quest.endDateIso,
    raceName: quest.raceName ?? null,
    raceEventId: quest.raceEventId ?? null,
  };
}

/** Validate a stored or synced ledger object. Returns null when invalid. */
export function parseProgressStateValue(
  value: unknown,
): ProgressLedgerState | null {
  const parsed = progressStateSchema.safeParse(value);
  if (!parsed.success) return null;
  const ownedBadgeIds = normalizeOwnedBadgeIds(parsed.data.ownedBadgeIds);
  const equippedBadgeId =
    isAvatarBadgeId(parsed.data.equippedBadgeId) &&
    ownedBadgeIds.includes(parsed.data.equippedBadgeId)
      ? parsed.data.equippedBadgeId
      : null;
  return {
    version: PROGRESS_LEDGER_VERSION,
    quest: parsed.data.quest ? normalizeQuest(parsed.data.quest) : null,
    achievements: { ...parsed.data.achievements },
    prs: { ...parsed.data.prs },
    spentXp: Math.floor(parsed.data.spentXp),
    ownedBadgeIds,
    equippedBadgeId,
    streak: normalizeStreakState(parsed.data.streak),
  };
}

/** Parse a stored ledger. Any invalid or unreadable payload starts fresh. */
export function parseProgressState(raw: string | null): ProgressLedgerState {
  if (!raw) return defaultProgressState();
  try {
    return parseProgressStateValue(JSON.parse(raw) as unknown) ?? defaultProgressState();
  } catch {
    return defaultProgressState();
  }
}

export function serializeProgressState(state: ProgressLedgerState): string {
  return JSON.stringify(state);
}

function prUnlockTime(pr: SilentPr): string {
  return pr.unlockedAtIso ?? `${pr.achievedDateIso}T12:00:00`;
}

/**
 * Add newly detected badges and PRs to the saved ledger. Existing entries
 * keep their first unlock date, so history survives when data moves out of
 * the local fetch window. Returns the same state object when nothing changed.
 */
export function mergeDetectedLedger(
  state: ProgressLedgerState,
  achievements: readonly Achievement[],
  prs: readonly SilentPr[],
): ProgressLedgerState {
  let changed = false;
  const nextAchievements = { ...state.achievements };
  for (const achievement of achievements) {
    if (!achievement.unlockedAtIso) continue;
    if (Object.prototype.hasOwnProperty.call(nextAchievements, achievement.id)) {
      continue;
    }
    nextAchievements[achievement.id] = achievement.unlockedAtIso;
    changed = true;
  }

  const nextPrs = { ...state.prs };
  for (const pr of prs) {
    if (Object.prototype.hasOwnProperty.call(nextPrs, pr.id)) continue;
    nextPrs[pr.id] = {
      id: pr.id,
      type: pr.type,
      title: pr.title,
      metricLabel: pr.metricLabel,
      achievedDateIso: pr.achievedDateIso,
      ...(pr.activityId ? { activityId: pr.activityId } : {}),
      unlockedAtIso: prUnlockTime(pr),
    };
    changed = true;
  }

  if (!changed) return state;
  return {
    ...state,
    achievements: nextAchievements,
    prs: nextPrs,
  };
}

export type AppliedLedger = {
  achievements: Achievement[];
  prs: SilentPr[];
};

/**
 * Apply saved unlock dates to freshly detected badges and PRs. Saved badges
 * stay earned even when their qualifying week leaves the history window.
 * Stored PRs are merged with newly detected ones, newest first.
 */
export function applyLedger(
  achievements: readonly Achievement[],
  detectedPrs: readonly SilentPr[],
  state: ProgressLedgerState,
): AppliedLedger {
  const appliedAchievements = achievements.map((achievement) => {
    const stored = state.achievements[achievement.id];
    if (!stored) return achievement;
    if (achievement.unlockedAtIso === stored && achievement.progress === 1) {
      return achievement;
    }
    return {
      ...achievement,
      unlockedAtIso: stored,
      progress: 1,
    };
  });

  const prMap = new Map<string, SilentPr>();
  for (const pr of detectedPrs) {
    const stored = state.prs[pr.id];
    prMap.set(pr.id, {
      ...pr,
      unlockedAtIso: stored ? stored.unlockedAtIso : prUnlockTime(pr),
    });
  }
  for (const stored of Object.values(state.prs)) {
    if (prMap.has(stored.id)) continue;
    prMap.set(stored.id, {
      id: stored.id,
      type: stored.type,
      title: stored.title,
      metricLabel: stored.metricLabel,
      achievedDateIso: stored.achievedDateIso,
      ...(stored.activityId ? { activityId: stored.activityId } : {}),
      unlockedAtIso: stored.unlockedAtIso,
    });
  }

  const prs = [...prMap.values()].sort(
    (a, b) =>
      b.achievedDateIso.localeCompare(a.achievedDateIso) ||
      a.id.localeCompare(b.id),
  );

  return { achievements: appliedAchievements, prs };
}
