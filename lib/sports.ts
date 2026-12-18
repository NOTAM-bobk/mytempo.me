export const SPORT_GROUP_IDS = [
  "run",
  "ride",
  "swim",
  "strength",
  "walk",
  "other",
] as const;

export type SportGroupId = (typeof SPORT_GROUP_IDS)[number];

export const SPORT_GROUPS: Record<
  SportGroupId,
  { label: string; shortLabel: string }
> = {
  run: { label: "Run", shortLabel: "Run" },
  ride: { label: "Ride", shortLabel: "Ride" },
  swim: { label: "Swim", shortLabel: "Swim" },
  strength: { label: "Strength", shortLabel: "Strength" },
  walk: { label: "Walk & hike", shortLabel: "Walk" },
  other: { label: "Other", shortLabel: "Other" },
};

function normalizeType(type: string | null | undefined): string {
  return (type ?? "").toLowerCase().replace(/[^a-z]/g, "");
}

/**
 * Map the many intervals.icu activity/event types into a small set of sport
 * groups used for consistent icons, colours and filter chips.
 */
export function getSportGroup(type: string | null | undefined): SportGroupId {
  const value = normalizeType(type);
  if (!value) return "other";

  if (value.includes("swim") || value.includes("water")) return "swim";
  if (
    value.includes("ride") ||
    value.includes("bike") ||
    value.includes("cycl") ||
    value.includes("velomobile")
  ) {
    return "ride";
  }
  if (
    value.includes("run") ||
    value.includes("treadmill") ||
    value.includes("jog")
  ) {
    return "run";
  }
  if (
    value.includes("weight") ||
    value.includes("strength") ||
    value.includes("crossfit") ||
    value.includes("calisthen") ||
    value.includes("dumbbell") ||
    value.includes("kettlebell") ||
    value === "workout" ||
    value === "core" ||
    value === "pilates"
  ) {
    return "strength";
  }
  if (
    value.includes("hike") ||
    value.includes("walk") ||
    value.includes("snowshoe") ||
    value.includes("trek") ||
    value.includes("ruck")
  ) {
    return "walk";
  }

  return "other";
}

export function getSportLabel(type: string | null | undefined): string {
  return SPORT_GROUPS[getSportGroup(type)].label;
}

export function orderSportGroups(groups: Iterable<SportGroupId>): SportGroupId[] {
  const present = new Set(groups);
  return SPORT_GROUP_IDS.filter((group) => present.has(group));
}

export function isKnownSportType(type: string | null | undefined): boolean {
  return normalizeType(type).length > 0;
}
