import { z } from "zod";
import { getActivityDateKey } from "@/lib/calendar";
import { formatDayShort, formatMonthYear } from "@/lib/calendar-format";
import type { DateKey } from "@/lib/date-keys";
import type { ActivitySummary } from "@/lib/intervals/types";
import {
  buildLifetimeTotals,
  formatLifetimeCount,
  formatLifetimeDistance,
  formatLifetimeDuration,
} from "@/lib/lifetime";
import { SPORT_GROUPS, getSportGroup, type SportGroupId } from "@/lib/sports";
import { formatDistanceShort, type UnitSystem } from "@/lib/units";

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

export function parseBrainState(raw: string | null): BrainState {
  if (!raw) return { ...DEFAULT_BRAIN_STATE };
  try {
    const parsed = brainStateSchema.safeParse(JSON.parse(raw) as unknown);
    if (!parsed.success) return { ...DEFAULT_BRAIN_STATE };
    return {
      entries: parsed.data.entries,
      hiddenFactIds: parsed.data.hiddenFactIds,
      positions: parsed.data.positions,
    };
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

/**
 * Stable starting position for a node, on the outer shell of the left or
 * right lobe of the brain. Same id always lands on the same spot.
 */
export function defaultBrainPosition(id: string): BrainPosition {
  const first = hashBrainId(id);
  const second = hashBrainId(`${id}:lobe`);
  const third = hashBrainId(`${id}:turn`);
  const side = first % 2 === 0 ? 1 : -1;
  const polar = Math.acos(2 * (first / 0xffffffff) - 1);
  const azimuth = (second / 0xffffffff) * Math.PI * 2;
  const shell = 0.86 + 0.14 * ((third & 255) / 255);
  const lx = Math.sin(polar) * Math.cos(azimuth) * 0.46 * shell;
  const ly = Math.cos(polar) * 0.66 * shell;
  const lz = Math.sin(polar) * Math.sin(azimuth) * 0.58 * shell;
  return clampPosition({ x: side * 0.34 + lx, y: ly, z: lz });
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
  let favouriteType: string | null = null;
  let latest: { activity: ActivitySummary; date: DateKey } | null = null;
  for (const activity of activities) {
    if (activity.limited) continue;
    const date = getActivityDateKey(activity);
    if (!date || date > today) continue;
    const group = getSportGroup(activity.type);
    groupCounts.set(group, (groupCounts.get(group) ?? 0) + 1);
    if (!favouriteType || group !== "other") favouriteType = group;
    if (!latest || date > latest.date) latest = { activity, date };
  }
  const topGroup = [...groupCounts.entries()].sort(
    (a, b) => b[1] - a[1],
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
