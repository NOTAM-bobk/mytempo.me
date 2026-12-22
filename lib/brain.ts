import { z } from "zod";
import { getActivityDateKey } from "@/lib/calendar";
import { formatDayShort, formatMonthYear } from "@/lib/calendar-format";
import {
  diffDays,
  startOfWeekKey,
  weekdayOfKey,
  type DateKey,
} from "@/lib/date-keys";
import type { ActivitySummary } from "@/lib/intervals/types";
import {
  buildLifetimeTotals,
  formatLifetimeCount,
  formatLifetimeDistance,
  formatLifetimeDuration,
  formatLifetimeElevation,
} from "@/lib/lifetime";
import { SPORT_GROUPS, getSportGroup, type SportGroupId } from "@/lib/sports";
import {
  formatDistanceShort,
  formatDurationShort,
  type UnitSystem,
} from "@/lib/units";

/**
 * Athlete Brain: lasting facts about the athlete, collected from activities,
 * learned by the AI, or added by the athlete. Stored on this device.
 */

export const BRAIN_STORAGE_KEY = "splitline:athlete-brain:v1";
export const BRAIN_FACT_PREFIX = "fact:";
export const BRAIN_TITLE_MAX = 80;
export const BRAIN_DETAIL_MAX = 600;
export const BRAIN_COORD_LIMIT = 1.35;

export const BRAIN_CATEGORIES = [
  "profile",
  "training",
  "health",
  "goals",
  "preferences",
  "other",
] as const;
export type BrainCategory = (typeof BRAIN_CATEGORIES)[number];

export const BRAIN_CATEGORY_OPTIONS: readonly {
  value: BrainCategory;
  label: string;
}[] = [
  { value: "profile", label: "Profile" },
  { value: "training", label: "Training" },
  { value: "health", label: "Health" },
  { value: "goals", label: "Goals" },
  { value: "preferences", label: "Preferences" },
  { value: "other", label: "Other" },
];

export const BRAIN_SOURCES = ["activity", "ai", "you"] as const;
export type BrainSource = (typeof BRAIN_SOURCES)[number];

export const BRAIN_SOURCE_LABELS: Record<BrainSource, string> = {
  activity: "From activities",
  ai: "From AI",
  you: "From you",
};

export type BrainPosition = { x: number; y: number; z: number };

export type BrainEntry = {
  id: string;
  title: string;
  detail: string;
  category: BrainCategory;
  source: BrainSource;
  x: number;
  y: number;
  z: number;
  createdAt: string;
  updatedAt: string;
};

export type BrainState = {
  /** Notes added by the athlete or saved by the AI. */
  entries: BrainEntry[];
  /** Activity facts the athlete removed from the brain. */
  hiddenFactIds: string[];
  /** Node positions changed by dragging, by node id. */
  positions: Record<string, BrainPosition>;
};

export type BrainNode = BrainEntry & {
  position: BrainPosition;
  /** True for a live fact computed from activities. */
  isFact: boolean;
};

export type BrainChatEntry = Pick<
  BrainEntry,
  "id" | "title" | "detail" | "category" | "source"
>;

/** Entry sent to the AI chat as context. */
export function toBrainChatEntry(node: BrainNode): BrainChatEntry {
  return {
    id: node.id,
    title: node.title,
    detail: node.detail.slice(0, 300),
    category: node.category,
    source: node.source,
  };
}

const positionSchema = z.object({
  x: z.number().finite().min(-BRAIN_COORD_LIMIT).max(BRAIN_COORD_LIMIT),
  y: z.number().finite().min(-BRAIN_COORD_LIMIT).max(BRAIN_COORD_LIMIT),
  z: z.number().finite().min(-BRAIN_COORD_LIMIT).max(BRAIN_COORD_LIMIT),
});

const brainEntrySchema = z.object({
  id: z.string().trim().min(1).max(80),
  title: z.string().trim().min(1).max(BRAIN_TITLE_MAX),
  detail: z.string().trim().max(BRAIN_DETAIL_MAX),
  category: z.enum(BRAIN_CATEGORIES),
  source: z.enum(BRAIN_SOURCES),
  x: z.number().finite().min(-BRAIN_COORD_LIMIT).max(BRAIN_COORD_LIMIT),
  y: z.number().finite().min(-BRAIN_COORD_LIMIT).max(BRAIN_COORD_LIMIT),
  z: z.number().finite().min(-BRAIN_COORD_LIMIT).max(BRAIN_COORD_LIMIT),
  createdAt: z.string().max(40),
  updatedAt: z.string().max(40),
});

const brainStateSchema = z.object({
  entries: z.array(brainEntrySchema).max(200).catch([]).default([]),
  hiddenFactIds: z
    .array(z.string().trim().min(1).max(80))
    .max(100)
    .catch([])
    .default([]),
  positions: z.record(z.string().max(80), positionSchema).catch({}).default({}),
});

export const DEFAULT_BRAIN_STATE: BrainState = {
  entries: [],
  hiddenFactIds: [],
  positions: {},
};

/** Validate a stored or synced Athlete Brain object. Returns null when invalid. */
export function parseBrainStateValue(value: unknown): BrainState | null {
  const parsed = brainStateSchema.safeParse(value);
  if (!parsed.success) return null;
  return {
    entries: parsed.data.entries,
    hiddenFactIds: parsed.data.hiddenFactIds,
    positions: parsed.data.positions,
  };
}

export function parseBrainState(raw: string | null): BrainState {
  if (!raw) return { ...DEFAULT_BRAIN_STATE };
  try {
    return parseBrainStateValue(JSON.parse(raw) as unknown) ?? { ...DEFAULT_BRAIN_STATE };
  } catch {
    return { ...DEFAULT_BRAIN_STATE };
  }
}

export function clampBrainCoordinate(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(
    -BRAIN_COORD_LIMIT,
    Math.min(BRAIN_COORD_LIMIT, value),
  );
}

function clampPosition(position: BrainPosition): BrainPosition {
  return {
    x: clampBrainCoordinate(position.x),
    y: clampBrainCoordinate(position.y),
    z: clampBrainCoordinate(position.z),
  };
}

/** FNV-1a hash, used for stable node placement from an id. */
export function hashBrainId(value: string): number {
  let hash = 0x811c9dc5;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

const BRAIN_SLOTS_PER_LOBE = 16;
const BRAIN_GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));

/**
 * Evenly spaced resting spots on the shell of both lobes, from a Fibonacci
 * sphere. Note ids pick a slot by hash so default notes spread across the
 * brain instead of bunching up in one place.
 */
function buildBrainSlots(): BrainPosition[] {
  const slots: BrainPosition[] = [];
  for (const side of [-1, 1]) {
    for (let index = 0; index < BRAIN_SLOTS_PER_LOBE; index += 1) {
      const fraction = (index + 0.5) / BRAIN_SLOTS_PER_LOBE;
      const y = 1 - 2 * fraction;
      const ring = Math.sqrt(Math.max(0, 1 - y * y));
      const angle = index * BRAIN_GOLDEN_ANGLE + (side === 1 ? 1.4 : 0);
      slots.push(
        clampPosition({
          x: side * 0.34 + Math.cos(angle) * ring * 0.4,
          y: 0.02 + y * 0.6,
          z: Math.sin(angle) * ring * 0.54,
        }),
      );
    }
  }
  return slots;
}

const BRAIN_SLOTS = buildBrainSlots();

/**
 * Stable starting position for a node, on the shell of the left or right
 * lobe of the brain, spread over a fixed set of resting slots. Same id
 * always lands on the same spot.
 */
export function defaultBrainPosition(id: string): BrainPosition {
  const slot = BRAIN_SLOTS[hashBrainId(id) % BRAIN_SLOTS.length]!;
  // A small stable offset keeps notes apart when two ids share a slot.
  const spread = hashBrainId(`${id}:spread`);
  const offsetX = ((spread & 255) / 255 - 0.5) * 0.07;
  const offsetY = (((spread >>> 8) & 255) / 255 - 0.5) * 0.07;
  const offsetZ = (((spread >>> 16) & 255) / 255 - 0.5) * 0.07;
  return clampPosition({
    x: slot.x + offsetX,
    y: slot.y + offsetY,
    z: slot.z + offsetZ,
  });
}

export function createBrainEntry(
  input: {
    title: string;
    detail: string;
    category: BrainCategory;
    source: BrainSource;
  },
  options: { id: string; now: string },
): BrainEntry {
  const position = defaultBrainPosition(options.id);
  return {
    id: options.id,
    title: input.title.trim().slice(0, BRAIN_TITLE_MAX),
    detail: input.detail.trim().slice(0, BRAIN_DETAIL_MAX),
    category: input.category,
    source: input.source,
    x: position.x,
    y: position.y,
    z: position.z,
    createdAt: options.now,
    updatedAt: options.now,
  };
}

export function addBrainEntry(state: BrainState, entry: BrainEntry): BrainState {
  const exists = state.entries.some((item) => item.id === entry.id);
  return {
    ...state,
    entries: exists
      ? state.entries.map((item) => (item.id === entry.id ? entry : item))
      : [...state.entries, entry],
    hiddenFactIds: state.hiddenFactIds.filter((id) => id !== entry.id),
  };
}

export function updateBrainEntry(
  state: BrainState,
  id: string,
  patch: { title?: string; detail?: string; category?: BrainCategory },
  now: string,
): BrainState {
  return {
    ...state,
    entries: state.entries.map((entry) => {
      if (entry.id !== id) return entry;
      return {
        ...entry,
        title:
          patch.title !== undefined
            ? patch.title.trim().slice(0, BRAIN_TITLE_MAX)
            : entry.title,
        detail:
          patch.detail !== undefined
            ? patch.detail.trim().slice(0, BRAIN_DETAIL_MAX)
            : entry.detail,
        category: patch.category ?? entry.category,
        updatedAt: now,
      };
    }),
  };
}

export function removeBrainEntry(state: BrainState, id: string): BrainState {
  if (id.startsWith(BRAIN_FACT_PREFIX)) {
    if (state.hiddenFactIds.includes(id)) return state;
    return { ...state, hiddenFactIds: [...state.hiddenFactIds, id] };
  }
  const positions = { ...state.positions };
  delete positions[id];
  return {
    ...state,
    entries: state.entries.filter((entry) => entry.id !== id),
    positions,
  };
}

export function setBrainPosition(
  state: BrainState,
  id: string,
  position: BrainPosition,
): BrainState {
  return {
    ...state,
    positions: { ...state.positions, [id]: clampPosition(position) },
  };
}

const WEEKDAY_NAMES = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
] as const;

const TIME_OF_DAY_BUCKETS = [
  "Morning",
  "Midday",
  "Afternoon",
  "Evening",
] as const;

function activityStartHour(startDateLocal: string | null): number | null {
  const match = /[T ](\d{2}):\d{2}/.exec(startDateLocal ?? "");
  if (!match?.[1]) return null;
  const hour = Number(match[1]);
  return Number.isFinite(hour) && hour >= 0 && hour <= 23 ? hour : null;
}

function timeOfDayBucket(hour: number): (typeof TIME_OF_DAY_BUCKETS)[number] {
  if (hour < 11) return "Morning";
  if (hour < 14) return "Midday";
  if (hour < 18) return "Afternoon";
  return "Evening";
}

function topIndex(counts: readonly number[]): number | null {
  let index: number | null = null;
  for (let current = 0; current < counts.length; current += 1) {
    const count = counts[current] ?? 0;
    if (count <= 0) continue;
    if (index === null || count > (counts[index] ?? 0)) index = current;
  }
  return index;
}

function factEntry(
  id: string,
  title: string,
  detail: string,
  category: BrainCategory,
  today: DateKey,
): BrainEntry {
  const position = defaultBrainPosition(id);
  return {
    id: `${BRAIN_FACT_PREFIX}${id}`,
    title,
    detail,
    category,
    source: "activity",
    x: position.x,
    y: position.y,
    z: position.z,
    createdAt: today,
    updatedAt: today,
  };
}

/**
 * Facts the site collects from the athlete's activity history. Returns an
 * empty list when there are no usable activities yet.
 */
export function collectBrainFacts({
  activities,
  today,
  unitSystem,
  weekStartsOn = 1,
}: {
  activities: readonly ActivitySummary[];
  today: DateKey;
  unitSystem: UnitSystem;
  weekStartsOn?: 0 | 1;
}): BrainEntry[] {
  const totals = buildLifetimeTotals({
    activities,
    wellness: [],
    today,
    weekStartsOn,
  });
  if (totals.activityCount === 0) return [];

  const facts: BrainEntry[] = [];
  const countLabel = `${formatLifetimeCount(totals.activityCount)} ${
    totals.activityCount === 1 ? "activity" : "activities"
  }`;

  facts.push(
    factEntry(
      "volume",
      "Training volume",
      `${formatLifetimeDistance(totals.distanceMeters, unitSystem)} across ${countLabel}.`,
      "training",
      today,
    ),
  );
  facts.push(
    factEntry(
      "time",
      "Time training",
      `${formatLifetimeDuration(totals.movingTimeSeconds)} of moving time.`,
      "training",
      today,
    ),
  );
  if (totals.trainingLoad > 0) {
    facts.push(
      factEntry(
        "load",
        "Training load",
        `${formatLifetimeCount(totals.trainingLoad)} total training load.`,
        "training",
        today,
      ),
    );
  }
  if (totals.longestDistance) {
    const longest = totals.longestDistance;
    const distance =
      longest.distanceMeters !== null
        ? formatDistanceShort(longest.distanceMeters, unitSystem)
        : null;
    facts.push(
      factEntry(
        "longest-distance",
        "Longest session",
        `${longest.name}${distance ? `, ${distance}` : ""} on ${formatDayShort(
          longest.date,
          true,
        )}.`,
        "training",
        today,
      ),
    );
  }
  if (totals.biggestWeek) {
    const week = totals.biggestWeek;
    const value =
      week.distanceMeters > 0
        ? formatLifetimeDistance(week.distanceMeters, unitSystem)
        : formatLifetimeDuration(week.movingTimeSeconds);
    facts.push(
      factEntry(
        "biggest-week",
        "Biggest week",
        `${value} in the week of ${formatDayShort(week.weekStart, true)}.`,
        "training",
        today,
      ),
    );
  }
  if (totals.firstActivityDate) {
    facts.push(
      factEntry(
        "since",
        "Training since",
        `${formatMonthYear(totals.firstActivityDate)} with ${countLabel} on record.`,
        "profile",
        today,
      ),
    );
  }

  const groupCounts = new Map<SportGroupId, number>();
  const weekdayCounts = new Array<number>(7).fill(0);
  const timeCounts = new Array<number>(TIME_OF_DAY_BUCKETS.length).fill(0);
  const activeWeekStarts = new Set<DateKey>();
  let latest: { activity: ActivitySummary; date: DateKey } | null = null;
  let earliest: { activity: ActivitySummary; date: DateKey } | null = null;
  let heartRateTotal = 0;
  let heartRateCount = 0;

  for (const activity of activities) {
    if (activity.limited) continue;
    const date = getActivityDateKey(activity);
    if (!date || date > today) continue;
    const group = getSportGroup(activity.type);
    groupCounts.set(group, (groupCounts.get(group) ?? 0) + 1);
    const weekday = weekdayOfKey(date);
    weekdayCounts[weekday] = (weekdayCounts[weekday] ?? 0) + 1;
    activeWeekStarts.add(startOfWeekKey(date, weekStartsOn));
    const hour = activityStartHour(activity.startDateLocal);
    if (hour !== null) {
      const bucket = timeOfDayBucket(hour);
      const bucketIndex = TIME_OF_DAY_BUCKETS.indexOf(bucket);
      if (bucketIndex >= 0) {
        timeCounts[bucketIndex] = (timeCounts[bucketIndex] ?? 0) + 1;
      }
    }
    if (
      typeof activity.averageHeartRate === "number" &&
      Number.isFinite(activity.averageHeartRate) &&
      activity.averageHeartRate > 0
    ) {
      heartRateTotal += activity.averageHeartRate;
      heartRateCount += 1;
    }
    if (!latest || date > latest.date) latest = { activity, date };
    if (!earliest || date < earliest.date) earliest = { activity, date };
  }

  const topGroup = [...groupCounts.entries()].sort(
    (a, b) =>
      b[1] - a[1] ||
      SPORT_GROUPS[a[0]].label.localeCompare(SPORT_GROUPS[b[0]].label),
  )[0];
  if (topGroup) {
    const [group, count] = topGroup;
    facts.push(
      factEntry(
        "favourite-sport",
        "Favourite sport",
        `${SPORT_GROUPS[group].label}: ${formatLifetimeCount(count)} of ${countLabel}.`,
        "preferences",
        today,
      ),
    );
  }
  if (latest) {
    const distance =
      latest.activity.distanceMeters !== null
        ? formatDistanceShort(latest.activity.distanceMeters, unitSystem)
        : null;
    facts.push(
      factEntry(
        "latest",
        "Latest session",
        `${latest.activity.name} on ${formatDayShort(latest.date, true)}${
          distance ? `, ${distance}` : ""
        }.`,
        "training",
        today,
      ),
    );
  }

  const averageDistance = totals.distanceMeters / totals.activityCount;
  const averageTime = totals.movingTimeSeconds / totals.activityCount;
  if (averageDistance > 0 || averageTime > 0) {
    const parts = [
      averageDistance > 0
        ? formatDistanceShort(averageDistance, unitSystem)
        : null,
      averageTime > 0 ? formatDurationShort(averageTime) : null,
    ].filter(Boolean);
    facts.push(
      factEntry(
        "typical-session",
        "Typical session",
        `${parts.join(" and ")} per session on average.`,
        "training",
        today,
      ),
    );
  }
  if (
    totals.longestDuration &&
    totals.longestDuration.movingTimeSeconds !== null &&
    totals.longestDuration.movingTimeSeconds > 0
  ) {
    const longest = totals.longestDuration;
    facts.push(
      factEntry(
        "longest-time",
        "Longest time",
        `${longest.name}, ${formatDurationShort(
          longest.movingTimeSeconds,
        )} on ${formatDayShort(longest.date, true)}.`,
        "training",
        today,
      ),
    );
  }
  if (earliest && totals.activityCount > 1) {
    const distance =
      earliest.activity.distanceMeters !== null &&
      earliest.activity.distanceMeters > 0
        ? formatDistanceShort(earliest.activity.distanceMeters, unitSystem)
        : null;
    facts.push(
      factEntry(
        "first-session",
        "First session",
        `${earliest.activity.name}${distance ? `, ${distance}` : ""} on ${formatDayShort(
          earliest.date,
          true,
        )}.`,
        "training",
        today,
      ),
    );
  }
  if (totals.elevationGainMeters > 0) {
    facts.push(
      factEntry(
        "climbing",
        "Total climbing",
        `${formatLifetimeElevation(
          totals.elevationGainMeters,
          unitSystem,
        )} of elevation gain across ${countLabel}.`,
        "training",
        today,
      ),
    );
  }
  if (groupCounts.size > 1) {
    const mix = [...groupCounts.entries()]
      .sort(
        (a, b) =>
          b[1] - a[1] ||
          SPORT_GROUPS[a[0]].label.localeCompare(SPORT_GROUPS[b[0]].label),
      )
      .map(
        ([group, count]) =>
          `${SPORT_GROUPS[group].label} ${formatLifetimeCount(count)}`,
      )
      .join(", ");
    facts.push(
      factEntry(
        "sport-mix",
        "Sport mix",
        `${mix}.`,
        "training",
        today,
      ),
    );
  }
  const topWeekday = topIndex(weekdayCounts);
  if (topWeekday !== null && (weekdayCounts[topWeekday] ?? 0) >= 2) {
    facts.push(
      factEntry(
        "favourite-day",
        "Favourite training day",
        `${WEEKDAY_NAMES[topWeekday]}: ${formatLifetimeCount(
          weekdayCounts[topWeekday] ?? 0,
        )} of ${countLabel}.`,
        "preferences",
        today,
      ),
    );
  }
  const topTime = topIndex(timeCounts);
  if (topTime !== null && (timeCounts[topTime] ?? 0) >= 2) {
    facts.push(
      factEntry(
        "favourite-time",
        "Usual training time",
        `${TIME_OF_DAY_BUCKETS[topTime]}: ${formatLifetimeCount(
          timeCounts[topTime] ?? 0,
        )} of ${countLabel} started then.`,
        "preferences",
        today,
      ),
    );
  }
  if (heartRateCount >= 3) {
    facts.push(
      factEntry(
        "heart-rate",
        "Average heart rate",
        `${Math.round(
          heartRateTotal / heartRateCount,
        )} bpm across ${formatLifetimeCount(
          heartRateCount,
        )} sessions with heart rate.`,
        "health",
        today,
      ),
    );
  }
  if (totals.firstActivityDate) {
    const weeksOnRecord =
      Math.floor(diffDays(today, totals.firstActivityDate) / 7) + 1;
    const activeWeeks = Math.min(weeksOnRecord, activeWeekStarts.size);
    if (weeksOnRecord >= 2 && activeWeeks > 0) {
      facts.push(
        factEntry(
          "active-weeks",
          "Training consistency",
          `Trained in ${activeWeeks} of ${weeksOnRecord} ${
            weeksOnRecord === 1 ? "week" : "weeks"
          } since ${formatMonthYear(totals.firstActivityDate)}.`,
          "training",
          today,
        ),
      );
    }
  }

  return facts;
}

/** Stored notes plus live activity facts, with hidden facts left out. */
export function buildBrainNodes(
  state: BrainState,
  facts: readonly BrainEntry[],
): BrainNode[] {
  const nodes: BrainNode[] = [];
  const storedIds = new Set(state.entries.map((entry) => entry.id));
  const hiddenFacts = new Set(state.hiddenFactIds);
  const seen = new Set<string>();

  for (const entry of [...state.entries, ...facts]) {
    if (seen.has(entry.id)) continue;
    seen.add(entry.id);
    const isFact =
      entry.id.startsWith(BRAIN_FACT_PREFIX) && !storedIds.has(entry.id);
    if (isFact && hiddenFacts.has(entry.id)) continue;
    const position = state.positions[entry.id] ?? {
      x: entry.x,
      y: entry.y,
      z: entry.z,
    };
    nodes.push({ ...entry, position, isFact });
  }
  return nodes;
}

export type BrainScreenBox = { id: string; x: number; y: number };

/**
 * Push note boxes apart in screen space so they do not sit on top of each
 * other. Anchors stay as close to their projected 3D position as space
 * allows. Pure and deterministic: the same input always gives the same
 * layout, inside the given bounds.
 */
export function relaxBrainBoxes<T extends BrainScreenBox>(
  boxes: readonly T[],
  bounds: { left: number; top: number; right: number; bottom: number },
  options: {
    halfWidth: number;
    halfHeight: number;
    gap?: number;
    iterations?: number;
  },
): T[] {
  const gap = options.gap ?? 6;
  const iterations = options.iterations ?? 40;
  const minDx = options.halfWidth * 2 + gap;
  const minDy = options.halfHeight * 2 + gap;
  const left = bounds.left + options.halfWidth;
  const right = Math.max(left, bounds.right - options.halfWidth);
  const top = bounds.top + options.halfHeight;
  const bottom = Math.max(top, bounds.bottom - options.halfHeight);
  const result = boxes.map((box) => ({
    ...box,
    x: Math.max(left, Math.min(right, box.x)),
    y: Math.max(top, Math.min(bottom, box.y)),
  }));

  for (let pass = 0; pass < iterations; pass += 1) {
    let moved = false;
    for (let i = 0; i < result.length; i += 1) {
      for (let j = i + 1; j < result.length; j += 1) {
        const a = result[i]!;
        const b = result[j]!;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const overlapX = minDx - Math.abs(dx);
        if (overlapX <= 0) continue;
        const overlapY = minDy - Math.abs(dy);
        if (overlapY <= 0) continue;
        moved = true;
        if (overlapX <= overlapY) {
          const direction =
            dx === 0 ? ((i + j) % 2 === 0 ? 1 : -1) : Math.sign(dx);
          const push = overlapX / 2 + 0.05;
          a.x -= direction * push;
          b.x += direction * push;
        } else {
          const direction =
            dy === 0 ? ((i + j) % 2 === 0 ? 1 : -1) : Math.sign(dy);
          const push = overlapY / 2 + 0.05;
          a.y -= direction * push;
          b.y += direction * push;
        }
      }
    }
    for (const box of result) {
      box.x = Math.max(left, Math.min(right, box.x));
      box.y = Math.max(top, Math.min(bottom, box.y));
    }
    if (!moved) break;
  }

  const overlaps = (a: { x: number; y: number }, b: { x: number; y: number }) =>
    Math.abs(a.x - b.x) < minDx - 0.01 && Math.abs(a.y - b.y) < minDy - 0.01;
  const needsFallback = result.some((a, i) =>
    result.some((b, j) => j > i && overlaps(a, b)),
  );
  if (!needsFallback) return result as T[];

  // Fallback for crowded canvases where pushing settles in a bad spot: snap
  // each note to the nearest free slot on a spacing grid, so boxes never
  // overlap while staying close to their projected anchors.
  const columns = Math.max(1, Math.floor((right - left) / minDx) + 1);
  const rows = Math.max(1, Math.floor((bottom - top) / minDy) + 1);
  if (columns * rows < result.length) return result as T[];
  const freeSlots: { x: number; y: number }[] = [];
  for (let row = 0; row < rows; row += 1) {
    for (let column = 0; column < columns; column += 1) {
      freeSlots.push({ x: left + column * minDx, y: top + row * minDy });
    }
  }
  const snapped: typeof result = [];
  for (const box of result) {
    freeSlots.sort(
      (a, b) =>
        (a.x - box.x) ** 2 +
          (a.y - box.y) ** 2 -
          ((b.x - box.x) ** 2 + (b.y - box.y) ** 2) ||
        a.y - b.y ||
        a.x - b.x,
    );
    const slot = freeSlots.shift();
    snapped.push(slot ? { ...box, x: slot.x, y: slot.y } : box);
  }
  return snapped as T[];
}

export type BrainLink = { a: string; b: string };

function nodeDistance(a: BrainNode, b: BrainNode): number {
  const dx = a.position.x - b.position.x;
  const dy = a.position.y - b.position.y;
  const dz = a.position.z - b.position.z;
  return Math.sqrt(dx * dx + dy * dy + dz * dz);
}

/**
 * Connections between brain notes: each note links to its two closest notes
 * in space, so the brain reads as one connected network.
 */
export function buildBrainLinks(nodes: readonly BrainNode[]): BrainLink[] {
  if (nodes.length < 2) return [];
  const links = new Map<string, BrainLink>();
  const maxLinks = Math.min(2, nodes.length - 1);

  for (const node of nodes) {
    const nearest = nodes
      .filter((other) => other.id !== node.id)
      .map((other) => ({ id: other.id, distance: nodeDistance(node, other) }))
      .sort((a, b) => a.distance - b.distance || a.id.localeCompare(b.id))
      .slice(0, maxLinks);
    for (const other of nearest) {
      const key =
        node.id < other.id
          ? `${node.id}|${other.id}`
          : `${other.id}|${node.id}`;
      if (!links.has(key)) {
        links.set(key, { a: node.id, b: other.id });
      }
    }
  }
  return [...links.values()];
}
