import {
  activityTypeLabel,
  type AutomationRule,
  type AutomationTrigger,
} from "@/lib/automation";
import { addDays, dateKeyFromLocalDate, type DateKey } from "@/lib/date-keys";
import type { CalendarEventSummary } from "@/lib/intervals/types";
import { eventWriteSchema, type EventWriteInput } from "@/lib/planning";

/**
 * Planned-activity automations. A repeat rule can add a planned workout to
 * the intervals.icu calendar on its weekly or monthly slot, with no AI key.
 * The same pure helpers run in the background engine and in the open page.
 */

export type PlannedRule = AutomationRule & {
  trigger: Extract<AutomationTrigger, { type: "repeat" }>;
};

export type PlannedActivityRecord = {
  id: string;
  ruleId: string;
  ruleName: string;
  name: string;
  sport: string;
  day: DateKey;
  startDateLocal: string;
  createdAt: string;
  source: "server" | "browser";
};

/** Do not add a workout for a slot that passed more than two days ago. */
export const PLANNED_CATCH_UP_MS = 48 * 3_600_000;

export function isPlannedRule(rule: AutomationRule): rule is PlannedRule {
  return rule.trigger.type === "repeat" && rule.actions.addPlanned === true;
}

export function plannedRuleSportLabel(rule: PlannedRule): string {
  return activityTypeLabel(rule.actions.planSport);
}

/** The calendar day a due slot plans for: the slot day plus the day offset. */
export function plannedActivityDay(rule: PlannedRule, dueAtMs: number): DateKey {
  const dueDay = dateKeyFromLocalDate(new Date(dueAtMs));
  return addDays(dueDay, rule.actions.planDayOffset);
}

export function buildPlannedEvent(
  rule: PlannedRule,
  day: DateKey,
): { ok: true; input: EventWriteInput } | { ok: false; error: string } {
  const actions = rule.actions;
  const parsed = eventWriteSchema.safeParse({
    category: "WORKOUT",
    type: actions.planSport,
    name: actions.planName,
    description: actions.planDescription.length > 0 ? actions.planDescription : null,
    startDateLocal: `${day}T${actions.planTime}:00`,
    endDateLocal: null,
    plannedTimeSeconds:
      actions.planDurationMinutes > 0 ? actions.planDurationMinutes * 60 : null,
    plannedDistanceMeters:
      actions.planDistanceKm > 0
        ? Math.round(actions.planDistanceKm * 1000)
        : null,
    plannedLoad: actions.planLoad > 0 ? actions.planLoad : null,
  });
  if (!parsed.success) {
    return {
      ok: false,
      error:
        parsed.error.issues[0]?.message ?? "Check the planned activity details.",
    };
  }
  return { ok: true, input: parsed.data };
}

/** True when a calendar event on the target day already matches the plan. */
export function isMatchingPlannedEvent(
  event: CalendarEventSummary,
  input: EventWriteInput,
): boolean {
  if (event.category !== "WORKOUT") return false;
  const eventDay = event.startDateLocal?.slice(0, 10);
  const targetDay = input.startDateLocal.slice(0, 10);
  if (!eventDay || eventDay !== targetDay) return false;
  return (
    event.name.trim().toLowerCase() === input.name.trim().toLowerCase()
  );
}
