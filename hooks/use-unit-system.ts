"use client";

import { usePreferences } from "@/components/providers/preferences-provider";
import { useAthleteProfile } from "@/hooks/use-athlete";
import { resolveUnitSystem, type UnitSystem } from "@/lib/units";

/** Stored choice wins; otherwise follow the athlete's intervals.icu profile. */
export function useUnitSystem(): UnitSystem {
  const { preferences } = usePreferences();
  const { data: athlete } = useAthleteProfile();

  return resolveUnitSystem(preferences.units, athlete ?? null);
}
