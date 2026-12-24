import { getActivityDateKey } from "@/lib/calendar";
import {
  addDays,
  diffDays,
  isValidDateKey,
  startOfWeekKey,
  type DateKey,
} from "@/lib/date-keys";
import type { ActivitySummary } from "@/lib/intervals/types";
import { getAvailableXp } from "./shop";

/**
 * Activity streaks count days with at least one logged activity. A missed day
 * can be covered by a Streak Freeze. Two free Streak Freezes arrive every
 * Monday, and athletes can buy more in the Shop with XP.
 */

export const WEEKLY_FREE_STREAK_FREEZES = 2;
/** Frozen dates kept for the recent-day trail in the UI. */
export const STREAK_FROZEN_DAYS_KEPT = 31;
/** Upper bound for the recent-day lookback when first seeding a streak. */
const MAX_SEED_DAYS = 3_700;

export const STREAK_SHOP_ITEMS = [
  {
    id: "streak-freeze",
    name: "Streak Freeze",
    description:
      "Protects your streak for one missed activity day. It is used automatically when a day passes without activity.",
    costXp: 120,
    daysCovered: 1,
  },
  {
    id: "week-freeze",
    name: "Week Freeze",
    description:
      "The premium freeze. It covers 7 missed days in a row and starts automatically after your Streak Freezes run out.",
    costXp: 600,
    daysCovered: 7,
  },
] as const;

export type StreakShopItem = (typeof STREAK_SHOP_ITEMS)[number];
export type StreakShopItemId = StreakShopItem["id"];

const STREAK_SHOP_BY_ID = new Map<string, StreakShopItem>(
  STREAK_SHOP_ITEMS.map((item) => [item.id, item]),
);

export function getStreakShopItem(
  itemId: string | null | undefined,
): StreakShopItem | null {
  if (typeof itemId !== "string") return null;
  return STREAK_SHOP_BY_ID.get(itemId) ?? null;
}

export type StreakState = {
  /** False until the first sync with real activity data. */
  initialized: boolean;
  /** Active activity days in the current unbroken streak. */
  current: number;
  /** Best activity-day streak seen so far. */
  longest: number;
  /** Most recent day counted as an activity day in the current streak. */
  lastActiveDay: DateKey | null;
  /** Last past day that was checked for activity or a freeze. */
  lastRolledDay: DateKey | null;
  /** Monday of the last week that granted free Streak Freezes. */
  lastFreeGrantWeek: DateKey | null;
  /** Single-day freezes available. */
  dayFreezes: number;
  /** Week Freezes available. */
  weekFreezes: number;
  /** Last day covered by an active Week Freeze, inclusive. */
  weekFreezeUntil: DateKey | null;
  /** Recently missed days covered by any freeze, oldest first. */
  frozenDays: DateKey[];
};

export function defaultStreakState(): StreakState {
  return {
    initialized: false,
    current: 0,
    longest: 0,
    lastActiveDay: null,
    lastRolledDay: null,
    lastFreeGrantWeek: null,
    dayFreezes: 0,
    weekFreezes: 0,
    weekFreezeUntil: null,
    frozenDays: [],
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function nonNegativeInt(value: unknown, fallback = 0): number {
  if (typeof value !== "number" || !Number.isFinite(value)) return fallback;
  return Math.max(0, Math.min(1_000_000, Math.floor(value)));
}

function validDateOrNull(value: unknown): DateKey | null {
  return typeof value === "string" && isValidDateKey(value) ? value : null;
}

function normalizeFrozenDays(value: unknown): DateKey[] {
  if (!Array.isArray(value)) return [];
  const days = new Set<DateKey>();
  for (const entry of value) {
    if (typeof entry === "string" && isValidDateKey(entry)) days.add(entry);
  }
  return [...days].sort().slice(-STREAK_FROZEN_DAYS_KEPT);
}

/** Keep stored streak data safe: known dates, whole counts, and sane ranges. */
export function normalizeStreakState(raw: unknown): StreakState {
  const base = defaultStreakState();
  if (!isRecord(raw)) return base;

  const dayFreezes = nonNegativeInt(raw.dayFreezes);
  const weekFreezes = nonNegativeInt(raw.weekFreezes);
  if (raw.initialized !== true) {
    return { ...base, dayFreezes, weekFreezes };
  }

  const current = nonNegativeInt(raw.current);
  const longest = Math.max(current, nonNegativeInt(raw.longest));
  return {
    initialized: true,
    current,
    longest,
    lastActiveDay: validDateOrNull(raw.lastActiveDay),
    lastRolledDay: validDateOrNull(raw.lastRolledDay),
    lastFreeGrantWeek: validDateOrNull(raw.lastFreeGrantWeek),
    dayFreezes,
    weekFreezes,
    weekFreezeUntil: validDateOrNull(raw.weekFreezeUntil),
    frozenDays: normalizeFrozenDays(raw.frozenDays),
  };
}

function cloneStreak(state: StreakState): StreakState {
  return { ...state, frozenDays: [...state.frozenDays] };
}

function sameStreak(a: StreakState, b: StreakState): boolean {
  return (
    a.initialized === b.initialized &&
    a.current === b.current &&
    a.longest === b.longest &&
    a.lastActiveDay === b.lastActiveDay &&
    a.lastRolledDay === b.lastRolledDay &&
    a.lastFreeGrantWeek === b.lastFreeGrantWeek &&
    a.dayFreezes === b.dayFreezes &&
    a.weekFreezes === b.weekFreezes &&
    a.weekFreezeUntil === b.weekFreezeUntil &&
    a.frozenDays.length === b.frozenDays.length &&
    a.frozenDays.every((day, index) => day === b.frozenDays[index])
  );
}

/** Return the original object when nothing changed so store effects stay quiet. */
function finalizeStreak(original: StreakState, working: StreakState): StreakState {
  return sameStreak(original, working) ? original : working;
}

function recordFrozenDay(state: StreakState, day: DateKey): void {
  if (state.frozenDays.includes(day)) return;
  const next = [...state.frozenDays, day].sort();
  state.frozenDays = next.slice(-STREAK_FROZEN_DAYS_KEPT);
}

/** Give two free Streak Freezes for each new Monday week up to `day`. */
function ensureWeeklyGrant(state: StreakState, day: DateKey): void {
  const weekStart = startOfWeekKey(day, 1);
  if (state.lastFreeGrantWeek === null) {
    state.dayFreezes += WEEKLY_FREE_STREAK_FREEZES;
    state.lastFreeGrantWeek = weekStart;
    return;
  }
  if (weekStart <= state.lastFreeGrantWeek) return;
  const elapsedWeeks = Math.floor(diffDays(weekStart, state.lastFreeGrantWeek) / 7);
  const weeks = Math.min(520, Math.max(1, elapsedWeeks));
  state.dayFreezes += weeks * WEEKLY_FREE_STREAK_FREEZES;
  state.lastFreeGrantWeek = weekStart;
}

function markActiveDay(state: StreakState, day: DateKey): void {
  state.current += 1;
  if (state.current > state.longest) state.longest = state.current;
  state.lastActiveDay = day;
}

/**
 * Process one finished day. Days with activity increase the streak. A missed
 * day uses an active Week Freeze, then a Streak Freeze, then a new Week Freeze.
 * With no protection left, the streak resets.
 */
function processPastDay(
  state: StreakState,
  day: DateKey,
  active: boolean,
): void {
  if (state.weekFreezeUntil !== null && state.weekFreezeUntil < day) {
    state.weekFreezeUntil = null;
  }

  if (active) {
    // Today may already have been counted while it was still "today".
    if (state.lastActiveDay === day) return;
    markActiveDay(state, day);
    return;
  }

  if (state.current <= 0) return;

  if (state.weekFreezeUntil !== null && day <= state.weekFreezeUntil) {
    recordFrozenDay(state, day);
    return;
  }
  if (state.dayFreezes > 0) {
    state.dayFreezes -= 1;
    recordFrozenDay(state, day);
    return;
  }
  if (state.weekFreezes > 0) {
    state.weekFreezes -= 1;
    state.weekFreezeUntil = addDays(day, 6);
    recordFrozenDay(state, day);
    return;
  }

  state.current = 0;
  state.weekFreezeUntil = null;
}

/** Roll state day by day through `throughDay`, inclusive. */
function rollStreakThrough(
  state: StreakState,
  throughDay: DateKey,
  isActive: (day: DateKey) => boolean,
): void {
  if (state.lastRolledDay === null) {
    state.lastRolledDay = throughDay;
    return;
  }
  if (throughDay <= state.lastRolledDay) return;

  let cursor = addDays(state.lastRolledDay, 1);
  let steps = 0;
  while (cursor <= throughDay && steps < 4_000) {
    ensureWeeklyGrant(state, cursor);
    processPastDay(state, cursor, isActive(cursor));
    state.lastRolledDay = cursor;
    cursor = addDays(cursor, 1);
    steps += 1;
  }
  // A corrupt or very old date must not spin forever. Treat the skipped span
  // as already rolled so the next normal day continues from here.
  if (cursor <= throughDay) state.lastRolledDay = throughDay;
}

export function activityDaysFromActivities(
  activities: readonly ActivitySummary[],
): Set<DateKey> {
  const days = new Set<DateKey>();
  for (const activity of activities) {
    if (activity.limited) continue;
    const day = getActivityDateKey(activity);
    if (day) days.add(day);
  }
  return days;
}

/**
 * Replay one candidate seed from its first active day through `cursor`.
 * Returns null as soon as the streak cannot be covered, so seeded freezes only
 * ever protect days after the day that triggered them.
 */
function simulateSeedRun(
  startDay: DateKey,
  cursor: DateKey,
  activeDays: ReadonlySet<DateKey>,
  initialDayFreezes: number,
  initialWeekFreezes: number,
): StreakState | null {
  const run: StreakState = {
    ...defaultStreakState(),
    initialized: true,
    dayFreezes: initialDayFreezes,
    weekFreezes: initialWeekFreezes,
  };
  let day = startDay;
  let steps = 0;
  while (day <= cursor && steps <= MAX_SEED_DAYS) {
    if (activeDays.has(day)) {
      markActiveDay(run, day);
    } else {
      processPastDay(run, day, false);
      if (run.current <= 0) return null;
    }
    day = addDays(day, 1);
    steps += 1;
  }
  return run.current > 0 ? run : null;
}

/**
 * First sync: find the streak that is still alive today from loaded activity
 * history. Only two free Streak Freezes from the current week are used, so
 * old gaps cannot create a huge streak or spend weeks of retroactive grants.
 */
function initializeActivityStreak(
  original: StreakState,
  activeDays: ReadonlySet<DateKey>,
  today: DateKey,
): StreakState {
  const yesterday = addDays(today, -1);
  const weekStart = startOfWeekKey(today, 1);
  const initialDayFreezes =
    Math.max(0, Math.floor(original.dayFreezes)) + WEEKLY_FREE_STREAK_FREEZES;
  const initialWeekFreezes = Math.max(0, Math.floor(original.weekFreezes));
  const working: StreakState = {
    ...defaultStreakState(),
    initialized: true,
    lastRolledDay: yesterday,
    lastFreeGrantWeek: weekStart,
    dayFreezes: initialDayFreezes,
    weekFreezes: initialWeekFreezes,
  };

  // Today is still open, so a streak can end today or yesterday.
  const cursor = activeDays.has(today) ? today : yesterday;
  const earliest = addDays(cursor, -MAX_SEED_DAYS);
  const activeDates = [...activeDays]
    .filter((day) => day <= cursor && day >= earliest)
    .sort();
  if (activeDates.length === 0) return finalizeStreak(original, working);

  // Try starting at each active day from newest to oldest. Adding older active
  // days can only consume more protection, so the first failure ends the hunt.
  let best: StreakState | null = null;
  for (
    let index = activeDates.length - 1, tried = 0;
    index >= 0 && tried < 400;
    index -= 1, tried += 1
  ) {
    const run = simulateSeedRun(
      activeDates[index]!,
      cursor,
      activeDays,
      initialDayFreezes,
      initialWeekFreezes,
    );
    if (!run) break;
    best = run;
  }
  if (!best) return finalizeStreak(original, working);

  working.current = best.current;
  working.longest = best.longest;
  working.lastActiveDay = best.lastActiveDay;
  working.dayFreezes = best.dayFreezes;
  working.weekFreezes = best.weekFreezes;
  working.weekFreezeUntil = best.weekFreezeUntil;
  working.frozenDays = best.frozenDays;
  return finalizeStreak(original, working);
}

/** Sync the streak with real activity days through `today`. */
export function syncActivityStreak(
  original: StreakState,
  activities: readonly ActivitySummary[],
  today: DateKey,
): StreakState {
  if (!isValidDateKey(today)) return original;
  const activeDays = activityDaysFromActivities(activities);
  if (!original.initialized) {
    return initializeActivityStreak(original, activeDays, today);
  }

  const working = cloneStreak(original);
  const yesterday = addDays(today, -1);
  rollStreakThrough(
    working,
    yesterday,
    (day) => activeDays.has(day) || working.lastActiveDay === day,
  );
  ensureWeeklyGrant(working, today);

  // Today counts as soon as an activity exists. Before that, the streak stays
  // alive but today is not treated as missed yet.
  if (
    activeDays.has(today) &&
    working.lastActiveDay !== today &&
    (working.lastRolledDay === null || today > working.lastRolledDay)
  ) {
    markActiveDay(working, today);
  }

  return finalizeStreak(original, working);
}

/** Apply the same rules to a Progress ledger, keeping its reference if unchanged. */
export function syncLedgerActivityStreak<T extends { streak: StreakState }>(
  ledger: T,
  activities: readonly ActivitySummary[],
  today: DateKey,
): T {
  const streak = syncActivityStreak(ledger.streak, activities, today);
  if (streak === ledger.streak) return ledger;
  return { ...ledger, streak };
}

/**
 * Preview the streak for the account menu without activity data. It rolls finished
 * days forward, grants weekly freezes, and auto-uses freezes for missed days
 * without writing to the ledger. Progress sync persists the real state later.
 */
export function previewActivityStreak(
  original: StreakState,
  today: DateKey,
): StreakState {
  if (!isValidDateKey(today) || !original.initialized) return original;
  const working = cloneStreak(original);
  const yesterday = addDays(today, -1);
  rollStreakThrough(working, yesterday, (day) => working.lastActiveDay === day);
  ensureWeeklyGrant(working, today);
  return finalizeStreak(original, working);
}

export function getActiveWeekFreezeUntil(
  streak: StreakState,
  today: DateKey | null,
): DateKey | null {
  if (!today || !streak.weekFreezeUntil) return null;
  return streak.weekFreezeUntil >= today ? streak.weekFreezeUntil : null;
}

export function getLastFrozenDay(streak: StreakState): DateKey | null {
  return streak.frozenDays[streak.frozenDays.length - 1] ?? null;
}

export type StreakInventoryState = {
  spentXp: number;
  streak: StreakState;
};

export type StreakPurchaseFailure = "unknown_item" | "insufficient_xp";

export type StreakPurchaseResult =
  | {
      ok: true;
      item: StreakShopItem;
      spentXp: number;
      streak: StreakState;
    }
  | {
      ok: false;
      reason: StreakPurchaseFailure;
      shortfall?: number;
    };

/** Buy one Streak Freeze or Week Freeze with available (unspent) XP. */
export function purchaseStreakFreeze(
  state: StreakInventoryState,
  itemId: string,
  totalXp: number,
): StreakPurchaseResult {
  const item = getStreakShopItem(itemId);
  if (!item) return { ok: false, reason: "unknown_item" };
  const available = getAvailableXp(totalXp, state.spentXp);
  if (available < item.costXp) {
    return {
      ok: false,
      reason: "insufficient_xp",
      shortfall: item.costXp - available,
    };
  }
  const streak =
    item.id === "streak-freeze"
      ? { ...state.streak, dayFreezes: state.streak.dayFreezes + 1 }
      : { ...state.streak, weekFreezes: state.streak.weekFreezes + 1 };
  return {
    ok: true,
    item,
    spentXp: state.spentXp + item.costXp,
    streak,
  };
}
