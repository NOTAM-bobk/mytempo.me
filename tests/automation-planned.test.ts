import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  AUTOMATION_TEMPLATES,
  createRuleFromTemplate,
  type AutomationRule,
} from "@/lib/automation";
import {
  PLANNED_CATCH_UP_MS,
  buildPlannedEvent,
  isMatchingPlannedEvent,
  isPlannedRule,
  plannedActivityDay,
  type PlannedRule,
} from "@/lib/automation-planned";
import {
  emptyAutomationState,
  parseAutomationState,
} from "@/lib/automation-store";
import type { SessionPayload } from "@/lib/session";

const intervalsGetMock = vi.fn();
const intervalsWriteMock = vi.fn();

vi.mock("@/lib/intervals/server", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/intervals/server")>();
  return {
    ...actual,
    intervalsGet: (...args: unknown[]) => intervalsGetMock(...args),
    intervalsWrite: (...args: unknown[]) => intervalsWriteMock(...args),
  };
});

import { runDuePlannedActivities } from "@/lib/automation-engine";
import { latestRepeatTime } from "@/lib/strava/automation";

function templateRule(id: string): PlannedRule {
  const template = AUTOMATION_TEMPLATES.find((item) => item.id === id);
  if (!template) throw new Error(`Missing template: ${id}`);
  const rule = createRuleFromTemplate(template, `rule-${id}`);
  if (!isPlannedRule(rule)) throw new Error(`Not a planned rule: ${id}`);
  return rule;
}

function plannedSession(): SessionPayload {
  return {
    v: 1,
    sid: "test-session-id-123456",
    apiKey: "intervals-key-123456",
    athleteId: "i12345",
    iat: 1_700_000_000,
    exp: 1_800_000_000,
  };
}

const RAW_EVENT = {
  id: "evt-1",
  start_date_local: "2026-12-22T07:00:00",
  category: "WORKOUT",
  type: "Run",
  name: "Tempo run",
  moving_time: 3000,
  icu_training_load: 70,
};

describe("planned activity helpers", () => {
  it("builds a workout input for a repeat rule", () => {
    const rule = templateRule("plan-tempo-run");
    const dueAt = new Date(2026, 11, 20, 18, 30, 0, 0).getTime();
    const day = plannedActivityDay(rule, dueAt);
    expect(day).toBe("2026-12-22");

    const built = buildPlannedEvent(rule, day);
    expect(built.ok).toBe(true);
    if (!built.ok) return;
    expect(built.input).toEqual({
      category: "WORKOUT",
      type: "Run",
      name: "Tempo run",
      description:
        "Warm up 15 min easy, then 25 min at tempo effort, cool down 10 min.",
      startDateLocal: "2026-12-22T07:00:00",
      endDateLocal: null,
      plannedTimeSeconds: 3000,
      plannedDistanceMeters: null,
      plannedLoad: 70,
    });
  });

  it("matches an existing workout with the same name and day", () => {
    const rule = templateRule("plan-tempo-run");
    const built = buildPlannedEvent(rule, "2026-12-22");
    if (!built.ok) throw new Error("Expected a valid plan");
    const existing = {
      id: "e1",
      startDateLocal: "2026-12-22T07:00:00",
      endDateLocal: null,
      category: "WORKOUT",
      type: "Run",
      name: "Tempo run",
      description: null,
      plannedTimeSeconds: 3000,
      plannedDistanceMeters: null,
      plannedLoad: 70,
    };
    expect(isMatchingPlannedEvent(existing, built.input)).toBe(true);
    expect(
      isMatchingPlannedEvent({ ...existing, name: "Easy run" }, built.input),
    ).toBe(false);
    expect(
      isMatchingPlannedEvent(
        { ...existing, category: "NOTE" },
        built.input,
      ),
    ).toBe(false);
    expect(
      isMatchingPlannedEvent(
        { ...existing, startDateLocal: "2026-12-23T07:00:00" },
        built.input,
      ),
    ).toBe(false);
  });
});

describe("runDuePlannedActivities", () => {
  beforeEach(() => {
    intervalsGetMock.mockReset();
    intervalsWriteMock.mockReset();
  });

  it("adds a planned workout when a repeat slot passes", async () => {
    const rule = templateRule("plan-tempo-run");
    const nowMs = new Date(2026, 11, 20, 19, 0, 0, 0).getTime();
    const dueAt = latestRepeatTime(rule.trigger, nowMs);
    expect(plannedActivityDay(rule, dueAt)).toBe("2026-12-22");

    intervalsGetMock.mockResolvedValue([]);
    intervalsWriteMock.mockResolvedValue(RAW_EVENT);

    const state = {
      ...emptyAutomationState(),
      plannedBaselines: { [rule.id]: dueAt - 60_000 },
    };
    const outcome = await runDuePlannedActivities({
      session: plannedSession(),
      rules: [rule],
      state,
      nowMs,
    });

    expect(outcome.errors).toEqual([]);
    expect(outcome.providerRejected).toBe(false);
    expect(intervalsGetMock).toHaveBeenCalledWith(
      "/athlete/i12345/events",
      "intervals-key-123456",
      expect.objectContaining({
        query: { oldest: "2026-12-22", newest: "2026-12-22" },
      }),
    );
    expect(intervalsWriteMock).toHaveBeenCalledWith(
      "POST",
      "/athlete/i12345/events",
      "intervals-key-123456",
      expect.objectContaining({
        query: { upsertOnUid: "false" },
        body: expect.objectContaining({
          category: "WORKOUT",
          type: "Run",
          name: "Tempo run",
          start_date_local: "2026-12-22T07:00:00",
          moving_time: 3000,
          icu_training_load: 70,
        }),
      }),
    );
    expect(outcome.created).toHaveLength(1);
    expect(outcome.created[0]).toMatchObject({
      id: `${rule.id}-${dueAt}`,
      ruleId: rule.id,
      name: "Tempo run",
      day: "2026-12-22",
      source: "server",
    });
    expect(outcome.state.plannedBaselines[rule.id]).toBe(nowMs);
    expect(outcome.state.plannedActivities).toHaveLength(1);
  });

  it("skips a day that already has a matching workout", async () => {
    const rule = templateRule("plan-tempo-run");
    const nowMs = new Date(2026, 11, 20, 19, 0, 0, 0).getTime();
    const dueAt = latestRepeatTime(rule.trigger, nowMs);
    intervalsGetMock.mockResolvedValue([RAW_EVENT]);

    const outcome = await runDuePlannedActivities({
      session: plannedSession(),
      rules: [rule],
      state: {
        ...emptyAutomationState(),
        plannedBaselines: { [rule.id]: dueAt - 60_000 },
      },
      nowMs,
    });

    expect(intervalsWriteMock).not.toHaveBeenCalled();
    expect(outcome.created).toEqual([]);
    expect(outcome.errors).toEqual([]);
    expect(outcome.state.plannedBaselines[rule.id]).toBe(nowMs);
  });

  it("waits for the next slot when a rule has no baseline or the slot is stale", async () => {
    const rule = templateRule("plan-tempo-run");
    const nowMs = new Date(2026, 11, 20, 19, 0, 0, 0).getTime();

    const fresh = await runDuePlannedActivities({
      session: plannedSession(),
      rules: [rule],
      state: emptyAutomationState(),
      nowMs,
    });
    expect(fresh.created).toEqual([]);
    expect(fresh.state.plannedBaselines[rule.id]).toBe(nowMs);
    expect(intervalsGetMock).not.toHaveBeenCalled();

    // Three days later the Sunday slot is more than 48 hours old.
    const staleNowMs = new Date(2026, 11, 23, 19, 0, 0, 0).getTime();
    const staleDueAt = latestRepeatTime(rule.trigger, staleNowMs);
    expect(staleNowMs - staleDueAt).toBeGreaterThan(PLANNED_CATCH_UP_MS);
    const stale = await runDuePlannedActivities({
      session: plannedSession(),
      rules: [rule],
      state: {
        ...emptyAutomationState(),
        plannedBaselines: { [rule.id]: staleDueAt - 60_000 },
      },
      nowMs: staleNowMs,
    });
    expect(stale.created).toEqual([]);
    expect(stale.state.plannedBaselines[rule.id]).toBe(staleNowMs);
    expect(intervalsGetMock).not.toHaveBeenCalled();
  });

  it("does nothing without an intervals.icu account", async () => {
    const rule = templateRule("plan-tempo-run");
    const outcome = await runDuePlannedActivities({
      session: { ...plannedSession(), demo: true },
      rules: [rule],
      state: emptyAutomationState(),
    });
    expect(outcome.created).toEqual([]);
    expect(intervalsGetMock).not.toHaveBeenCalled();
  });

  it("stores and parses planned state fields", () => {
    const record = {
      id: "rule-plan-1",
      ruleId: "rule-plan",
      ruleName: "Plan a weekly tempo run",
      name: "Tempo run",
      sport: "Run",
      day: "2026-12-22",
      startDateLocal: "2026-12-22T07:00:00",
      createdAt: "2026-12-20T19:00:00.000Z",
      source: "browser" as const,
    };
    const parsed = parseAutomationState({
      plannedBaselines: { "rule-plan": 123 },
      plannedActivities: [record, { bad: true }],
    });
    expect(parsed.plannedBaselines).toEqual({ "rule-plan": 123 });
    expect(parsed.plannedActivities).toEqual([record]);
    expect(parseAutomationState(null).plannedActivities).toEqual([]);
    expect(parseAutomationState(null).plannedBaselines).toEqual({});
  });

  it("keeps every planned template as a valid rule", () => {
    const planned = AUTOMATION_TEMPLATES.filter((template) =>
      Boolean(template.rule.actions.addPlanned),
    );
    expect(planned.length).toBeGreaterThanOrEqual(2);
    for (const template of planned) {
      const rule: AutomationRule = createRuleFromTemplate(
        template,
        `rule-${template.id}`,
      );
      expect(rule.actions.recap).toBe(false);
      expect(rule.instruction).toBe("");
      expect(isPlannedRule(rule)).toBe(true);
    }
  });
});
