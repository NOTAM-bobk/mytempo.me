"use client";

import { useMemo, useState, type FormEvent } from "react";
import Link from "next/link";
import {
  Check,
  FlaskConical,
  Link2,
  LoaderCircle,
  Pencil,
  Plus,
  Sparkles,
  Tag,
  Trash2,
} from "lucide-react";
import { RuleEditor } from "@/components/automation/rule-editor";
import { Button, buttonClassName } from "@/components/ui/button";
import { InlineAlert } from "@/components/ui/inline-alert";
import { inputClassName } from "@/components/ui/secret-input";
import { useActivitiesRange } from "@/hooks/use-activities";
import { useAutomationRules } from "@/hooks/use-automation";
import { useTodayKey } from "@/hooks/use-today-key";
import { useUnitSystem } from "@/hooks/use-unit-system";
import { MascotBadge } from "@/components/ui/mascot";
import {
  AUTOMATION_TEMPLATES,
  WEEKDAY_SHORT,
  automationRuleSchema,
  createBlankRule,
  createRuleFromTemplate,
  createRuleId,
  formatRuleActions,
  formatRuleSports,
  formatTrigger,
  type AutomationActivity,
  type AutomationResult,
  type AutomationRule,
  type AutomationTemplate,
} from "@/lib/automation";
import { ApiClientError, apiJson } from "@/lib/api-client";
import { getActivityDateKey } from "@/lib/calendar";
import type { DateRange } from "@/lib/calendar";
import { addDays } from "@/lib/date-keys";
import type { ActivitySummary } from "@/lib/intervals/types";
import type { ProviderStatus } from "@/lib/providers";
import { SPORT_GROUPS, getSportGroup } from "@/lib/sports";
import { cn } from "@/lib/utils";

type TestState = {
  ruleId: string;
  activityId: string;
  pending: boolean;
  result: AutomationResult | null;
  error: string | null;
};

function cloneRule(rule: AutomationRule): AutomationRule {
  return {
    ...rule,
    trigger: { ...rule.trigger },
    sports: [...rule.sports],
    actions: { ...rule.actions },
  };
}

function toAutomationActivity(activity: ActivitySummary): AutomationActivity {
  return {
    id: activity.id,
    name: activity.name,
    type: activity.type,
    date: getActivityDateKey(activity) ?? "",
    startedAt: activity.startDateLocal,
    distanceMeters: activity.distanceMeters,
    movingTimeSeconds: activity.movingTimeSeconds,
    averageSpeedMps: activity.averageSpeedMps,
    averageHeartRate: activity.averageHeartRate,
    trainingLoad: activity.trainingLoad,
  };
}

function matchesRuleSport(rule: AutomationRule, activity: ActivitySummary) {
  if (rule.sports.length === 0) return true;
  const group = getSportGroup(activity.type);
  return (rule.sports as readonly string[]).includes(group);
}

export function AutomationView({ providers }: { providers: ProviderStatus }) {
  const todayKey = useTodayKey();
  const unitSystem = useUnitSystem();
  const { rules, saveRule, deleteRule, setRuleEnabled } = useAutomationRules();

  const [editing, setEditing] = useState<AutomationRule | null>(null);
  const [editorError, setEditorError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [testState, setTestState] = useState<TestState | null>(null);

  const range = useMemo<DateRange | null>(
    () => (todayKey ? { from: addDays(todayKey, -30), to: todayKey } : null),
    [todayKey],
  );
  const {
    data: recentActivities = [],
    isPending: activitiesPending,
    isError: activitiesError,
  } = useActivitiesRange(range);

  function candidatesFor(rule: AutomationRule): ActivitySummary[] {
    return recentActivities
      .filter((activity) => matchesRuleSport(rule, activity))
      .slice(0, 15);
  }

  function periodFor(rule: AutomationRule): {
    days: number;
    from: string;
    to: string;
  } | null {
    if (rule.trigger.type !== "repeat" || !todayKey) return null;
    const days = rule.trigger.frequency === "monthly" ? 30 : 7;
    return { days, from: addDays(todayKey, -(days - 1)), to: todayKey };
  }

  function periodActivitiesFor(rule: AutomationRule): ActivitySummary[] {
    const period = periodFor(rule);
    if (!period) return [];
    return recentActivities
      .filter((activity) => {
        if (!matchesRuleSport(rule, activity)) return false;
        const day = getActivityDateKey(activity);
        return day !== null && day >= period.from && day <= period.to;
      })
      .sort((a, b) =>
        (b.startDateLocal ?? b.startDate ?? "").localeCompare(
          a.startDateLocal ?? a.startDate ?? "",
        ),
      )
      .slice(0, 60);
  }

  function emptyCandidateMessage(rule: AutomationRule): string {
    if (rule.sports.length === 0) {
      return "No recent activities in the last 30 days. Sync or upload an activity to test this rule.";
    }
    const sports = rule.sports
      .map((sport) => SPORT_GROUPS[sport].label.toLowerCase())
      .join(" or ");
    return `No matching ${sports} activities in the last 30 days. Sync or upload one to test this rule.`;
  }

  function announce(message: string) {
    setStatusMessage(message);
  }

  function startCreate() {
    setEditorError(null);
    setEditing(createBlankRule(createRuleId()));
  }

  function startEdit(rule: AutomationRule) {
    setEditorError(null);
    setStatusMessage(null);
    setEditing(cloneRule(rule));
  }

  function startTemplate(template: AutomationTemplate) {
    setEditorError(null);
    setStatusMessage(null);
    setTestState(null);
    setEditing(createRuleFromTemplate(template, createRuleId()));
    window.setTimeout(() => {
      document
        .getElementById("automation-editor")
        ?.scrollIntoView({ behavior: "smooth", block: "start" });
      document.getElementById("rule-name")?.focus({ preventScroll: true });
    }, 0);
  }

  function handleSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editing) return;
    const parsed = automationRuleSchema.safeParse(editing);
    if (!parsed.success) {
      setEditorError(
        parsed.error.issues[0]?.message ?? "Check the rule and try again.",
      );
      return;
    }
    const saved = parsed.data as AutomationRule;
    saveRule(saved);
    setEditing(null);
    setEditorError(null);
    announce(`Saved rule “${saved.name}”.`);
  }

  function handleDelete(rule: AutomationRule) {
    deleteRule(rule.id);
    if (testState?.ruleId === rule.id) setTestState(null);
    if (editing?.id === rule.id) setEditing(null);
    announce(`Deleted rule “${rule.name}”.`);
  }

  function handleToggle(rule: AutomationRule) {
    setRuleEnabled(rule.id, !rule.enabled);
    announce(
      !rule.enabled
        ? `Rule “${rule.name}” is on.`
        : `Rule “${rule.name}” is off.`,
    );
  }

  function openTest(rule: AutomationRule) {
    if (testState?.ruleId === rule.id) {
      setTestState(null);
      return;
    }
    setTestState({
      ruleId: rule.id,
      activityId: "",
      pending: false,
      result: null,
      error: null,
    });
  }

  async function runTest(rule: AutomationRule) {
    if (!testState || testState.pending) return;
    const savedRule = {
      id: rule.id,
      name: rule.name,
      trigger: rule.trigger,
      sports: rule.sports,
      actions: rule.actions,
      instruction: rule.instruction,
      enabled: rule.enabled,
    };
    let payload: Record<string, unknown>;
    if (rule.trigger.type === "repeat") {
      const period = periodFor(rule);
      const periodActivities = periodActivitiesFor(rule);
      if (!period || periodActivities.length === 0) {
        setTestState({
          ...testState,
          pending: false,
          result: null,
          error:
            "No matching activities in this period. Upload an activity or edit the rule, then test again.",
        });
        return;
      }
      payload = {
        rule: savedRule,
        activities: periodActivities.map(toAutomationActivity),
        periodStart: period.from,
        periodEnd: period.to,
        units: unitSystem,
      };
    } else {
      const candidates = candidatesFor(rule);
      const selectedId = testState.activityId || candidates[0]?.id;
      const activity = candidates.find((item) => item.id === selectedId);
      if (!activity) {
        setTestState({
          ...testState,
          pending: false,
          result: null,
          error: "Choose an activity to test this rule.",
        });
        return;
      }
      payload = {
        rule: savedRule,
        activity: toAutomationActivity(activity),
        units: unitSystem,
      };
    }
    setTestState({ ...testState, pending: true, error: null, result: null });
    try {
      const data = await apiJson<{ result: AutomationResult }>(
        "/api/ai/automation",
        {
          method: "POST",
          body: JSON.stringify(payload),
        },
      );
      setTestState((current) =>
        current && current.ruleId === rule.id
          ? { ...current, pending: false, result: data.result, error: null }
          : current,
      );
    } catch (error) {
      setTestState((current) =>
        current && current.ruleId === rule.id
          ? {
              ...current,
              pending: false,
              error:
                error instanceof ApiClientError
                  ? error.message
                  : "The AI preview failed. Try again.",
            }
          : current,
      );
    }
  }

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <div className="min-w-0">
            <h1 className="display-title text-[1.55rem] leading-tight text-on-surface sm:text-[1.85rem]">
              Automation
            </h1>
            <p className="mt-1 text-sm leading-relaxed text-muted">
              Rules that test with AI before anything changes.
            </p>
          </div>
          <MascotBadge pose="plan" size={48} className="hidden sm:inline-grid" />
        </div>
        <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          disabled
          aria-disabled="true"
          title="Strava sync is not available yet"
          className={buttonClassName({
            variant: "outline",
            size: "md",
            className: "cursor-not-allowed opacity-50 grayscale",
          })}
        >
          <Link2 aria-hidden="true" className="size-4" strokeWidth={1.9} />
          Connect with Strava
          <span className="rounded-full bg-surface-muted px-1.5 py-0.5 text-[0.6rem] font-semibold uppercase tracking-wide text-muted">
            Soon
          </span>
        </button>
        <Button size="md" onClick={startCreate} disabled={editing !== null}>
          <Plus aria-hidden="true" className="size-4" strokeWidth={1.9} />
          New rule
        </Button>
        </div>
      </header>

      <InlineAlert tone="info">
        <span>
          Rules are saved in this browser. AI test shows what a rule would
          write; rules do not change activities in intervals.icu yet.
        </span>
      </InlineAlert>

      {statusMessage ? (
        <p
          role="status"
          className="flex items-center gap-2 rounded-lg border border-[color-mix(in_oklab,var(--data)_30%,transparent)] bg-surface px-3.5 py-2.5 text-sm text-on-surface"
        >
          <Check
            aria-hidden="true"
            className="size-4 shrink-0 text-secondary"
            strokeWidth={2}
          />
          {statusMessage}
        </p>
      ) : null}

      {!providers.ai ? (
        <InlineAlert tone="info">
          <span>
            AI automation needs an AI key. Add one in Settings to test rules
            with AI.{" "}
            <Link
              href="/settings"
              className="font-medium text-on-surface underline decoration-outline-strong underline-offset-2 hover:decoration-primary"
            >
              Open Settings
            </Link>
          </span>
        </InlineAlert>
      ) : null}

      {editing ? (
        <RuleEditor
          editing={editing}
          isExisting={rules.some((rule) => rule.id === editing.id)}
          error={editorError}
          onChange={(next) => {
            setEditing(next);
            if (editorError) setEditorError(null);
          }}
          onClose={() => {
            setEditing(null);
            setEditorError(null);
          }}
          onSave={handleSave}
        />
      ) : null}

      <section aria-labelledby="automation-rules-heading" className="space-y-3">
        <div className="flex items-baseline justify-between gap-3">
          <h2
            id="automation-rules-heading"
            className="display-title text-[1.35rem] text-on-surface"
          >
            Your rules
          </h2>
          <span className="tnum text-xs font-medium text-muted">
            {rules.length} {rules.length === 1 ? "rule" : "rules"}
          </span>
        </div>

        {rules.length === 0 ? (
          <div className="rounded-xl border border-dashed border-outline-strong bg-surface px-5 py-8 text-center shadow-panel">
            <MascotBadge pose="plan" size={56} className="mx-auto" />
            <h3 className="display-title mt-3 text-[1.15rem] text-on-surface">
              No automation rules yet
            </h3>
            <p className="mx-auto mt-1 max-w-md text-sm leading-relaxed text-muted">
              Start from an example below or create your own rule. Test it with
              AI to preview the result.
            </p>
            <div className="mt-4 flex flex-wrap justify-center gap-2">
              <Button size="sm" onClick={startCreate}>
                <Plus aria-hidden="true" className="size-3.5" />
                New rule
              </Button>
            </div>
          </div>
        ) : (
          <ul className="space-y-3">
            {rules.map((rule) => {
              const isTesting = testState?.ruleId === rule.id;
              const isRepeat = rule.trigger.type === "repeat";
              const candidates = candidatesFor(rule);
              const selectedId = testState?.activityId || candidates[0]?.id || "";
              const selectedActivity = candidates.find(
                (activity) => activity.id === selectedId,
              );
              const period = isRepeat ? periodFor(rule) : null;
              const periodActivities = isRepeat
                ? periodActivitiesFor(rule)
                : [];
              const noTestTarget = isRepeat
                ? periodActivities.length === 0
                : candidates.length === 0;
              const actionLines = formatRuleActions(rule);
              return (
                <li
                  key={rule.id}
                  className="rounded-xl border border-outline bg-surface p-4 shadow-panel sm:p-5"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3
                          className={cn(
                            "text-[0.98rem] font-semibold",
                            rule.enabled ? "text-on-surface" : "text-muted",
                          )}
                        >
                          {rule.name}
                        </h3>
                        <span
                          className={cn(
                            "rounded-full px-2 py-0.5 text-[0.65rem] font-semibold uppercase tracking-wide",
                            rule.enabled
                              ? "bg-secondary-container/60 text-on-secondary-container"
                              : "bg-surface-container text-muted",
                          )}
                        >
                          {rule.enabled ? "On" : "Off"}
                        </span>
                      </div>
                      <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[0.72rem] text-muted">
                        <span className="rounded-md border border-outline bg-surface-muted/60 px-1.5 py-0.5 font-medium text-on-surface">
                          {formatTrigger(rule.trigger)}
                        </span>
                        <span className="rounded-md border border-outline bg-surface-muted/60 px-1.5 py-0.5 font-medium text-on-surface">
                          {formatRuleSports(rule.sports)}
                        </span>
                      </div>
                    </div>

                    <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        role="switch"
                        aria-checked={rule.enabled}
                        aria-label={`Turn ${rule.name} ${rule.enabled ? "off" : "on"}`}
                        title={rule.enabled ? "Turn off" : "Turn on"}
                        onClick={() => handleToggle(rule)}
                        className={cn(
                          "relative h-6 w-11 rounded-full border transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary",
                          rule.enabled
                            ? "border-primary bg-primary"
                            : "border-outline-strong bg-surface-muted",
                        )}
                      >
                        <span
                          aria-hidden="true"
                          className={cn(
                            "absolute top-1/2 size-4 -translate-y-1/2 rounded-full transition-transform",
                            rule.enabled
                              ? "right-1 bg-on-primary"
                              : "left-1 bg-outline-strong",
                          )}
                        />
                      </button>
                      <button
                        type="button"
                        onClick={() => openTest(rule)}
                        aria-expanded={isTesting}
                        className={buttonClassName({
                          variant: "outline",
                          size: "sm",
                        })}
                      >
                        <FlaskConical
                          aria-hidden="true"
                          className="size-3.5"
                          strokeWidth={1.8}
                        />
                        Test
                      </button>
                      <button
                        type="button"
                        onClick={() => startEdit(rule)}
                        aria-label={`Edit ${rule.name}`}
                        title="Edit rule"
                        className={buttonClassName({
                          variant: "ghost",
                          size: "icon",
                          className: "size-8",
                        })}
                      >
                        <Pencil aria-hidden="true" className="size-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(rule)}
                        aria-label={`Delete ${rule.name}`}
                        title="Delete rule"
                        className={buttonClassName({
                          variant: "ghost",
                          size: "icon",
                          className: "size-8 hover:text-error",
                        })}
                      >
                        <Trash2 aria-hidden="true" className="size-3.5" />
                      </button>
                    </div>
                  </div>

                  {actionLines.length > 0 ? (
                    <ul className="mt-3 flex flex-wrap gap-1.5">
                      {actionLines.map((line) => (
                        <li
                          key={line}
                          className="inline-flex items-center gap-1 rounded-full border border-[color-mix(in_oklab,var(--primary)_30%,transparent)] bg-primary-container/25 px-2.5 py-1 text-[0.7rem] font-medium text-on-surface"
                        >
                          {line.startsWith("Add tag") ? (
                            <Tag aria-hidden="true" className="size-3 text-primary" />
                          ) : (
                            <Sparkles
                              aria-hidden="true"
                              className="size-3 text-primary"
                            />
                          )}
                          {line}
                        </li>
                      ))}
                    </ul>
                  ) : null}

                  <p className="mt-3 text-sm leading-relaxed text-muted">
                    “{rule.instruction}”
                  </p>

                  {isTesting && testState ? (
                    <div className="mt-4 rounded-lg border border-outline bg-surface-muted/40 p-4">
                      <div className="flex flex-wrap items-end gap-3">
                        <div className="min-w-0 flex-1 sm:max-w-md">
                          {isRepeat ? (
                            <>
                              <p className="text-xs font-medium text-muted">
                                Test period
                              </p>
                              {activitiesPending ? (
                                <p className="mt-2 flex items-center gap-2 text-sm text-muted">
                                  <LoaderCircle
                                    aria-hidden="true"
                                    className="size-3.5 animate-spin"
                                  />
                                  Loading activities...
                                </p>
                              ) : activitiesError ? (
                                <p className="mt-2 text-sm text-error">
                                  Could not load recent activities.
                                </p>
                              ) : (
                                <>
                                  <p className="mt-1.5 text-sm text-on-surface">
                                    Last {period?.days ?? 7} days
                                    {period
                                      ? ` (${period.from} to ${period.to})`
                                      : ""}
                                  </p>
                                  <p className="mt-1 text-xs text-muted">
                                    {periodActivities.length > 0
                                      ? `${periodActivities.length} matching ${
                                          periodActivities.length === 1
                                            ? "activity"
                                            : "activities"
                                        } will be summarized.`
                                      : "No matching activities in this period."}
                                  </p>
                                </>
                              )}
                            </>
                          ) : (
                            <>
                              <label
                                htmlFor={`test-activity-${rule.id}`}
                                className="text-xs font-medium text-muted"
                              >
                                Test activity (last 30 days)
                              </label>
                              {activitiesPending ? (
                                <p className="mt-2 flex items-center gap-2 text-sm text-muted">
                                  <LoaderCircle
                                    aria-hidden="true"
                                    className="size-3.5 animate-spin"
                                  />
                                  Loading activities...
                                </p>
                              ) : activitiesError ? (
                                <p className="mt-2 text-sm text-error">
                                  Could not load recent activities.
                                </p>
                              ) : candidates.length === 0 ? (
                                <p className="mt-2 text-sm text-muted">
                                  {emptyCandidateMessage(rule)}
                                </p>
                              ) : (
                                <select
                                  id={`test-activity-${rule.id}`}
                                  value={selectedId}
                                  onChange={(event) =>
                                    setTestState({
                                      ...testState,
                                      activityId: event.target.value,
                                      result: null,
                                      error: null,
                                    })
                                  }
                                  className={inputClassName(false, "mt-1.5")}
                                >
                                  {candidates.map((activity) => (
                                    <option key={activity.id} value={activity.id}>
                                      {activity.name}
                                      {getActivityDateKey(activity)
                                        ? ` · ${getActivityDateKey(activity)}`
                                        : ""}
                                    </option>
                                  ))}
                                </select>
                              )}
                            </>
                          )}
                        </div>
                        <Button
                          size="sm"
                          onClick={() => void runTest(rule)}
                          disabled={
                            testState.pending ||
                            noTestTarget ||
                            !providers.ai
                          }
                        >
                          {testState.pending ? (
                            <LoaderCircle
                              aria-hidden="true"
                              className="size-3.5 animate-spin"
                            />
                          ) : (
                            <Sparkles
                              aria-hidden="true"
                              className="size-3.5"
                              strokeWidth={1.8}
                            />
                          )}
                          {testState.pending ? "Testing..." : "Run test"}
                        </Button>
                      </div>

                      {testState.error ? (
                        <InlineAlert tone="error" className="mt-3">
                          {testState.error}
                        </InlineAlert>
                      ) : null}

                      {testState.result ? (
                        <div
                          aria-live="polite"
                          className="mt-4 space-y-2.5 border-t border-outline pt-3.5"
                        >
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="text-xs font-semibold uppercase tracking-wide text-muted">
                              AI preview
                            </p>
                            {testState.result.demo ? (
                              <span className="rounded-full bg-surface-container px-2 py-0.5 text-[0.65rem] font-medium text-muted">
                                Demo sample output
                              </span>
                            ) : null}
                          </div>
                          {isRepeat ? (
                            <p className="text-xs text-muted">
                              Test period:{" "}
                              <span className="font-medium text-on-surface">
                                {period
                                  ? `${period.from} to ${period.to}`
                                  : "last 7 days"}
                              </span>
                              {periodActivities.length > 0
                                ? ` · ${periodActivities.length} ${
                                    periodActivities.length === 1
                                      ? "activity"
                                      : "activities"
                                  }`
                                : ""}
                            </p>
                          ) : selectedActivity ? (
                            <p className="text-xs text-muted">
                              Original name:{" "}
                              <span className="font-medium text-on-surface">
                                {selectedActivity.name}
                              </span>
                            </p>
                          ) : null}
                          {testState.result.name ? (
                            <div className="rounded-lg border border-outline bg-surface px-3.5 py-2.5">
                              <p className="text-[0.68rem] font-medium text-muted">
                                Suggested name
                              </p>
                              <p className="mt-1 text-sm font-semibold text-on-surface">
                                {testState.result.name}
                              </p>
                            </div>
                          ) : null}
                          {testState.result.description ? (
                            <div className="rounded-lg border border-outline bg-surface px-3.5 py-2.5">
                              <p className="text-[0.68rem] font-medium text-muted">
                                Suggested description
                              </p>
                              <p className="mt-1 whitespace-pre-line text-sm leading-relaxed text-on-surface">
                                {testState.result.description}
                              </p>
                            </div>
                          ) : null}
                          {testState.result.tag ? (
                            <div className="rounded-lg border border-outline bg-surface px-3.5 py-2.5">
                              <p className="text-[0.68rem] font-medium text-muted">
                                Tag
                              </p>
                              <p className="mt-1 inline-flex items-center gap-1.5 text-sm font-semibold text-on-surface">
                                <Tag
                                  aria-hidden="true"
                                  className="size-3.5 text-primary"
                                />
                                {testState.result.tag}
                              </p>
                            </div>
                          ) : null}
                          {testState.result.recap ? (
                            <div className="rounded-lg border border-outline bg-surface px-3.5 py-2.5">
                              <p className="text-[0.68rem] font-medium text-muted">
                                Suggested recap
                              </p>
                              <p className="mt-1 whitespace-pre-line text-sm leading-relaxed text-on-surface">
                                {testState.result.recap}
                              </p>
                            </div>
                          ) : null}
                          <p className="text-xs leading-relaxed text-muted">
                            Preview only. Rules do not change activities in
                            intervals.icu yet.
                          </p>
                        </div>
                      ) : null}
                    </div>
                  ) : null}
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section aria-labelledby="automation-examples-heading" className="space-y-3">
        <div>
          <h2
            id="automation-examples-heading"
            className="display-title text-[1.35rem] text-on-surface"
          >
            Examples
          </h2>
          <p className="mt-1 text-sm text-muted">
            Use an example, then change the trigger, sport, actions, or
            instruction.
          </p>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          {AUTOMATION_TEMPLATES.map((template) => (
            <article
              key={template.id}
              className="flex flex-col rounded-xl border border-outline bg-surface p-4 shadow-panel"
            >
              <div className="flex items-center gap-2">
                <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-primary-container/40 text-primary">
                  <Sparkles
                    aria-hidden="true"
                    className="size-4"
                    strokeWidth={1.8}
                  />
                </span>
                <h3 className="text-sm font-semibold text-on-surface">
                  {template.title}
                </h3>
              </div>
              <p className="mt-2 text-sm leading-relaxed text-muted">
                {template.description}
              </p>
              <p className="mt-3 rounded-lg bg-surface-muted/60 px-3 py-2 text-xs leading-relaxed text-on-surface">
                <span className="font-semibold">Example: </span>
                “{template.example}”
              </p>
              <div className="mt-3 flex flex-wrap items-center gap-1.5 text-[0.7rem] text-muted">
                <span className="rounded-md border border-outline px-1.5 py-0.5 font-medium text-on-surface">
                  {formatTrigger(template.rule.trigger)}
                </span>
                {template.rule.trigger.type === "repeat"
                  ? WEEKDAY_SHORT[template.rule.trigger.weekday]
                  : formatRuleSports(template.rule.sports)}
              </div>
              <div className="mt-4 pt-1">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => startTemplate(template)}
                >
                  Use example
                </Button>
              </div>
            </article>
          ))}
        </div>
      </section>
    </div>
  );
}
