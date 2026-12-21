"use client";

import { useSyncExternalStore } from "react";
import {
  getPlannedAutomationServerSnapshot,
  getPlannedAutomationSnapshot,
  subscribePlannedAutomation,
  type PlannedAutomationState,
} from "@/lib/automation-client";

/** Planned-activity automation state stored in this browser. */
export function usePlannedAutomationState(): PlannedAutomationState {
  return useSyncExternalStore(
    subscribePlannedAutomation,
    getPlannedAutomationSnapshot,
    getPlannedAutomationServerSnapshot,
  );
}
