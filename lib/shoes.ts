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

export const SHOES_STORAGE_KEY = "mytempo:shoes:v1";

export const SHOE_PACE_RULES = ["any", "faster", "slower"] as const;
export type ShoePaceRule = (typeof SHOE_PACE_RULES)[number];

export type Shoe = {
  id: string;
  name: string;
  /** Distance already on the shoe before tracking started, in metres. */
  startingMeters: number;
  /** Alert distance for the total shoe mileage, in metres. */
  alertMeters: number;
  /** Add matching running activities to this shoe automatically. */
  autoAssign: boolean;
  paceRule: ShoePaceRule;
  /** Threshold pace in seconds per kilometre. Null when any pace matches. */
  paceSecondsPerKm: number | null;
  createdAt: string;
};

export type ShoeInput = Omit<Shoe, "id" | "createdAt">;

export type ShoesState = {
  shoes: Shoe[];
  /**
   * Manual overrides keyed by activity id. A missing key means automatic
   * matching; an empty string means the run uses no shoe.
   */
  assignments: Record<string, string>;
};

export const DEFAULT_SHOES_STATE: ShoesState = {
  shoes: [],
  assignments: {},
};

export type ShoeActivity = {
  id: string;
  type: string | null;
  distanceMeters: number | null;
  averageSpeedMps: number | null;
  startDateLocal?: string | null;
  startDate?: string | null;
};

export type ShoeStatus = "ok" | "near" | "alert";

export type ShoeStat = {
  shoeId: string;
  totalMeters: number;
  addedMeters: number;
  activityCount: number;
  remainingMeters: number;
  /** Total mileage divided by the alert mileage (can exceed 1). */
  progress: number;
  status: ShoeStatus;
};

/** Shoe alerts start at 90% of the alert mileage. */
export const SHOE_NEAR_ALERT_RATIO = 0.9;

const shoeSchema = z.object({
  id: z.string().trim().min(1).max(64),
  name: z.string().trim().min(1).max(80),
  startingMeters: z.number().finite().min(0).max(10_000_000),
  alertMeters: z.number().finite().positive().max(10_000_000),
  autoAssign: z.boolean(),
  paceRule: z.enum(["any", "faster", "slower"]),
  paceSecondsPerKm: z.number().finite().positive().max(3_600).nullable(),
  createdAt: z.string().max(40),
});

export function createShoeId(): string {
  const random =
    typeof crypto !== "undefined" && "randomUUID" in crypto
      ? crypto.randomUUID().slice(0, 8)
      : Math.random().toString(36).slice(2, 10);
  return `shoe-${random}`;
}

/** Parse saved shoes and overrides. Bad data is dropped, never thrown. */
export function parseShoesState(raw: string | null): ShoesState {
  if (!raw) return DEFAULT_SHOES_STATE;
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return DEFAULT_SHOES_STATE;
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    return DEFAULT_SHOES_STATE;
  }
  const record = parsed as Record<string, unknown>;
  const shoes: Shoe[] = [];
  if (Array.isArray(record.shoes)) {
    for (const item of record.shoes.slice(0, 50)) {
      const result = shoeSchema.safeParse(item);
      if (result.success) shoes.push(result.data);
    }
  }
  const shoeIds = new Set(shoes.map((shoe) => shoe.id));
  const assignments: Record<string, string> = {};
  if (
    record.assignments &&
    typeof record.assignments === "object" &&
    !Array.isArray(record.assignments)
  ) {
    const entries = Object.entries(
      record.assignments as Record<string, unknown>,
    ).slice(0, 3_000);
    for (const [activityId, value] of entries) {
      if (typeof value !== "string" || activityId.length === 0) continue;
      if (value === "" || shoeIds.has(value)) assignments[activityId] = value;
    }
  }
  return { shoes, assignments };
}

/* -------------------------------------------------------------------------- */
/* Units and form helpers                                                     */
/* -------------------------------------------------------------------------- */

export function formatShoeDistance(meters: number, units: UnitSystem): string {
  const unit = units === "imperial" ? METERS_PER_MILE : METERS_PER_KM;
  const value = meters / unit;
  return `${value.toFixed(1)} ${units === "imperial" ? "mi" : "km"}`;
}

export function shoeDistanceInput(meters: number, units: UnitSystem): string {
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

export type ShoeDraftValues = {
  name: string;
  starting: string;
  alert: string;
  autoAssign: boolean;
  paceRule: ShoePaceRule;
  pace: string;
};

export type ShoeFormResult =
  | { ok: true; input: ShoeInput }
  | {
      ok: false;
      error: string;
      field: "name" | "starting" | "alert" | "pace";
    };

export type QuickShoeDraftValues = {
  name: string;
  starting: string;
  alert: string;
};

/** Starting values for the short add-shoe form shown on an activity. */
export function defaultQuickShoeDraft(
  units: UnitSystem,
): QuickShoeDraftValues {
  return {
    name: "",
    starting: "0",
    alert: units === "imperial" ? "400" : "650",
  };
}

/**
 * Build a shoe from the short inline form. New shoes from an activity count
 * every matching run automatically; the activity that added it is assigned
 * to the shoe explicitly by the caller.
 */
export function buildQuickShoeInput(
  values: QuickShoeDraftValues,
  units: UnitSystem,
): ShoeFormResult {
  return buildShoeInput(
    {
      name: values.name,
      starting: values.starting.trim() === "" ? "0" : values.starting,
      alert: values.alert,
      autoAssign: true,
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

/** Validate the shoe form and convert display units into stored values. */
export function buildShoeInput(
  values: ShoeDraftValues,
  units: UnitSystem,
): ShoeFormResult {
  const name = values.name.trim();
  if (!name) {
    return { ok: false, field: "name", error: "Give the shoe a name." };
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
  let paceSecondsPerKm: number | null = null;
  if (values.paceRule !== "any") {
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
  return {
    ok: true,
    input: {
      name: name.slice(0, 80),
      startingMeters: Math.round(displayDistanceToMeters(startingValue, units)),
      alertMeters: Math.round(displayDistanceToMeters(alertValue, units)),
      autoAssign: values.autoAssign,
      paceRule: values.paceRule,
      paceSecondsPerKm,
    },
  };
}

/* -------------------------------------------------------------------------- */
/* Automatic matching and mileage                                             */
/* -------------------------------------------------------------------------- */

export function isRunActivity(activity: {
  type: string | null;
}): boolean {
  return getSportGroup(activity.type) === "run";
}

/** True when the shoe's pace rule matches the activity's average pace. */
export function shoeMatchesActivity(
  shoe: Shoe,
  activity: Pick<ShoeActivity, "averageSpeedMps">,
): boolean {
  if (shoe.paceRule === "any") return true;
  const threshold = shoe.paceSecondsPerKm;
  if (threshold === null || threshold <= 0) return false;
  const speed = activity.averageSpeedMps;
  if (speed === null || !(speed > 0)) return false;
  const thresholdSpeed = 1_000 / threshold;
  return shoe.paceRule === "faster"
    ? speed > thresholdSpeed
    : speed < thresholdSpeed;
}

/**
 * Pick the shoe that automatic rules assign to a running activity. Specific
 * pace rules win over "every run" rules, then the oldest shoe wins.
 */
export function autoAssignShoe(
  shoes: readonly Shoe[],
  activity: ShoeActivity,
): Shoe | null {
  if (!isRunActivity(activity)) return null;
  const candidates = shoes.filter(
    (shoe) => shoe.autoAssign && shoeMatchesActivity(shoe, activity),
  );
  const sorted = [...candidates].sort(
    (a, b) =>
      Number(a.paceRule === "any") - Number(b.paceRule === "any") ||
      a.createdAt.localeCompare(b.createdAt) ||
      a.name.localeCompare(b.name),
  );
  return sorted[0] ?? null;
}

export function isManualAssignment(
  assignments: Readonly<Record<string, string>>,
  activityId: string,
): boolean {
  return Object.prototype.hasOwnProperty.call(assignments, activityId);
}

/** Manual edits win; otherwise automatic rules decide, or no shoe. */
export function resolveShoeForActivity(
  shoes: readonly Shoe[],
  assignments: Readonly<Record<string, string>>,
  activity: ShoeActivity,
): Shoe | null {
  if (isManualAssignment(assignments, activity.id)) {
    const shoeId = assignments[activity.id];
    if (!shoeId) return null;
    return shoes.find((shoe) => shoe.id === shoeId) ?? null;
  }
  return autoAssignShoe(shoes, activity);
}

function activityDay(activity: ShoeActivity): string | null {
  const raw = activity.startDateLocal ?? activity.startDate;
  const day = raw?.slice(0, 10) ?? "";
  return isValidDateKey(day) ? day : null;
}

/**
 * Sum run distance per shoe. Starting mileage is included, and only runs in
 * the history window are counted.
 */
export function computeShoeStats(
  shoes: readonly Shoe[],
  assignments: Readonly<Record<string, string>>,
  activities: readonly ShoeActivity[],
  options: { today: DateKey | null; historyDays?: number },
): Record<string, ShoeStat> {
  const totals = new Map<
    string,
    { addedMeters: number; activityCount: number }
  >();
  for (const shoe of shoes) {
    totals.set(shoe.id, { addedMeters: 0, activityCount: 0 });
  }

  const historyDays = options.historyDays ?? 365;
  const cutoff =
    options.today !== null
      ? addDays(options.today, -(historyDays - 1))
      : null;

  for (const activity of activities) {
    if (!isRunActivity(activity)) continue;
    const distance = activity.distanceMeters;
    if (distance === null || !(distance > 0)) continue;
    const day = activityDay(activity);
    if (cutoff !== null && day !== null && day < cutoff) continue;
    const shoe = resolveShoeForActivity(shoes, assignments, activity);
    if (!shoe) continue;
    const total = totals.get(shoe.id);
    if (!total) continue;
    total.addedMeters += distance;
    total.activityCount += 1;
  }

  const stats: Record<string, ShoeStat> = {};
  for (const shoe of shoes) {
    const total = totals.get(shoe.id) ?? { addedMeters: 0, activityCount: 0 };
    const totalMeters = shoe.startingMeters + total.addedMeters;
    const progress =
      shoe.alertMeters > 0 ? totalMeters / shoe.alertMeters : 0;
    const status: ShoeStatus =
      totalMeters >= shoe.alertMeters
        ? "alert"
        : progress >= SHOE_NEAR_ALERT_RATIO
          ? "near"
          : "ok";
    stats[shoe.id] = {
      shoeId: shoe.id,
      totalMeters,
      addedMeters: total.addedMeters,
      activityCount: total.activityCount,
      remainingMeters: shoe.alertMeters - totalMeters,
      progress,
      status,
    };
  }
  return stats;
}

export function describeShoeAuto(shoe: Shoe, units: UnitSystem): string {
  if (!shoe.autoAssign) return "Manual assignment only";
  if (shoe.paceRule === "any") return "Auto: every running activity";
  const pace =
    shoe.paceSecondsPerKm !== null
      ? formatPace(shoe.paceSecondsPerKm, units)
      : null;
  if (!pace) return "Auto: matching runs";
  return shoe.paceRule === "faster"
    ? `Auto: runs faster than ${pace}`
    : `Auto: runs slower than ${pace}`;
}
