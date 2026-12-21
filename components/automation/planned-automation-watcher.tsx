"use client";

import { useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useAutomationRules } from "@/hooks/use-automation";
import {
  ensurePlannedBaselines,
  runBrowserPlannedAutomations,
} from "@/lib/automation-client";

/** How often an open, visible tab checks for due planned workouts. */
const VISIBLE_RECHECK_MS = 5 * 60_000;

/**
 * Adds planned workouts for due repeat rules from any app page when the
 * intervals.icu account is connected. Runs when the app opens, when the tab
 * becomes visible again, when the device comes back online, and every few
 * minutes while the tab stays visible. New calendar events refresh the
 * calendar queries so the workout shows up without a reload.
 */
export function PlannedAutomationWatcher({
  intervalsConnected,
}: {
  intervalsConnected: boolean;
}) {
  const { rules } = useAutomationRules();
  const queryClient = useQueryClient();
  const plannedRuleKey = rules
    .filter(
      (rule) =>
        rule.enabled && rule.trigger.type === "repeat" && rule.actions.addPlanned,
    )
    .map((rule) => rule.id)
    .sort()
    .join(",");

  useEffect(() => {
    if (!intervalsConnected || plannedRuleKey.length === 0) return;
    ensurePlannedBaselines(plannedRuleKey.split(","));
    const run = () => {
      void runBrowserPlannedAutomations({ rules }).then((outcome) => {
        if (outcome.created.length > 0) {
          void queryClient.invalidateQueries({ queryKey: ["calendar"] });
        }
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
  }, [intervalsConnected, plannedRuleKey, rules, queryClient]);

  return null;
}
