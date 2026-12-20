"use client";

import { usePreferences } from "@/components/providers/preferences-provider";
import { useAthleteProfile } from "@/hooks/use-athlete";
import { resolveUnitSystem, type UnitSystem } from "@/lib/units";

/** Stored choice wins; otherwise follow the athlete's intervals.icu profile. */
export function useUnitSystem(intervalsConnected = true): UnitSystem {
  const { preferences } = usePreferences();
  const { data: athlete } = useAthleteProfile(intervalsConnected);

  return resolveUnitSystem(preferences.units, athlete ?? null);
}
