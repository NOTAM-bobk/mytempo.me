"use client";

import { useCallback, useState, useSyncExternalStore } from "react";
import { useAutomationRules } from "@/hooks/use-automation";
import { useUnitSystem } from "@/hooks/use-unit-system";
import {
  getStravaAutomationServerSnapshot,
  getStravaAutomationStoreSnapshot,
  runStravaAutomations,
  subscribeStravaAutomation,
  type StravaAutomationState,
  type StravaRunOutcome,
} from "@/lib/strava/automation-client";

/** Stored Strava automation state for one athlete, or null before hydration. */
export function useStravaAutomationState(
  athleteId: string | null,
): StravaAutomationState | null {
  const store = useSyncExternalStore(
    subscribeStravaAutomation,
    getStravaAutomationStoreSnapshot,
    getStravaAutomationServerSnapshot,
  );
  if (!athleteId || !store) return null;
  return store.athletes[athleteId] ?? null;
}

/** Manual and automatic Strava automation checks for the current rules. */
export function useStravaAutomationRunner(input: {
  athleteId: string | null;
  connectedAt: number | null;
  intervalsConnected: boolean;
}) {
  const { athleteId, connectedAt, intervalsConnected } = input;
  const { rules } = useAutomationRules();
  const units = useUnitSystem(intervalsConnected);
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const check = useCallback(
    async (manual: boolean): Promise<StravaRunOutcome | null> => {
      if (!athleteId) return null;
      if (manual) {
        setChecking(true);
        setError(null);
      }
      const outcome = await runStravaAutomations({
        athleteId,
        connectedAt,
        rules,
        units,
        manual,
      });
      if (manual) {
        setChecking(false);
        setError(outcome.ok ? null : outcome.error);
      }
      return outcome;
    },
    [athleteId, connectedAt, rules, units],
  );

  return {
    rules,
    units,
    check,
    checking,
    error,
    clearError: () => setError(null),
  };
}
