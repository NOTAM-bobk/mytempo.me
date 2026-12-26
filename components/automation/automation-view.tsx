"use client";

import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
} from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import {
  AlertCircle,
  Bookmark,
  CalendarPlus,
  Check,
  CheckCircle2,
  CircleSlash,
  FlaskConical,
  Footprints,
  History,
  Link2,
  LoaderCircle,
  Pencil,
  Plus,
  RefreshCw,
  Sparkles,
  Tag,
  Trash2,
  Unlink,
  Workflow,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import {
  RuleEditor,
  type RuleEditorGearState,
} from "@/components/automation/rule-editor";
import { Button, buttonClassName } from "@/components/ui/button";
import { InlineAlert } from "@/components/ui/inline-alert";
import { ScrollEdgeMask } from "@/components/ui/scroll-edge-mask";
import { inputClassName } from "@/components/ui/secret-input";
import { useScrollEdges } from "@/hooks/use-scroll-edges";
import { useActivitiesRange } from "@/hooks/use-activities";
import { useAutomationRules } from "@/hooks/use-automation";
import { useAutomationServer } from "@/hooks/use-automation-server";
import { usePlannedAutomationState } from "@/hooks/use-planned-automation";
import {
  useStravaActivities,
  useStravaGear,
} from "@/hooks/use-strava";
import { useStravaAutomationRunner, useStravaAutomationState } from "@/hooks/use-strava-automation";
import { useTodayKey } from "@/hooks/use-today-key";
import { MascotBadge } from "@/components/ui/mascot";
import {
  AUTOMATION_TEMPLATES,
  WEEKDAY_SHORT,
  automationRuleSchema,
  createBlankRule,
  createRuleFromTemplate,
  createRuleId,
  activityTypeLabel,
  defaultAutomationActions,
  formatRuleActions,
  formatRuleOutputs,
  formatRuleSports,
  formatTrigger,
  hasAiActions,
  type AutomationActivity,
  type AutomationResult,
  type AutomationRule,
  type AutomationTemplate,
} from "@/lib/automation";
import { ApiClientError, apiJson } from "@/lib/api-client";
import { ensurePlannedBaselines } from "@/lib/automation-client";
import { getActivityDateKey, type DateRange } from "@/lib/calendar";
import { addDays } from "@/lib/date-keys";
import type { ActivitySummary } from "@/lib/intervals/types";
import type { ProviderStatus } from "@/lib/providers";
import { SPORT_GROUPS, getSportGroup } from "@/lib/sports";
import {
  ruleHasWritableActions,
  stravaActivityToAutomationActivity,
  type StravaAutomationActivityResult,
} from "@/lib/strava/automation";
import {
  ensureRecapBaselines,
  ensureStravaCheckBaseline,
  ensureStravaRuleActivations,
  stravaActivityLocalDate,
} from "@/lib/strava/automation-client";
import { cn } from "@/lib/utils";

type AutomationTab = "rules" | "runs" | "saved" | "examples";

const AUTOMATION_TABS: readonly {
  id: AutomationTab;
  label: string;
  icon: LucideIcon;
}[] = [
  { id: "rules", label: "Rules", icon: Workflow },
  { id: "runs", label: "Runs", icon: History },
  { id: "saved", label: "Saved", icon: Bookmark },
  { id: "examples", label: "Examples", icon: Sparkles },
];

type TestState = {
  ruleId: string;
  activityId: string;
  pending: boolean;
  result: AutomationResult | null;
  error: string | null;
};

type AutomationCandidate = {
  id: string;
  name: string;
  type: string | null;
  date: string | null;
  sortKey: string;
  activity: AutomationActivity;
};

function cloneRule(rule: AutomationRule): AutomationRule {
  return {
    ...rule,
    trigger: { ...rule.trigger },
    sports: [...rule.sports],
    actions: { ...rule.actions },
    outputs: rule.outputs ? { ...rule.outputs } : undefined,
  };
}

function candidateFromIntervals(activity: ActivitySummary): AutomationCandidate {
  const date = getActivityDateKey(activity);
  return {
    id: activity.id,
    name: activity.name,
    type: activity.type,
    date,
    sortKey: activity.startDateLocal ?? activity.startDate ?? "",
    activity: {
      id: activity.id,
      name: activity.name,
      type: activity.type,
      date: date ?? "",
      startedAt: activity.startDateLocal,
      distanceMeters: activity.distanceMeters,
      movingTimeSeconds: activity.movingTimeSeconds,
      averageSpeedMps: activity.averageSpeedMps,
      averageHeartRate: activity.averageHeartRate,
      trainingLoad: activity.trainingLoad,
    },
  };
}

function matchesRuleSport(rule: AutomationRule, type: string | null) {
  if (rule.sports.length === 0) return true;
  return (rule.sports as readonly string[]).includes(getSportGroup(type));
}

function formatRunTime(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  return new Intl.DateTimeFormat(undefined, {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

function truncateText(value: string, maxLength: number): string {
  return value.length > maxLength
    ? `${value.slice(0, maxLength - 1).trimEnd()}…`
    : value;
}

/** What to fix when Strava uploads will not trigger runs right away. */
function stravaWebhookHint(reason: string | null): string {
  switch (reason) {
    case "no_verify_token":
      return "New Strava uploads will not run right away yet. Add STRAVA_WEBHOOK_VERIFY_TOKEN (8 or more characters) to your hosting settings, save a rule, then reload.";
    case "other_subscription":
      return "New Strava uploads will not run right away because another host holds this Strava app's push subscription. Remove it in your Strava API app, then save a rule.";
    case "no_https_callback":
    case "strava_not_configured":
      return "New Strava uploads need this app on a public HTTPS host with Strava keys set.";
    case "not_subscribed":
    case "list_failed":
    case "create_failed":
      return "Strava has not accepted the push subscription yet. It tries again when you save a rule, then new uploads run right away.";
    default:
      return "New Strava uploads will not run right away yet. Check your hosting settings, then save a rule.";
  }
}

const STATUS_LABELS: Record<StravaAutomationActivityResult["status"], string> = {
  updated: "Updated",
  skipped: "No changes",
  failed: "Failed",
};

function resultAppliedLines(result: StravaAutomationActivityResult): string[] {
  const lines: string[] = [];
  if (result.applied.name) lines.push(`Renamed to “${result.applied.name}”`);
  if (result.applied.description !== undefined) {
    lines.push(`Description: “${truncateText(result.applied.description, 160)}”`);
  }
  if (result.applied.gearId) {
    lines.push(
      `Gear: ${result.applied.gearName ?? result.applied.gearId}`,
    );
  }
  if (result.applied.commute) lines.push("Marked as commute");
  if (result.applied.trainer) lines.push("Marked as indoor trainer");
  if (result.applied.sportType) {
    lines.push(`Type set to ${activityTypeLabel(result.applied.sportType)}`);
  }
  return lines;
}

export function AutomationView({
  providers,
  stravaConfigured = false,
  stravaAthleteId = null,
  stravaAthleteName = null,
  stravaConnectedAt = null,
  stravaNotice = null,
}: {
  providers: ProviderStatus;
  stravaConfigured?: boolean;
  stravaAthleteId?: string | null;
  stravaAthleteName?: string | null;
  stravaConnectedAt?: number | null;
  stravaNotice?: { tone: "success" | "error"; message: string } | null;
}) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const todayKey = useTodayKey();
  const { rules, saveRule, deleteRule, setRuleEnabled } = useAutomationRules();
  const stravaConnected = providers.strava && Boolean(stravaAthleteId);
  const {
    units: unitSystem,
    check: checkStrava,
    checking: stravaChecking,
    error: stravaRunError,
    clearError: clearStravaRunError,
  } = useStravaAutomationRunner({
    athleteId: stravaConnected ? stravaAthleteId : null,
    connectedAt: stravaConnectedAt,
    intervalsConnected: providers.intervals,
  });
  const stravaState = useStravaAutomationState(
    stravaConnected ? stravaAthleteId : null,
  );
  const plannedState = usePlannedAutomationState();
  const server = useAutomationServer({
    rules,
    units: unitSystem,
    enabled: providers.strava || providers.intervals,
  });

  const [tab, setTab] = useState<AutomationTab>("rules");
  const tabRefs = useRef<Record<AutomationTab, HTMLButtonElement | null>>({
    rules: null,
    runs: null,
    saved: null,
    examples: null,
  });
  const {
    ref: tabsScrollerRef,
    edges: tabEdges,
    onScroll: onTabsScroll,
    revealActive: revealActiveTab,
  } = useScrollEdges<HTMLDivElement>(tab);
  useEffect(() => {
    revealActiveTab('[role="tab"][aria-selected="true"]');
  }, [revealActiveTab, tab]);
  const [editing, setEditing] = useState<AutomationRule | null>(null);
  const [editorError, setEditorError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [testState, setTestState] = useState<TestState | null>(null);
  const [disconnecting, setDisconnecting] = useState(false);
  const [disconnectError, setDisconnectError] = useState<string | null>(null);

  // Strava is the write target, so prefer its activities whenever it is
  // connected. Intervals.icu activities remain the fallback for previews.
  const useStravaSource = stravaConnected;
  const range = useMemo<DateRange | null>(
    () =>
      !useStravaSource && providers.intervals && todayKey
        ? { from: addDays(todayKey, -30), to: todayKey }
        : null,
    [useStravaSource, providers.intervals, todayKey],
  );
  // 45 days covers a monthly recap period plus a late check (up to 14 days).
  const stravaActivitiesQuery = useStravaActivities(stravaConnected, 45);
  const stravaGearQuery = useStravaGear(stravaConnected);
  const intervalsQuery = useActivitiesRange(range);

  const stravaActivities = stravaActivitiesQuery.data;
  const activityData = useMemo<AutomationCandidate[]>(() => {
    if (useStravaSource) {
      return (stravaActivities ?? []).map((activity) => {
        const date = stravaActivityLocalDate(activity);
        return {
          id: activity.id,
          name: activity.name,
          type: activity.sportType ?? activity.type,
          date,
          sortKey: activity.startDateLocal ?? activity.startDate ?? "",
          activity: stravaActivityToAutomationActivity(activity),
        };
      });
    }
    return (intervalsQuery.data ?? []).map(candidateFromIntervals);
  }, [useStravaSource, stravaActivities, intervalsQuery.data]);

  const hasActivitySource = providers.strava || providers.intervals;
  const activitiesPending =
    hasActivitySource &&
    (useStravaSource ? stravaActivitiesQuery.isPending : intervalsQuery.isPending);
  const activitiesError =
    hasActivitySource &&
    (useStravaSource ? stravaActivitiesQuery.isError : intervalsQuery.isError);

  const ruleEditorGear = useMemo<RuleEditorGearState>(
    () => ({
      connected: stravaConnected,
      loading: stravaConnected && stravaGearQuery.isPending,
      shoes: stravaConnected ? (stravaGearQuery.data?.shoes ?? []) : [],
      bikes: stravaConnected ? (stravaGearQuery.data?.bikes ?? []) : [],
    }),
    [
      stravaConnected,
      stravaGearQuery.isPending,
      stravaGearQuery.data?.shoes,
      stravaGearQuery.data?.bikes,
    ],
  );

  function candidatesFor(rule: AutomationRule): AutomationCandidate[] {
    const from = todayKey ? addDays(todayKey, -30) : null;
    return activityData
      .filter(
        (candidate) =>
          matchesRuleSport(rule, candidate.type) &&
          (from === null || candidate.date === null || candidate.date >= from),
      )
      .sort((a, b) => b.sortKey.localeCompare(a.sortKey))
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

  function periodActivitiesFor(rule: AutomationRule): AutomationCandidate[] {
    const period = periodFor(rule);
    if (!period) return [];
    return activityData
      .filter((candidate) => {
        if (!matchesRuleSport(rule, candidate.type)) return false;
        return (
          candidate.date !== null &&
          candidate.date >= period.from &&
          candidate.date <= period.to
        );
      })
      .sort((a, b) => b.sortKey.localeCompare(a.sortKey))
      .slice(0, 60);
  }

  function emptyCandidateMessage(rule: AutomationRule): string {
    if (!providers.intervals && !providers.strava) {
      return "Connect intervals.icu or Strava to test this rule with a real activity.";
    }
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

  function selectTab(next: AutomationTab) {
    setTab(next);
  }

  function handleTabKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    const order = AUTOMATION_TABS.map((item) => item.id);
    const current = order.indexOf(tab);
    let next = current;
    if (event.key === "ArrowRight") next = (current + 1) % order.length;
    else if (event.key === "ArrowLeft")
      next = (current - 1 + order.length) % order.length;
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = order.length - 1;
    else return;
    event.preventDefault();
    const nextTab = order[next]!;
    setTab(nextTab);
    tabRefs.current[nextTab]?.focus();
  }

  function startCreate() {
    setEditorError(null);
    setTab("rules");
    setEditing(createBlankRule(createRuleId()));
  }

  function startEdit(rule: AutomationRule) {
    setEditorError(null);
    setStatusMessage(null);
    setTab("rules");
    setEditing(cloneRule(rule));
  }

  function startTemplate(template: AutomationTemplate) {
    setEditorError(null);
    setStatusMessage(null);
    setTestState(null);
    setTab("rules");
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
    if (
      providers.intervals &&
      saved.trigger.type === "repeat" &&
      saved.actions.addPlanned
    ) {
      // A new planned rule waits for its next slot instead of backfilling.
      ensurePlannedBaselines([saved.id]);
    }
    if (stravaConnected && stravaAthleteId) {
      // Activities that existed before this rule was saved are never changed.
      ensureStravaCheckBaseline(stravaAthleteId, stravaConnectedAt);
      if (saved.trigger.type === "activity") {
        ensureStravaRuleActivations(stravaAthleteId, [saved.id]);
      } else if (saved.actions.recap) {
        ensureRecapBaselines(stravaAthleteId, [saved.id]);
      }
    }
    saveRule(saved);
    setEditing(null);
    setEditorError(null);
    if (saved.trigger.type === "repeat") {
      announce(
        saved.actions.addPlanned
          ? `Saved rule “${saved.name}”. It will add planned activities at its next scheduled time.`
          : `Saved rule “${saved.name}”. It will run at its next scheduled time.`,
      );
    } else {
      announce(
        stravaConnected || providers.intervals
          ? `Saved rule “${saved.name}”. It will run on new matching activities.`
          : `Saved rule “${saved.name}”.`,
      );
    }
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

  async function handleDisconnectStrava() {
    if (disconnecting) return;
    setDisconnecting(true);
    setDisconnectError(null);
    setStatusMessage(null);
    try {
      // Stop background runs first, then remove the Strava connection.
      try {
        await apiJson<{ ok: true }>("/api/automations/config", {
          method: "DELETE",
        });
      } catch {
        // The connection removal below is the important step.
      }
      await apiJson<{ ok: true; providers: ProviderStatus }>(
        "/api/auth/connections",
        {
          method: "DELETE",
          body: JSON.stringify({ provider: "strava" }),
        },
      );
      queryClient.clear();
      // Re-save the rules for any remaining account (for example intervals.icu).
      if (providers.intervals) server.resync();
      router.refresh();
    } catch (error) {
      setDisconnectError(
        error instanceof ApiClientError
          ? error.message
          : "Could not disconnect Strava. Try again.",
      );
    } finally {
      setDisconnecting(false);
    }
  }

  async function handleCheckNow() {
    clearStravaRunError();
    let updated = 0;
    let anyFailed = false;
    let hasMore = false;
    // A manual check continues while more activities wait, up to three rounds.
    for (let round = 0; round < 3; round += 1) {
      const outcome = await checkStrava(true);
      if (!outcome) return;
      if (!outcome.ok) {
        if (outcome.reauthRequired) router.refresh();
        return;
      }
      updated += outcome.updatedCount;
      anyFailed =
        anyFailed ||
        outcome.results.some((result) => result.status === "failed");
      hasMore = outcome.hasMore;
      if (!hasMore) break;
    }
    const parts: string[] = [];
    if (updated > 0) {
      parts.push(
        `Updated ${updated} ${updated === 1 ? "activity" : "activities"} in Strava.`,
      );
    } else {
      parts.push("Checked Strava. No new activities needed changes.");
    }
    if (anyFailed) {
      parts.push("Some steps failed and will retry on the next check.");
    }
    if (hasMore) {
      parts.push("More activities are waiting. Select Check now again to continue.");
    }
    announce(parts.join(" "));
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
        activities: periodActivities.map((candidate) => candidate.activity),
        periodStart: period.from,
        periodEnd: period.to,
        units: unitSystem,
      };
    } else {
      const candidates = candidatesFor(rule);
      const selectedId = testState.activityId || candidates[0]?.id;
      const candidate = candidates.find((item) => item.id === selectedId);
      if (!candidate) {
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
        activity: candidate.activity,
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

  const serverState = server.config?.state ?? null;
  const serverActive = Boolean(
    server.config?.configured && server.config?.active,
  );
  const hasEnabledStravaActivityRule = rules.some(
    (rule) =>
      rule.enabled &&
      rule.trigger.type === "activity" &&
      ruleHasWritableActions(rule.actions),
  );
  const webhookStatus = server.config?.webhook ?? null;
  const showWebhookStatus =
    stravaConnected &&
    serverActive &&
    hasEnabledStravaActivityRule &&
    webhookStatus !== null;
  const serverLastRunMs = serverState?.lastRunAt
    ? Date.parse(serverState.lastRunAt)
    : 0;
  const localLastRunMs = stravaState?.lastRunAt
    ? Date.parse(stravaState.lastRunAt)
    : 0;
  const useServerResults =
    serverState !== null &&
    serverState.lastResults.length > 0 &&
    serverLastRunMs >= localLastRunMs;
  const lastResults: (StravaAutomationActivityResult & {
    target?: "strava" | "intervals";
  })[] = useServerResults
    ? serverState.lastResults
    : (stravaState?.lastResults ?? []);
  const effectiveLastRunAt = useServerResults
    ? (serverState?.lastRunAt ?? null)
    : (stravaState?.lastRunAt ?? null);
  const recapMap = new Map<
    string,
    {
      id: string;
      ruleId: string;
      ruleName: string;
      periodStart: string;
      periodEnd: string;
      text: string;
      createdAt: string;
    }
  >();
  for (const recap of [
    ...(serverState?.recaps ?? []),
    ...(stravaState?.recaps ?? []),
  ]) {
    recapMap.set(recap.id, recap);
  }
  const savedRecaps = [...recapMap.values()].sort((a, b) =>
    b.createdAt.localeCompare(a.createdAt),
  );
  const plannedMap = new Map<
    string,
    (typeof plannedState.plannedActivities)[number]
  >();
  for (const record of [
    ...(serverState?.plannedActivities ?? []),
    ...plannedState.plannedActivities,
  ]) {
    plannedMap.set(record.id, record);
  }
  const savedPlanned = [...plannedMap.values()].sort((a, b) =>
    b.createdAt.localeCompare(a.createdAt),
  );
  const latestRunAt = (() => {
    const candidates = [effectiveLastRunAt, savedPlanned[0]?.createdAt].filter(
      (value): value is string => Boolean(value),
    );
    if (candidates.length === 0) return null;
    return candidates.sort(
      (a, b) => (Date.parse(b) || 0) - (Date.parse(a) || 0),
    )[0]!;
  })();
  const latestRunLabel = formatRunTime(latestRunAt);
  const stravaUpdatedCount = lastResults.filter(
    (result) => result.status === "updated",
  ).length;

  return (
    <div className="space-y-5 sm:space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2 sm:gap-3">
        <div className="relative min-w-0 max-w-full">
          <div
            ref={tabsScrollerRef}
            role="tablist"
            aria-label="Automation"
            onScroll={onTabsScroll}
            className="scrollbar-none inline-flex max-w-full items-center gap-1 overflow-x-auto rounded-2xl surface-3d p-1 shadow-panel sm:flex-wrap sm:overflow-visible"
          >
          {AUTOMATION_TABS.map((item) => {
            const active = item.id === tab;
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                ref={(node) => {
                  tabRefs.current[item.id] = node;
                }}
                id={`automation-tab-${item.id}`}
                type="button"
                role="tab"
                aria-selected={active}
                aria-controls={`automation-panel-${item.id}`}
                tabIndex={active ? 0 : -1}
                onClick={() => selectTab(item.id)}
                onKeyDown={handleTabKeyDown}
                className={cn(
                  "inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg px-3 text-[0.8125rem] font-medium transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring sm:h-8",
                  active
                    ? "bg-on-surface font-semibold text-surface"
                    : "text-muted hover:bg-surface-muted hover:text-on-surface",
                )}
              >
                <Icon
                  aria-hidden="true"
                  className="size-3.5 shrink-0"
                  strokeWidth={1.9}
                />
                {item.label}
              </button>
            );
          })}
          </div>
          <ScrollEdgeMask
            edges={tabEdges}
            tone="surface"
            radius="2xl"
            className="sm:hidden"
          />
        </div>

        <div className="flex min-w-0 flex-wrap items-center gap-2">
          {stravaConnected ? (
            <span className="inline-flex h-9 max-w-full min-w-0 items-center gap-2 rounded-full border border-[color-mix(in_oklab,var(--data)_30%,transparent)] bg-data-soft px-3 text-[0.8125rem] font-medium text-on-surface">
              <span
                aria-hidden="true"
                className="size-2 shrink-0 rounded-full bg-secondary"
              />
              <span className="truncate">
                Strava connected
                {stravaAthleteName ? ` · ${stravaAthleteName}` : ""}
              </span>
            </span>
          ) : stravaConfigured ? (
            // OAuth start is a server redirect, so it needs a full page load.
            // eslint-disable-next-line @next/next/no-html-link-for-pages
            <a
              href="/api/strava/oauth/start?returnTo=/automation"
              className={buttonClassName({ variant: "outline", size: "md" })}
            >
              <Link2 aria-hidden="true" className="size-4" strokeWidth={1.9} />
              Connect with Strava
            </a>
          ) : (
            <button
              type="button"
              disabled
              aria-disabled="true"
              title="Strava is not set up on this server yet"
              className={buttonClassName({
                variant: "outline",
                size: "md",
                className: "cursor-not-allowed opacity-60",
              })}
            >
              <Link2 aria-hidden="true" className="size-4" strokeWidth={1.9} />
              Connect with Strava
              <span className="rounded-full bg-surface-muted px-1.5 py-0.5 text-[0.65rem] font-medium text-muted">
                Setup needed
              </span>
            </button>
          )}
          <Button
            size="md"
            variant={stravaConnected ? "primary" : "outline"}
            onClick={startCreate}
            disabled={editing !== null}
          >
            <Plus aria-hidden="true" className="size-4" strokeWidth={1.9} />
            New rule
          </Button>
          <MascotBadge
            pose="plan"
            size={48}
            className="hidden shrink-0 sm:inline-grid"
          />
        </div>
      </div>

      {stravaNotice ? (
        <InlineAlert tone={stravaNotice.tone}>
          <span>{stravaNotice.message}</span>
        </InlineAlert>
      ) : null}

      {!stravaConnected && !stravaConfigured ? (
        <InlineAlert tone="info">
          <span>
            Strava is not set up on this server yet. Ask the owner to finish
            the setup, then reload this page.
          </span>
        </InlineAlert>
      ) : null}

      {disconnectError ? (
        <InlineAlert tone="error">
          <span>{disconnectError}</span>
        </InlineAlert>
      ) : null}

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

      <div
        id="automation-panel-runs"
        role="tabpanel"
        aria-labelledby="automation-tab-runs"
        hidden={tab !== "runs"}
        className="focus-visible:outline-none"
      >
      {stravaConnected || providers.intervals ? (
        <section
          aria-labelledby="strava-run-heading"
          className="rounded-2xl surface-3d p-4 shadow-panel sm:p-5"
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <h2
                id="strava-run-heading"
                className="text-base font-semibold text-on-surface"
              >
                Automation runs
              </h2>
              <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-muted">
                {serverActive
                  ? stravaConnected &&
                    hasEnabledStravaActivityRule &&
                    webhookStatus?.active
                    ? "New Strava activities run right after upload, even when this page is closed. Rules only change activities that arrive after a rule is active."
                    : "Rules run in the background when a matching activity arrives or a repeat schedule fires, even when this page is closed. Rules only change activities that arrive after a rule is active."
                  : providers.intervals
                    ? "Rules run while the app is open. Repeat rules add planned workouts to your intervals.icu calendar at their scheduled time, and activity rules run when a matching activity arrives."
                    : stravaConnected
                      ? "New activities are checked when you open the app, select Check now, or upload an activity. Rules only change activities that arrive after a rule is active."
                      : "Rules run right after you upload an activity to intervals.icu. Rules only change activities that arrive after a rule is active."}
              </p>
            </div>
            <div className="flex flex-col items-start gap-2 sm:items-end">
              {stravaConnected ? (
                <div className="flex flex-wrap items-center gap-1.5">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => void handleCheckNow()}
                    disabled={stravaChecking}
                  >
                    <RefreshCw
                      aria-hidden="true"
                      className={cn(
                        "size-3.5",
                        stravaChecking && "animate-spin motion-reduce:animate-none",
                      )}
                      strokeWidth={1.9}
                    />
                    {stravaChecking ? "Checking..." : "Check now"}
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => void handleDisconnectStrava()}
                    disabled={disconnecting}
                  >
                    {disconnecting ? (
                      <LoaderCircle
                        aria-hidden="true"
                        className="size-3.5 animate-spin motion-reduce:animate-none"
                      />
                    ) : (
                      <Unlink
                        aria-hidden="true"
                        className="size-3.5"
                        strokeWidth={1.9}
                      />
                    )}
                    {disconnecting ? "Disconnecting..." : "Disconnect Strava"}
                  </Button>
                </div>
              ) : null}
              <span className="text-xs font-medium text-muted">
                {latestRunLabel ? `Last run: ${latestRunLabel}` : "Not run yet"}
              </span>
              {serverActive ? (
                <span className="text-xs font-medium text-secondary">
                  Background runs on
                </span>
              ) : server.syncing ? (
                <span className="text-xs text-muted">Saving rules...</span>
              ) : null}
              {showWebhookStatus ? (
                <span
                  className={cn(
                    "text-xs font-medium",
                    webhookStatus?.active ? "text-secondary" : "text-muted",
                  )}
                >
                  {webhookStatus?.active
                    ? "Instant Strava uploads on"
                    : "Instant Strava uploads off"}
                </span>
              ) : null}
              {stravaConnected ? (
                <Link
                  href="/settings"
                  className="text-xs font-medium text-secondary underline-offset-2 hover:underline"
                >
                  Manage Strava
                </Link>
              ) : null}
            </div>
          </div>

          {showWebhookStatus && !webhookStatus?.active ? (
            <InlineAlert tone="info" className="mt-3">
              <span>{stravaWebhookHint(webhookStatus?.reason ?? null)}</span>
            </InlineAlert>
          ) : null}

          {stravaRunError ? (
            <InlineAlert tone="error" className="mt-3">
              {stravaRunError}
            </InlineAlert>
          ) : null}

          {lastResults.length > 0 ? (
            <div className="mt-4 border-t border-outline pt-3.5">
              <div className="flex flex-wrap items-center gap-2">
                <p className="text-xs font-medium text-muted">
                  Last run
                </p>
                <span className="text-xs text-muted">
                  {stravaUpdatedCount > 0
                    ? `${stravaUpdatedCount} ${
                        stravaUpdatedCount === 1 ? "activity" : "activities"
                      } updated`
                    : "No activities changed"}
                </span>
              </div>
              <ul className="mt-3 space-y-2.5">
                {lastResults.map((result, index) => {
                  const appliedLines = resultAppliedLines(result);
                  const StatusIcon =
                    result.status === "updated"
                      ? CheckCircle2
                      : result.status === "failed"
                        ? AlertCircle
                        : CircleSlash;
                  return (
                    <li
                      key={`${result.activityId}-${index}`}
                      className="rounded-lg border border-outline bg-surface-muted/35 px-3.5 py-3"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex min-w-0 items-center gap-2">
                          <StatusIcon
                            aria-hidden="true"
                            className={cn(
                              "size-4 shrink-0",
                              result.status === "updated"
                                ? "text-secondary"
                                : result.status === "failed"
                                  ? "text-error"
                                  : "text-muted",
                            )}
                            strokeWidth={1.9}
                          />
                          <span className="truncate text-sm font-medium text-on-surface">
                            {result.activityName}
                          </span>
                          {result.activityDate ? (
                            <span className="shrink-0 text-xs text-muted">
                              {result.activityDate}
                            </span>
                          ) : null}
                          {result.target === "intervals" ? (
                            <span className="shrink-0 rounded-md border border-outline px-1.5 py-0.5 text-[0.62rem] font-medium text-muted">
                              intervals.icu
                            </span>
                          ) : null}
                        </div>
                        <span
                          className={cn(
                            "rounded-full px-2 py-0.5 text-[0.68rem] font-medium",
                            result.status === "updated"
                              ? "bg-secondary-container/60 text-on-secondary-container"
                              : result.status === "failed"
                                ? "bg-error-surface text-on-error-surface"
                                : "bg-surface-container text-muted",
                          )}
                        >
                          {STATUS_LABELS[result.status]}
                        </span>
                      </div>
                      {appliedLines.length > 0 || result.messages.length > 0 ? (
                        <ul className="mt-2 space-y-1 pl-6 text-xs leading-relaxed text-muted">
                          {appliedLines.map((line) => (
                            <li key={line} className="text-on-surface">
                              {line}
                            </li>
                          ))}
                          {result.messages.map((message) => (
                            <li
                              key={message}
                              className={
                                result.status === "failed"
                                  ? "text-error"
                                  : undefined
                              }
                            >
                              {message}
                            </li>
                          ))}
                        </ul>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
            </div>
          ) : (
            <p className="mt-4 border-t border-outline pt-3.5 text-sm leading-relaxed text-muted">
              {effectiveLastRunAt
                ? "The last run found no matching activities. New matching activities will be updated automatically."
                : serverActive
                  ? "Background runs are on. New matching activities will be updated automatically, even when this page is closed."
                  : "No runs yet. New matching activities will be updated automatically."}
            </p>
          )}

        </section>
      ) : (
        <section className="rounded-2xl border border-dashed border-outline-strong bg-surface px-5 py-8 text-center shadow-panel">
          <MascotBadge pose="sleep" size={52} className="mx-auto" />
          <h2 className="display-title mt-3 text-[1.15rem] text-on-surface">
            No runs yet
          </h2>
          <p className="mx-auto mt-1 max-w-md text-sm leading-relaxed text-muted">
            Connect Strava or intervals.icu to run rules on new activities
            and planned workouts automatically.
          </p>
        </section>
      )}
      </div>

      <div
        id="automation-panel-saved"
        role="tabpanel"
        aria-labelledby="automation-tab-saved"
        hidden={tab !== "saved"}
        className="space-y-5 focus-visible:outline-none"
      >
      {savedRecaps.length === 0 && savedPlanned.length === 0 ? (
        <section className="rounded-2xl border border-dashed border-outline-strong bg-surface px-5 py-8 text-center shadow-panel">
          <MascotBadge pose="rest" size={52} className="mx-auto" />
          <h2 className="display-title mt-3 text-[1.15rem] text-on-surface">
            Nothing saved yet
          </h2>
          <p className="mx-auto mt-1 max-w-md text-sm leading-relaxed text-muted">
            Recaps and planned activities from your rules show here after a
            rule runs.
          </p>
          <div className="mt-4 flex flex-wrap justify-center gap-2">
            <Button size="sm" onClick={startCreate}>
              <Plus aria-hidden="true" className="size-3.5" />
              New rule
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => selectTab("examples")}
            >
              Browse examples
            </Button>
          </div>
        </section>
      ) : null}

      {savedRecaps.length > 0 ? (
        <section
          aria-labelledby="automation-recaps-heading"
          className="space-y-3"
        >
          <div className="flex items-baseline justify-between gap-3">
            <h2
              id="automation-recaps-heading"
              className="text-base font-semibold text-on-surface"
            >
              Saved recaps
            </h2>
            <span className="text-xs font-medium text-muted">
              {serverActive ? "This account and this device" : "On this device"}
            </span>
          </div>
          <ul className="space-y-3">
            {savedRecaps.map((recap) => (
              <li
                key={recap.id}
                className="rounded-2xl surface-3d p-4 shadow-panel sm:p-5"
              >
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h3 className="text-sm font-semibold text-on-surface">
                    {recap.ruleName}
                  </h3>
                  <span className="tnum text-xs text-muted">
                    {recap.periodStart} to {recap.periodEnd}
                  </span>
                </div>
                <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-on-surface">
                  {recap.text}
                </p>
                <p className="mt-2 text-[0.7rem] text-muted">
                  Saved {formatRunTime(recap.createdAt) ?? recap.createdAt}
                </p>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {savedPlanned.length > 0 ? (
        <section
          aria-labelledby="automation-planned-heading"
          className="space-y-3"
        >
          <div className="flex items-baseline justify-between gap-3">
            <h2
              id="automation-planned-heading"
              className="text-base font-semibold text-on-surface"
            >
              Planned activities added
            </h2>
            <span className="text-xs font-medium text-muted">
              {serverActive ? "This account and this device" : "On this device"}
            </span>
          </div>
          <ul className="space-y-2">
            {savedPlanned.map((record) => (
              <li
                key={record.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-2xl surface-3d px-4 py-3 shadow-panel"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-primary-container/40 text-primary">
                    <CalendarPlus
                      aria-hidden="true"
                      className="size-4"
                      strokeWidth={1.8}
                    />
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-on-surface">
                      {record.name}
                    </p>
                    <p className="mt-0.5 text-xs text-muted">
                      {activityTypeLabel(record.sport)} · {record.day}
                      {record.startDateLocal.length >= 16
                        ? ` at ${record.startDateLocal.slice(11, 16)}`
                        : ""}
                      {" · "}
                      {record.ruleName}
                    </p>
                  </div>
                </div>
                <span className="tnum shrink-0 text-[0.7rem] text-muted">
                  Added {formatRunTime(record.createdAt) ?? record.createdAt}
                </span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      </div>

      <div
        id="automation-panel-rules"
        role="tabpanel"
        aria-labelledby="automation-tab-rules"
        hidden={tab !== "rules"}
        className="space-y-5 focus-visible:outline-none"
      >
      {editing ? (
        <RuleEditor
          key={editing.id}
          editing={editing}
          isExisting={rules.some((rule) => rule.id === editing.id)}
          error={editorError}
          stravaGear={ruleEditorGear}
          intervalsConnected={providers.intervals}
          providers={providers}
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
            className="text-base font-semibold text-on-surface"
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
              Start from an example below or create your own rule. Connect
              Strava or intervals.icu to let rules rename activities, write
              descriptions, add tags, mark commutes, change the activity type,
              assign shoes, and add planned workouts automatically.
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
              const ruleUsesAi =
                hasAiActions(rule.actions) ||
                (isRepeat && rule.actions.recap);
              const candidates = candidatesFor(rule);
              const selectedId = testState?.activityId || candidates[0]?.id || "";
              const selectedCandidate = candidates.find(
                (candidate) => candidate.id === selectedId,
              );
              const period = isRepeat ? periodFor(rule) : null;
              const periodActivities = isRepeat
                ? periodActivitiesFor(rule)
                : [];
              const noTestTarget = isRepeat
                ? periodActivities.length === 0
                : candidates.length === 0;
              const actionLines = formatRuleActions(rule);
              const outputLabels = formatRuleOutputs(rule);
              return (
                <li
                  key={rule.id}
                  className="rounded-2xl surface-3d p-4 shadow-panel sm:p-5"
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
                            "rounded-full px-2 py-0.5 text-[0.68rem] font-medium",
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
                          "relative h-6 w-11 rounded-full border transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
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
                      {ruleUsesAi ? (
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
                      ) : null}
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
                          ) : line.startsWith("Assign") ? (
                            <Footprints
                              aria-hidden="true"
                              className="size-3 text-primary"
                            />
                          ) : line.startsWith("Add planned") ? (
                            <CalendarPlus
                              aria-hidden="true"
                              className="size-3 text-primary"
                            />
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

                  {outputLabels.length > 0 ? (
                    <p className="mt-2.5 flex flex-wrap items-center gap-x-1.5 gap-y-1 text-[0.7rem] text-muted">
                      <span className="font-medium">Output:</span>
                      <span className="text-on-surface">
                        {outputLabels.join(" · ")}
                      </span>
                    </p>
                  ) : null}

                  {rule.instruction.trim().length > 0 ? (
                    <p className="mt-3 text-sm leading-relaxed text-muted">
                      “{rule.instruction}”
                    </p>
                  ) : null}

                  {isTesting && testState && ruleUsesAi ? (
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
                                  {candidates.map((candidate) => (
                                    <option key={candidate.id} value={candidate.id}>
                                      {candidate.name}
                                      {candidate.date ? ` · ${candidate.date}` : ""}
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
                            testState.pending || noTestTarget || !providers.ai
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
                            <p className="text-xs font-medium text-muted">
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
                          ) : selectedCandidate ? (
                            <p className="text-xs text-muted">
                              Original name:{" "}
                              <span className="font-medium text-on-surface">
                                {selectedCandidate.name}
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
                          {rule.actions.autoShoe && rule.actions.shoeId ? (
                            <div className="rounded-lg border border-outline bg-surface px-3.5 py-2.5">
                              <p className="text-[0.68rem] font-medium text-muted">
                                Gear (applied on real runs)
                              </p>
                              <p className="mt-1 inline-flex items-center gap-1.5 text-sm font-semibold text-on-surface">
                                <Footprints
                                  aria-hidden="true"
                                  className="size-3.5 text-primary"
                                />
                                {rule.actions.shoeName || rule.actions.shoeId}
                              </p>
                            </div>
                          ) : null}
                          <p className="text-xs leading-relaxed text-muted">
                            Preview only.{" "}
                            {stravaConnected
                              ? "Rules run on new activities automatically, or use Check now for recent Strava activities."
                              : "Connect Strava or intervals.icu to let rules edit new activities."}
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
      </div>

      <div
        id="automation-panel-examples"
        role="tabpanel"
        aria-labelledby="automation-tab-examples"
        hidden={tab !== "examples"}
        className="focus-visible:outline-none"
      >
      <section aria-labelledby="automation-examples-heading" className="space-y-3">
        <div>
          <h2
            id="automation-examples-heading"
            className="text-base font-semibold text-on-surface"
          >
            Examples
          </h2>
          <p className="mt-1 text-sm text-muted">
            Use an example, then change the if, then, repeat, output, or AI
            instruction.
          </p>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          {AUTOMATION_TEMPLATES.map((template) => {
            const templateOutputs = formatRuleOutputs({
              trigger: template.rule.trigger,
              actions: defaultAutomationActions(template.rule.actions),
            });
            return (
            <article
              key={template.id}
              className="flex flex-col rounded-2xl surface-3d p-4 shadow-panel"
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
              {templateOutputs.length > 0 ? (
                <p className="mt-2 text-[0.7rem] text-muted">
                  <span className="font-medium">Output:</span>{" "}
                  <span className="text-on-surface">
                    {templateOutputs.join(" · ")}
                  </span>
                </p>
              ) : null}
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
            );
          })}
        </div>
      </section>
      </div>
    </div>
  );
}
