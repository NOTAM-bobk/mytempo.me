import { z } from "zod";
import type { SportZoneGroup, TrainingZone } from "@/lib/intervals/types";

export const HR_ZONE_COUNT = 5;
export const HR_ZONE_UPPER_COUNT = HR_ZONE_COUNT - 1;

/** Standard share of max heart rate for the top of zones 1 to 4. */
export const STANDARD_HR_ZONE_PERCENTAGES = [0.6, 0.7, 0.8, 0.9] as const;

export const hrZoneSettingsSchema = z
  .object({
    maxHr: z
      .number()
      .int("Max HR must be a whole number.")
      .min(100, "Max HR must be at least 100 bpm.")
      .max(250, "Max HR must be 250 bpm or less."),
    restingHr: z
      .number()
      .int("Resting HR must be a whole number.")
      .min(30, "Resting HR must be at least 30 bpm.")
      .max(120, "Resting HR must be 120 bpm or less.")
      .nullable(),
    upper: z
      .array(
        z
          .number()
          .int("Zone limits must be whole numbers.")
          .min(60, "Zone limits must be at least 60 bpm.")
          .max(249, "Zone limits must be 249 bpm or less."),
      )
      .length(HR_ZONE_UPPER_COUNT),
  })
  .refine(
    (value) =>
      value.upper.every(
        (bound, index) => index === 0 || bound > value.upper[index - 1]!,
      ),
    { message: "Zone limits must go up from Zone 1 to Zone 4." },
  )
  .refine(
    (value) => value.upper[HR_ZONE_UPPER_COUNT - 1]! < value.maxHr,
    { message: "The Zone 4 limit must be below your max heart rate." },
  )
  .refine(
    (value) => value.restingHr === null || value.restingHr < value.upper[0]!,
    { message: "Resting HR must be below the Zone 1 limit." },
  );

export type HrZoneSettings = z.infer<typeof hrZoneSettingsSchema>;

/** Inclusive bpm bounds for one zone. Zone 5 has no upper limit. */
export function hrZoneBounds(
  zone: number,
  upper: readonly number[],
): { lower: number | null; upper: number | null } {
  const index = Math.round(zone) - 1;
  if (index < 0) return { lower: null, upper: upper[0] ?? null };
  const zoneUpper = index < upper.length ? upper[index]! : null;
  const previous = index === 0 ? null : (upper[index - 1] ?? null);
  return {
    lower: previous === null ? null : Math.round(previous) + 1,
    upper: zoneUpper === null ? null : Math.round(zoneUpper),
  };
}

/** A short bpm range label for one zone, such as "141–158 bpm". */
export function formatHrZoneRange(
  zone: number,
  upper: readonly number[],
): string {
  const bounds = hrZoneBounds(zone, upper);
  if (bounds.lower !== null && bounds.upper !== null) {
    return `${bounds.lower}–${bounds.upper} bpm`;
  }
  if (bounds.upper !== null) return `≤ ${bounds.upper} bpm`;
  if (bounds.lower !== null) return `≥ ${bounds.lower} bpm`;
  return "—";
}

/** Zone upper limits from a standard percentage of max heart rate. */
export function standardHrZoneUpper(maxHr: number): number[] {
  const safeMax = Number.isFinite(maxHr) ? Math.min(250, Math.max(100, maxHr)) : 185;
  const upper: number[] = [];
  for (const percentage of STANDARD_HR_ZONE_PERCENTAGES) {
    const bound = Math.round(safeMax * percentage);
    const previous = upper[upper.length - 1] ?? 59;
    upper.push(Math.min(249, Math.max(previous + 1, bound)));
  }
  return upper;
}

/** Replace the heart-rate zones of one sport group with the custom zones. */
export function applyCustomHrZones(
  group: SportZoneGroup,
  settings: HrZoneSettings,
): SportZoneGroup {
  const heartRateZones: TrainingZone[] = Array.from(
    { length: HR_ZONE_COUNT },
    (_, index) => {
      const zone = index + 1;
      const bounds = hrZoneBounds(zone, settings.upper);
      return {
        zone,
        name: group.heartRateZones[index]?.name ?? null,
        lower: bounds.lower,
        upper: bounds.upper,
      };
    },
  );
  return { ...group, maxHeartRate: settings.maxHr, heartRateZones };
}

/**
 * Apply custom heart-rate zones to the sport groups that already show heart
 * rate. When intervals.icu has no heart-rate zones at all, apply them to the
 * main sport groups so the custom zones still show.
 */
export function applyCustomHrZonesToGroups(
  groups: readonly SportZoneGroup[],
  settings: HrZoneSettings | null,
): SportZoneGroup[] {
  if (!settings) return [...groups];
  const hasHeartRate = groups.some((group) => group.heartRateZones.length > 0);
  const hasMainGroup = groups.some((group) => !group.other);
  return groups.map((group) => {
    const applies = hasHeartRate
      ? group.heartRateZones.length > 0
      : !group.other || !hasMainGroup;
    return applies ? applyCustomHrZones(group, settings) : group;
  });
}

/**
 * Turn the athlete's intervals.icu sport settings into starting custom zones.
 * Returns null when no usable heart-rate zones are available.
 */
export function suggestHrZones(
  groups: readonly SportZoneGroup[],
): HrZoneSettings | null {
  for (const group of groups) {
    if (group.heartRateZones.length < HR_ZONE_COUNT) continue;
    const uppers = group.heartRateZones
      .slice(0, HR_ZONE_UPPER_COUNT)
      .map((zone) => zone.upper);
    if (uppers.some((value) => value === null)) continue;
    const upper = uppers.map((value) => Math.round(value!));
    const topZoneUpper = group.heartRateZones[HR_ZONE_COUNT - 1]?.upper ?? null;
    const lastBound = upper[HR_ZONE_UPPER_COUNT - 1]!;
    const maxFromZones =
      topZoneUpper !== null && topZoneUpper > lastBound
        ? Math.round(topZoneUpper)
        : lastBound + 10;
    const maxHr =
      group.maxHeartRate !== null && group.maxHeartRate > lastBound
        ? Math.round(group.maxHeartRate)
        : Math.min(250, maxFromZones);
    const candidate = { maxHr, restingHr: null, upper };
    if (hrZoneSettingsSchema.safeParse(candidate).success) return candidate;
  }
  return null;
}
