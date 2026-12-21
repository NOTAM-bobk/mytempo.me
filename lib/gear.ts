import { z } from "zod";
import { addDays, isValidDateKey, type DateKey } from "@/lib/date-keys";
import { getSportGroup } from "@/lib/sports";
import {
  displayDistanceToMeters,
  formatPace,
  METERS_PER_KM,
  METERS_PER_MILE,
  type UnitSystem,
} from "@/lib/units";

/** Where gear, rules, and manual choices live in this browser. */
export const GEAR_STORAGE_KEY = "mytempo:gear:v2";
/** Old shoe-only storage, migrated into gear on first read. */
export const LEGACY_SHOES_STORAGE_KEY = "mytempo:shoes:v1";

export const GEAR_KINDS = ["shoes", "bike", "other"] as const;
export type GearKind = (typeof GEAR_KINDS)[number];

export function gearKindLabel(kind: GearKind): string {
  if (kind === "shoes") return "Shoes";
  if (kind === "bike") return "Bike";
  return "Other gear";
}

/**
 * How a shoe decides which runs it counts. Bikes always count every ride (or
 * only get added by hand), and other gear is always added by hand.
 */
export const GEAR_PACE_RULES = ["any", "intervals", "faster", "slower"] as const;
export type GearPaceRule = (typeof GEAR_PACE_RULES)[number];

export type Gear = {
  id: string;
  name: string;
  kind: GearKind;
  /** Distance already on the gear before tracking started, in metres. */
  startingMeters: number;
  /** Alert distance for the total mileage, in metres. */
  alertMeters: number;
  /** Add matching activities (runs for shoes, rides for bikes) automatically. */
  autoAssign: boolean;
  paceRule: GearPaceRule;
  /** Threshold pace in seconds per kilometre. Null unless a pace rule is set. */
  paceSecondsPerKm: number | null;
  createdAt: string;
};

export type GearInput = Omit<Gear, "id" | "createdAt">;

export type GearState = {
  gear: Gear[];
  /**
   * Manual choices keyed by activity id. A missing key means automatic rules.
   * An empty list means the activity uses no gear. More than one id splits
   * the activity's distance evenly across that gear.
   */
  assignments: Record<string, string[]>;
};

export const DEFAULT_GEAR_STATE: GearState = {
  gear: [],
  assignments: {},
};

export type GearActivity = {
  id: string;
  name?: string | null;
  type: string | null;
  distanceMeters: number | null;
  averageSpeedMps: number | null;
  startDateLocal?: string | null;
  startDate?: string | null;
};

export type GearStatus = "ok" | "near" | "alert";

export type GearStat = {
  gearId: string;
  totalMeters: number;
  addedMeters: number;
  activityCount: number;
  remainingMeters: number;
  /** Total mileage divided by the alert mileage (can exceed 1). */
  progress: number;
  status: GearStatus;
};

/** Alerts start at 90% of the alert mileage. */
export const GEAR_NEAR_ALERT_RATIO = 0.9;

/* -------------------------------------------------------------------------- */
/* Storage                                                                    */
/* -------------------------------------------------------------------------- */

const gearSchema = z.object({
  id: z.string().trim().min(1).max(64),
  name: z.string().trim().min(1).max(80),
  kind: z.enum(GEAR_KINDS).default("shoes"),
  startingMeters: z.number().finite().min(0).max(10_000_000),
  alertMeters: z.number().finite().positive().max(10_000_000),
  autoAssign: z.boolean(),
  paceRule: z.enum(GEAR_PACE_RULES),
  paceSecondsPerKm: z.number().finite().positive().max(3_600).nullable(),
  createdAt: z.string().max(40),
});

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

/** Keep stored gear consistent: only shoes use pace rules, only shoes and bikes auto-count. */
function normalizeStoredGear(gear: Gear): Gear {
  if (gear.kind === "other") {
    return {
      ...gear,
      autoAssign: false,
      paceRule: "any",
      paceSecondsPerKm: null,
    };
  }
  if (gear.kind === "bike" || !gear.autoAssign) {
    return { ...gear, paceRule: "any", paceSecondsPerKm: null };
  }
  if (gear.paceRule === "any" || gear.paceRule === "intervals") {
    return { ...gear, paceSecondsPerKm: null };
  }
  if (gear.paceSecondsPerKm === null) {
    // A pace rule without a threshold can never match; treat it as every run.
    return { ...gear, paceRule: "any" };
  }
  return gear;
}

function parseGearRecord(record: Record<string, unknown>): GearState {
  const gear: Gear[] = [];
  if (Array.isArray(record.gear)) {
    for (const item of record.gear.slice(0, 100)) {
      const result = gearSchema.safeParse(item);
      if (result.success) gear.push(normalizeStoredGear(result.data));
    }
  }
  const gearIds = new Set(gear.map((item) => item.id));
  const assignments: Record<string, string[]> = {};
  if (isRecord(record.assignments)) {
    const entries = Object.entries(record.assignments).slice(0, 3_000);
    for (const [activityId, value] of entries) {
      if (activityId.length === 0) continue;
      // Accept a single id (old shape) or a list of ids.
      const rawIds =
        typeof value === "string"
          ? value === ""
            ? []
            : [value]
          : Array.isArray(value)
            ? value
            : null;
      if (rawIds === null) continue;
      const ids: string[] = [];
      for (const entry of rawIds) {
        if (typeof entry !== "string") continue;
        if (gearIds.has(entry) && !ids.includes(entry)) ids.push(entry);
      }
      // Keep "no gear" only when the saved choice was an explicit empty choice.
      if (ids.length > 0 || rawIds.length === 0) assignments[activityId] = ids;
    }
  }
  return { gear, assignments };
}

/** Parse saved gear and overrides. Bad data is dropped, never thrown. */
export function parseGearState(raw: string | null): GearState {
  if (!raw) return DEFAULT_GEAR_STATE;
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return DEFAULT_GEAR_STATE;
  }
  if (!isRecord(parsed)) return DEFAULT_GEAR_STATE;
  return parseGearRecord(parsed);
}

/** Convert the old shoe-only storage into gear: every shoe becomes kind "shoes". */
export function migrateLegacyShoesState(raw: string | null): GearState {
  if (!raw) return DEFAULT_GEAR_STATE;
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return DEFAULT_GEAR_STATE;
  }
  if (!isRecord(parsed)) return DEFAULT_GEAR_STATE;
  const shoes = Array.isArray(parsed.shoes) ? parsed.shoes : [];
  const assignments: Record<string, unknown> = {};
  if (isRecord(parsed.assignments)) {
    for (const [activityId, value] of Object.entries(parsed.assignments)) {
      if (typeof value === "string") {
        assignments[activityId] = value === "" ? [] : [value];
      }
    }
  }
  return parseGearRecord({ gear: shoes, assignments });
}

export function createGearId(): string {
  const random =
    typeof crypto !== "undefined" && "randomUUID" in crypto
      ? crypto.randomUUID().slice(0, 8)
      : Math.random().toString(36).slice(2, 10);
  return `gear-${random}`;
}

/** New gear item with a fresh id. */
export function createGear(
  input: GearInput,
  createdAt: string,
  id: string = createGearId(),
): Gear {
  return { ...input, id, createdAt };
}

/** Append gear to the saved state. A repeated id is ignored. */
export function addGearToState(state: GearState, item: Gear): GearState {
  if (state.gear.some((entry) => entry.id === item.id)) return state;
  return { ...state, gear: [...state.gear, item] };
}

export function updateGearInState(
  state: GearState,
  id: string,
  input: GearInput,
): GearState {
  return {
    ...state,
    gear: state.gear.map((item) =>
      item.id === id ? { ...item, ...input } : item,
    ),
  };
}

/**
 * Remove one gear item. Manual lists lose its id; a list that becomes empty
 * returns to automatic rules. Explicit "no gear" choices stay as they are.
 */
export function removeGearFromState(
  state: GearState,
  gearId: string,
): GearState {
  const assignments: Record<string, string[]> = {};
  for (const [activityId, ids] of Object.entries(state.assignments)) {
    if (ids.length === 0) {
      assignments[activityId] = [];
      continue;
    }
    const remaining = ids.filter((id) => id !== gearId);
    if (remaining.length > 0) assignments[activityId] = remaining;
  }
  return {
    gear: state.gear.filter((item) => item.id !== gearId),
    assignments,
  };
}

/**
 * Set manual gear for one activity. undefined returns to automatic rules, an
 * empty list means no gear, and unknown or repeated ids are dropped.
 */
export function assignGearInState(
  state: GearState,
  activityId: string,
  gearIds: string[] | undefined,
): GearState {
  const assignments = { ...state.assignments };
  if (gearIds === undefined) {
    delete assignments[activityId];
    return { ...state, assignments };
  }
  const known = new Set(state.gear.map((item) => item.id));
  const next: string[] = [];
  for (const id of gearIds) {
    if (known.has(id) && !next.includes(id)) next.push(id);
  }
  assignments[activityId] = next;
  return { ...state, assignments };
}

/* -------------------------------------------------------------------------- */
/* Units and form helpers                                                     */
/* -------------------------------------------------------------------------- */

export function formatGearDistance(meters: number, units: UnitSystem): string {
  const unit = units === "imperial" ? METERS_PER_MILE : METERS_PER_KM;
  const value = meters / unit;
  return `${value.toFixed(1)} ${units === "imperial" ? "mi" : "km"}`;
}

export function gearDistanceInput(meters: number, units: UnitSystem): string {
  const unit = units === "imperial" ? METERS_PER_MILE : METERS_PER_KM;
  return (meters / unit).toFixed(1).replace(/\.0$/, "");
}

/** Parse "5:00" or "5" (minutes) into seconds. Null when invalid. */
export function parsePaceInput(value: string): number | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  if (/^\d+(\.\d+)?$/.test(trimmed)) {
    const minutes = Number(trimmed);
    if (!Number.isFinite(minutes) || minutes <= 0 || minutes > 90) return null;
    return Math.round(minutes * 60);
  }
  const match = /^(\d{1,2}):([0-5]\d)$/.exec(trimmed);
  if (!match) return null;
  const minutes = Number(match[1]);
  const seconds = Number(match[2]);
  if (!Number.isFinite(minutes) || minutes > 90) return null;
  const total = minutes * 60 + seconds;
  return total > 0 ? total : null;
}

export function paceSecondsToInput(seconds: number | null): string {
  if (seconds === null || !Number.isFinite(seconds) || seconds <= 0) return "";
  const total = Math.round(seconds);
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
}

export function displayPaceToPerKm(
  secondsPerUnit: number,
  units: UnitSystem,
): number {
  return units === "imperial"
    ? secondsPerUnit / (METERS_PER_MILE / METERS_PER_KM)
    : secondsPerUnit;
}

export function perKmPaceToDisplay(
  secondsPerKm: number,
  units: UnitSystem,
): number {
  return units === "imperial"
    ? secondsPerKm * (METERS_PER_MILE / METERS_PER_KM)
    : secondsPerKm;
}

/** A sensible starting alert distance for a new item, in display units. */
export function defaultAlertDistance(
  kind: GearKind,
  units: UnitSystem,
): string {
  if (kind === "bike") return units === "imperial" ? "3000" : "5000";
  if (kind === "other") return units === "imperial" ? "200" : "300";
  return units === "imperial" ? "400" : "650";
}

export type GearDraftValues = {
  name: string;
  kind: GearKind;
  starting: string;
  alert: string;
  autoAssign: boolean;
  paceRule: GearPaceRule;
  pace: string;
};

export type GearFormResult =
  | { ok: true; input: GearInput }
  | {
      ok: false;
      error: string;
      field: "name" | "kind" | "starting" | "alert" | "pace";
    };

export function defaultGearDraft(
  kind: GearKind,
  units: UnitSystem,
): GearDraftValues {
  return {
    name: "",
    kind,
    starting: "0",
    alert: defaultAlertDistance(kind, units),
    autoAssign: kind !== "other",
    paceRule: "any",
    pace: "",
  };
}

/** Draft values for the add/edit form; id is null for a new item. */
export type GearDraft = GearDraftValues & { id: string | null };

/** Turn saved gear into editable form values in display units. */
export function gearToDraft(item: Gear, units: UnitSystem): GearDraft {
  return {
    id: item.id,
    name: item.name,
    kind: item.kind,
    starting: gearDistanceInput(item.startingMeters, units),
    alert: gearDistanceInput(item.alertMeters, units),
    autoAssign: item.autoAssign,
    paceRule: item.paceRule,
    pace:
      (item.paceRule === "faster" || item.paceRule === "slower") &&
      item.paceSecondsPerKm !== null
        ? paceSecondsToInput(perKmPaceToDisplay(item.paceSecondsPerKm, units))
        : "",
  };
}

export type QuickGearDraftValues = {
  name: string;
  kind: GearKind;
  starting: string;
  alert: string;
};

/** Starting values for the short add-gear form shown on an activity. */
export function defaultQuickGearDraft(
  kind: GearKind,
  units: UnitSystem,
): QuickGearDraftValues {
  return {
    name: "",
    kind,
    starting: "0",
    alert: defaultAlertDistance(kind, units),
  };
}

/** The gear kind that usually fits an activity's sport. */
export function defaultKindForActivity(activity: {
  type: string | null;
}): GearKind {
  const group = getSportGroup(activity.type);
  if (group === "ride") return "bike";
  if (group === "run") return "shoes";
  return "other";
}

/**
 * Build gear from the short inline form. New shoes count every run and new
 * bikes count every ride; other gear is added by hand. The activity that
 * added it is given the new item explicitly by the caller.
 */
export function buildQuickGearInput(
  values: QuickGearDraftValues,
  units: UnitSystem,
): GearFormResult {
  return buildGearInput(
    {
      name: values.name,
      kind: values.kind,
      starting: values.starting.trim() === "" ? "0" : values.starting,
      alert: values.alert,
      autoAssign: values.kind !== "other",
      paceRule: "any",
      pace: "",
    },
    units,
  );
}

function parseDistanceValue(text: string): number | null {
  const normalized = text.trim().replace(",", ".");
  if (!normalized) return null;
  if (!/^\d+(\.\d+)?$/.test(normalized)) return null;
  const value = Number(normalized);
  return Number.isFinite(value) && value >= 0 ? value : null;
}

/** Validate the gear form and convert display units into stored values. */
export function buildGearInput(
  values: GearDraftValues,
  units: UnitSystem,
): GearFormResult {
  if (!GEAR_KINDS.includes(values.kind)) {
    return { ok: false, field: "kind", error: "Choose a gear type." };
  }
  const kind = values.kind;
  const name = values.name.trim();
  if (!name) {
    return { ok: false, field: "name", error: "Give the gear a name." };
  }
  if (name.length > 80) {
    return {
      ok: false,
      field: "name",
      error: "Keep the name to 80 characters or fewer.",
    };
  }
  const startingValue =
    values.starting.trim() === "" ? 0 : parseDistanceValue(values.starting);
  if (startingValue === null) {
    return {
      ok: false,
      field: "starting",
      error: "Enter a starting mileage of 0 or more.",
    };
  }
  const alertValue = parseDistanceValue(values.alert);
  if (alertValue === null || alertValue <= 0) {
    return {
      ok: false,
      field: "alert",
      error: "Enter an alert mileage above 0.",
    };
  }

  const autoAssign = kind === "other" ? false : values.autoAssign;
  let paceRule: GearPaceRule = "any";
  let paceSecondsPerKm: number | null = null;
  if (kind === "shoes" && autoAssign) {
    paceRule = values.paceRule;
    if (paceRule === "faster" || paceRule === "slower") {
      const secondsPerUnit = parsePaceInput(values.pace);
      if (secondsPerUnit === null) {
        return {
          ok: false,
          field: "pace",
          error: "Enter a pace like 5:00 or 5:30.",
        };
      }
      paceSecondsPerKm =
        Math.round(displayPaceToPerKm(secondsPerUnit, units) * 100) / 100;
    }
  }

  return {
    ok: true,
    input: {
      name: name.slice(0, 80),
      kind,
      startingMeters: Math.round(displayDistanceToMeters(startingValue, units)),
      alertMeters: Math.round(displayDistanceToMeters(alertValue, units)),
      autoAssign,
      paceRule,
      paceSecondsPerKm,
    },
  };
}

/* -------------------------------------------------------------------------- */
/* Automatic matching and mileage                                             */
/* -------------------------------------------------------------------------- */

export function isRunActivity(activity: { type: string | null }): boolean {
  return getSportGroup(activity.type) === "run";
}

export function isRideActivity(activity: { type: string | null }): boolean {
  return getSportGroup(activity.type) === "ride";
}

/** Names runners give interval sessions, such as "Intervals" or "Track 400s". */
const INTERVAL_RUN_NAME =
  /\b(?:intervals?|track|reps?|repeats?|fartlek|vo2|speed|hill repeats?|strides?)\b|\d+x(?:[248]00|1000)s?\b|\b(?:[248]00|1000)s?\b/i;

/**
 * True for a run that is clearly an interval session. Interval runs count for
 * shoes like every other run, and shoe rules can also target them directly.
 */
export function isIntervalRun(activity: {
  name?: string | null;
  type: string | null;
}): boolean {
  if (!isRunActivity(activity)) return false;
  const name = activity.name?.trim();
  return Boolean(name && INTERVAL_RUN_NAME.test(name));
}

function kindFitsSport(
  kind: GearKind,
  activity: Pick<GearActivity, "type">,
): boolean {
  if (kind === "shoes") return isRunActivity(activity);
  if (kind === "bike") return isRideActivity(activity);
  return false;
}

/** True when the gear kind and its rule match the activity. */
export function gearMatchesActivity(
  gear: Gear,
  activity: Pick<GearActivity, "type" | "averageSpeedMps" | "name">,
): boolean {
  if (!kindFitsSport(gear.kind, activity)) return false;
  if (gear.kind !== "shoes") return true;
  if (gear.paceRule === "any") return true;
  if (gear.paceRule === "intervals") return isIntervalRun(activity);
  const threshold = gear.paceSecondsPerKm;
  if (threshold === null || threshold <= 0) return false;
  const speed = activity.averageSpeedMps;
  if (speed === null || !(speed > 0)) return false;
  const thresholdSpeed = 1_000 / threshold;
  return gear.paceRule === "faster"
    ? speed > thresholdSpeed
    : speed < thresholdSpeed;
}

/**
 * Pick the gear that automatic rules assign to an activity. Runs match shoes
 * and rides match bikes. Specific rules (intervals, pace) win over "every
 * run", then the oldest gear wins.
 */
export function autoAssignGear(
  gear: readonly Gear[],
  activity: AssignableActivity,
): Gear | null {
  const candidates = gear.filter(
    (item) => item.autoAssign && gearMatchesActivity(item, activity),
  );
  const sorted = [...candidates].sort(
    (a, b) =>
      Number(a.paceRule === "any") - Number(b.paceRule === "any") ||
      a.createdAt.localeCompare(b.createdAt) ||
      a.name.localeCompare(b.name),
  );
  return sorted[0] ?? null;
}

/** An activity that may carry manual gear choices. */
export type AssignableActivity = Pick<
  GearActivity,
  "type" | "averageSpeedMps"
> & { name?: string | null; id?: string };

export function isManualAssignment(
  assignments: Readonly<Record<string, string[]>>,
  activityId: string,
): boolean {
  return Object.prototype.hasOwnProperty.call(assignments, activityId);
}

/** Manual choices win; otherwise automatic rules decide, or no gear. */
export function resolveGearForActivity(
  gear: readonly Gear[],
  assignments: Readonly<Record<string, string[]>>,
  activity: AssignableActivity,
): Gear[] {
  const activityId = activity.id;
  if (activityId && isManualAssignment(assignments, activityId)) {
    const idList = assignments[activityId] ?? [];
    const seen = new Set<string>();
    const resolved: Gear[] = [];
    for (const id of idList) {
      if (seen.has(id)) continue;
      const item = gear.find((entry) => entry.id === id);
      if (item) {
        seen.add(id);
        resolved.push(item);
      }
    }
    return resolved;
  }
  const auto = autoAssignGear(gear, activity);
  return auto ? [auto] : [];
}

function activityDay(activity: GearActivity): string | null {
  const raw = activity.startDateLocal ?? activity.startDate;
  const day = raw?.slice(0, 10) ?? "";
  return isValidDateKey(day) ? day : null;
}

/**
 * Walk the activities that count toward gear in the history window and yield
 * the gear each one uses. Shared by the mileage stats and activity counter.
 */
function* resolvedActivityShares(
  gear: readonly Gear[],
  assignments: Readonly<Record<string, string[]>>,
  activities: readonly GearActivity[],
  options: { today: DateKey | null; historyDays?: number },
): Generator<{ resolved: Gear[]; distance: number }> {
  const historyDays = options.historyDays ?? 365;
  const cutoff =
    options.today !== null
      ? addDays(options.today, -(historyDays - 1))
      : null;
  for (const activity of activities) {
    const distance = activity.distanceMeters;
    if (distance === null || !(distance > 0)) continue;
    const day = activityDay(activity);
    if (cutoff !== null && day !== null && day < cutoff) continue;
    const resolved = resolveGearForActivity(gear, assignments, activity);
    if (resolved.length === 0) continue;
    yield { resolved, distance };
  }
}

/**
 * Sum distance per gear for the history window. Starting mileage is included.
 * When an activity has more than one gear, its distance is split evenly.
 */
export function computeGearStats(
  gear: readonly Gear[],
  assignments: Readonly<Record<string, string[]>>,
  activities: readonly GearActivity[],
  options: { today: DateKey | null; historyDays?: number },
): Record<string, GearStat> {
  const totals = new Map<
    string,
    { addedMeters: number; activityCount: number }
  >();
  for (const item of gear) {
    totals.set(item.id, { addedMeters: 0, activityCount: 0 });
  }

  for (const { resolved, distance } of resolvedActivityShares(
    gear,
    assignments,
    activities,
    options,
  )) {
    const share = distance / resolved.length;
    for (const item of resolved) {
      const total = totals.get(item.id);
      if (!total) continue;
      total.addedMeters += share;
      total.activityCount += 1;
    }
  }

  const stats: Record<string, GearStat> = {};
  for (const item of gear) {
    const total = totals.get(item.id) ?? { addedMeters: 0, activityCount: 0 };
    const addedMeters = Math.round(total.addedMeters);
    const totalMeters = Math.round(item.startingMeters + total.addedMeters);
    const progress = item.alertMeters > 0 ? totalMeters / item.alertMeters : 0;
    const status: GearStatus =
      totalMeters >= item.alertMeters
        ? "alert"
        : progress >= GEAR_NEAR_ALERT_RATIO
          ? "near"
          : "ok";
    stats[item.id] = {
      gearId: item.id,
      totalMeters,
      addedMeters,
      activityCount: total.activityCount,
      remainingMeters: item.alertMeters - totalMeters,
      progress,
      status,
    };
  }
  return stats;
}

/** Number of activities in the history window that count toward any gear. */
export function countGearActivities(
  gear: readonly Gear[],
  assignments: Readonly<Record<string, string[]>>,
  activities: readonly GearActivity[],
  options: { today: DateKey | null; historyDays?: number },
): number {
  let count = 0;
  for (const { resolved } of resolvedActivityShares(
    gear,
    assignments,
    activities,
    options,
  )) {
    if (resolved.length > 0) count += 1;
  }
  return count;
}

export function describeGearAuto(gear: Gear, units: UnitSystem): string {
  if (gear.kind === "other") return "Added to activities by hand";
  if (!gear.autoAssign) return "Manual assignment only";
  if (gear.kind === "bike") return "Auto: every ride";
  if (gear.paceRule === "intervals") return "Auto: interval sessions only";
  if (gear.paceRule === "any") return "Auto: every run";
  const pace =
    gear.paceSecondsPerKm !== null
      ? formatPace(gear.paceSecondsPerKm, units)
      : null;
  if (!pace) return "Auto: matching runs";
  return gear.paceRule === "faster"
    ? `Auto: runs faster than ${pace}`
    : `Auto: runs slower than ${pace}`;
}
