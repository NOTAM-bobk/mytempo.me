"use client";

import { useEffect } from "react";
import { useAutomationRules } from "@/hooks/use-automation";
import { useStravaActivities } from "@/hooks/use-strava";
import { useUnitSystem } from "@/hooks/use-unit-system";
import { ruleHasWritableActions } from "@/lib/strava/automation";
import {
  ensureStravaCheckBaseline,
  ensureStravaRuleActivations,
  runDueStravaRecaps,
  runStravaAutomations,
} from "@/lib/strava/automation-client";

/** How often an open, visible tab checks Strava again. */
const VISIBLE_RECHECK_MS = 5 * 60_000;

/**
 * Runs Strava activity rules and due recaps from any app page. Checks happen
 * when the app opens, when the tab becomes visible again, when the device
 * comes back online, and every few minutes while the tab stays visible. The
 * runner throttles itself, so frequent triggers do not scan Strava over and
 * over.
 */
export function StravaAutomationWatcher({
  athleteId,
  connectedAt,
  intervalsConnected,
  aiAvailable,
}: {
  athleteId: string;
  connectedAt: number | null;
  intervalsConnected: boolean;
  aiAvailable: boolean;
}) {
  const { rules } = useAutomationRules();
  const units = useUnitSystem(intervalsConnected);
  const stravaActivitiesQuery = useStravaActivities(true, 45);
  const stravaActivities = stravaActivitiesQuery.data;

  const hasEnabledRecapRule = rules.some(
    (rule) =>
      rule.enabled && rule.trigger.type === "repeat" && rule.actions.recap,
  );

  useEffect(() => {
    const activeRuleIds = rules
      .filter(
        (rule) =>
          rule.enabled &&
          rule.trigger.type === "activity" &&
          ruleHasWritableActions(rule.actions),
      )
      .map((rule) => rule.id);
    if (activeRuleIds.length === 0) return;

    ensureStravaCheckBaseline(athleteId, connectedAt);
    ensureStravaRuleActivations(athleteId, activeRuleIds);

    const run = () => {
      void runStravaAutomations({
        athleteId,
        connectedAt,
        rules,
        units,
        manual: false,
      });
    };
    run();

    const onVisibility = () => {
      if (document.visibilityState === "visible") run();
    };
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("online", run);
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") run();
    }, VISIBLE_RECHECK_MS);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("online", run);
      window.clearInterval(timer);
    };
  }, [athleteId, connectedAt, rules, units]);

  useEffect(() => {
    if (!aiAvailable || !stravaActivities || !hasEnabledRecapRule) return;
    void runDueStravaRecaps({
      athleteId,
      rules,
      activities: stravaActivities,
      units,
    });
  }, [
    aiAvailable,
    athleteId,
    stravaActivities,
    hasEnabledRecapRule,
    rules,
    units,
  ]);

  return null;
}
