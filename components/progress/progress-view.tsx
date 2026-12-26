"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
} from "react";
import Link from "next/link";
import { Award, ChevronLeft, ChevronRight, Power } from "lucide-react";
import { EmptyPanel } from "@/components/fitness/empty-panel";
import { SectionError } from "@/components/fitness/section-error";
import { AchievementsPanel } from "@/components/progress/achievements-panel";
import { BadgeShopPanel } from "@/components/progress/badge-shop-panel";
import { ComplianceCard } from "@/components/progress/compliance-card";
import { PrsCard } from "@/components/progress/prs-card";
import { QuestBanner } from "@/components/progress/quest-banner";
import { QuestDialog } from "@/components/progress/quest-dialog";
import { RadarCard } from "@/components/progress/radar-card";
import { RanksDialog } from "@/components/progress/ranks-dialog";
import {
  ShareCardDialog,
  type ShareCardData,
} from "@/components/progress/share-card-dialog";
import { SilentPrsPanel } from "@/components/progress/silent-prs-panel";
import { ActivityStreakCard } from "@/components/progress/streak-card";
import { XpHistoryPanel } from "@/components/progress/xp-history-panel";
import { XpRulesCard } from "@/components/progress/xp-rules-card";
import { usePreferences } from "@/components/providers/preferences-provider";
import { Button, buttonClassName } from "@/components/ui/button";
import { ScrollEdgeMask } from "@/components/ui/scroll-edge-mask";
import { Skeleton } from "@/components/ui/skeleton";
import { useScrollEdges } from "@/hooks/use-scroll-edges";
import { useProgressData } from "@/hooks/use-progress-data";
import { useProgressLedger } from "@/hooks/use-progress-state";
import { useTodayKey } from "@/hooks/use-today-key";
import { useUnitSystem } from "@/hooks/use-unit-system";
import { MascotBadge } from "@/components/ui/mascot";
import { formatWeekLabel } from "@/lib/calendar-format";
import type { WeekAnalysis } from "@/lib/progress/compliance";
import { addDays, startOfWeekKey, type DateKey } from "@/lib/date-keys";
import type {
  ActivitySummary,
  CalendarEventSummary,
} from "@/lib/intervals/types";
import { buildQuestRecord, evaluateQuest } from "@/lib/progress/quests";
import {
  RANK_TIERS,
  computeXpSummary,
  getRankProgress,
} from "@/lib/progress/xp";
import { AVATAR_BADGES, getAvailableXp } from "@/lib/progress/shop";
import { activityDaysFromActivities } from "@/lib/progress/streak";
import type {
  Achievement,
  QuestPresetId,
  SilentPr,
} from "@/lib/progress/types";
import type { ProviderStatus } from "@/lib/providers";
import { cn } from "@/lib/utils";

const NO_ACHIEVEMENTS: Achievement[] = [];
const NO_PRS: SilentPr[] = [];
const NO_WEEKS: WeekAnalysis[] = [];
const NO_ACTIVITIES: ActivitySummary[] = [];

type ProgressTab = "achievements" | "prs" | "shop" | "xp";

const TABS: readonly { id: ProgressTab; label: string }[] = [
  { id: "achievements", label: "Achievements" },
  { id: "prs", label: "PRs" },
  { id: "shop", label: "Shop" },
  { id: "xp", label: "XP history" },
];

/** On/off switch shown at the top of Progress. The sidebar marks the current
 * page, so there is no repeated page title here. */
function ProgressToolbar() {
  const { preferences, setPreference } = usePreferences();
  return (
    <header className="flex items-center justify-between gap-4">
      <div className="flex min-w-0 items-center gap-3">
        <ProgressToggle
          enabled={preferences.progressEnabled}
          onToggle={() =>
            setPreference({ progressEnabled: !preferences.progressEnabled })
          }
        />
      </div>
      <MascotBadge pose="cheer" size={48} className="hidden shrink-0 sm:inline-grid" />
    </header>
  );
}

function ArrowButton({
  label,
  direction,
  disabled,
  onClick,
}: {
  label: string;
  direction: "previous" | "next";
  disabled: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      className="grid size-8 shrink-0 place-items-center rounded-lg text-muted transition-colors duration-150 hover:bg-surface-muted hover:text-on-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:pointer-events-none disabled:opacity-40"
    >
      {direction === "previous" ? (
        <ChevronLeft aria-hidden="true" className="size-4" />
      ) : (
        <ChevronRight aria-hidden="true" className="size-4" />
      )}
    </button>
  );
}

function ProgressToggle({
  enabled,
  onToggle,
  disabled = false,
}: {
  enabled: boolean;
  onToggle: () => void;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={enabled}
      aria-label={`Turn Progress ${enabled ? "off" : "on"}`}
      disabled={disabled}
      onClick={onToggle}
      className={cn(
        "inline-flex h-8 items-center gap-2 rounded-full border border-outline-strong bg-surface pl-2.5 pr-1.5 text-xs font-semibold text-on-surface transition-colors duration-150 hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:opacity-60",
      )}
    >
      <Power
        aria-hidden="true"
        className={cn(
          "size-3.5",
          enabled ? "text-secondary" : "text-muted",
        )}
        strokeWidth={2}
      />
      <span>{enabled ? "Progress on" : "Progress off"}</span>
      <span
        aria-hidden="true"
        className={cn(
          "relative inline-flex h-5 w-9 items-center rounded-full transition-colors duration-150",
          enabled ? "bg-primary" : "bg-surface-strong",
        )}
      >
        <span
          className={cn(
            "absolute left-0.5 top-0.5 size-4 rounded-full bg-surface shadow-panel transition-transform duration-150",
            enabled ? "translate-x-4" : "translate-x-0",
          )}
        />
      </span>
    </button>
  );
}

function ProgressSkeleton() {
  return (
    <div
      aria-busy="true"
      aria-label="Loading progress"
      className="space-y-5 sm:space-y-6"
    >
      <span className="sr-only">Loading Progress...</span>
      <div aria-hidden="true" className="space-y-5 sm:space-y-6">
        <Skeleton className="h-[92px] w-full" rounded="xl" />
        <div className="grid gap-4 lg:grid-cols-2">
          <Skeleton className="h-[430px] w-full" rounded="xl" />
          <Skeleton className="h-[430px] w-full" rounded="xl" />
        </div>
        <Skeleton className="h-[150px] w-full" rounded="xl" />
        <Skeleton className="h-[260px] w-full" rounded="xl" />
      </div>
    </div>
  );
}

export function ProgressView({ providers }: { providers: ProviderStatus }) {
  const today = useTodayKey();
  const { preferences, setPreference } = usePreferences();
  const unitSystem = useUnitSystem();
  const hasSource = providers.intervals || providers.garmin;

  const query = useProgressData({
    today,
    unitSystem,
    providers,
    enabled: preferences.progressEnabled,
  });
  const data = query.data ?? null;

  const streakSync = useMemo(
    () =>
      data && today ? { activities: data.activities, today } : null,
    [data, today],
  );
  const ledger = useProgressLedger({
    achievements: data?.achievements ?? NO_ACHIEVEMENTS,
    detectedPrs: data?.detectedPrs ?? NO_PRS,
    enabled: preferences.progressEnabled,
    streakSync,
  });
  const { setQuest: saveQuest, clearQuest } = ledger;

  const [selectedWeekOverride, setSelectedWeekOverride] =
    useState<DateKey | null>(null);
  const [activeTab, setActiveTab] = useState<ProgressTab>("achievements");
  const {
    ref: tabsScrollerRef,
    edges: tabEdges,
    onScroll: onTabsScroll,
    revealActive: revealActiveTab,
  } = useScrollEdges<HTMLDivElement>(activeTab);
  useEffect(() => {
    revealActiveTab('[role="tab"][aria-selected="true"]');
  }, [revealActiveTab, activeTab]);
  const [questDialogOpen, setQuestDialogOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [ranksOpen, setRanksOpen] = useState(false);
  const detailsRef = useRef<HTMLElement>(null);

  const currentWeekStart =
    data?.currentWeekStart ?? (today ? startOfWeekKey(today, 1) : null);
  const selectedWeekStart = selectedWeekOverride ?? currentWeekStart;
  const history = data?.history ?? NO_WEEKS;
  const selectedWeek = useMemo(
    () =>
      selectedWeekStart
        ? (history.find((week) => week.weekStart === selectedWeekStart) ?? null)
        : null,
    [history, selectedWeekStart],
  );

  const appliedAchievements = ledger.appliedAchievements;
  const appliedPrs = ledger.appliedPrs;
  const activities = data?.activities ?? NO_ACTIVITIES;
  const activeDays = useMemo(
    () => activityDaysFromActivities(activities),
    [activities],
  );

  const xpSummary = useMemo(
    () =>
      computeXpSummary({
        history,
        achievements: appliedAchievements,
        prs: appliedPrs,
        activities,
      }),
    [appliedAchievements, appliedPrs, activities, history],
  );
  const rank = useMemo(
    () =>
      getRankProgress(xpSummary.totalXp, xpSummary.consistentWeeks),
    [xpSummary.consistentWeeks, xpSummary.totalXp],
  );

  const quest = ledger.ready ? ledger.state.quest : null;
  const questEvaluation = useMemo(() => {
    if (!quest || !today || !data) return null;
    return evaluateQuest(quest, {
      today,
      history: data.history,
      recoveryNow: data.recoveryNow,
      recoveryBaseline: data.recoveryBaseline,
    });
  }, [data, quest, today]);

  const handleStartQuest = useCallback(
    (presetId: QuestPresetId, race: CalendarEventSummary | null) => {
      if (!today) return;
      saveQuest(buildQuestRecord(presetId, today, race));
      setQuestDialogOpen(false);
    },
    [saveQuest, today],
  );

  const shareData = useMemo<ShareCardData | null>(() => {
    if (!selectedWeekStart) return null;
    return {
      weekLabel: formatWeekLabel(selectedWeekStart),
      complianceScore:
        selectedWeek && selectedWeek.breakdown.mode !== "empty"
          ? selectedWeek.breakdown.overallScore
          : null,
      complianceMode: selectedWeek?.breakdown.mode ?? "empty",
      rank,
      radar: data?.radar ?? [],
    };
  }, [data?.radar, rank, selectedWeek, selectedWeekStart]);

  const handleTabKeyDown = useCallback(
    (event: KeyboardEvent<HTMLDivElement>) => {
      if (
        event.key !== "ArrowRight" &&
        event.key !== "ArrowLeft" &&
        event.key !== "Home" &&
        event.key !== "End"
      ) {
        return;
      }
      event.preventDefault();
      const tabs = Array.from(
        event.currentTarget.querySelectorAll<HTMLButtonElement>(
          '[role="tab"]',
        ),
      );
      if (tabs.length === 0) return;
      const currentIndex = tabs.findIndex(
        (tab) => tab.getAttribute("aria-selected") === "true",
      );
      let nextIndex = currentIndex < 0 ? 0 : currentIndex;
      if (event.key === "ArrowRight") nextIndex = (nextIndex + 1) % tabs.length;
      else if (event.key === "ArrowLeft")
        nextIndex = (nextIndex - 1 + tabs.length) % tabs.length;
      else if (event.key === "Home") nextIndex = 0;
      else if (event.key === "End") nextIndex = tabs.length - 1;
      const nextTab = tabs[nextIndex];
      const nextId = nextTab?.dataset.tab as ProgressTab | undefined;
      if (!nextTab || !nextId) return;
      setActiveTab(nextId);
      nextTab.focus();
    },
    [],
  );

  if (!preferences.progressEnabled) {
    return (
      <div className="space-y-5 sm:space-y-6">
        <ProgressToolbar />
        <section className="rounded-2xl surface-3d p-5 shadow-panel sm:p-6">
          <EmptyPanel
            pose="cheer"
            icon={Award}
            title="Progress is turned off"
            body="Your quest, badges, PRs, XP history, and activity streak stay on this device. Turn Progress back on to see them again."
          >
            <Button onClick={() => setPreference({ progressEnabled: true })}>
              <Power aria-hidden="true" className="size-4" strokeWidth={2} />
              Turn on Progress
            </Button>
          </EmptyPanel>
        </section>
      </div>
    );
  }

  if (!hasSource) {
    return (
      <div className="space-y-5 sm:space-y-6">
        <ProgressToolbar />
        <section className="rounded-2xl surface-3d p-5 shadow-panel sm:p-6">
          <EmptyPanel
            pose="cheer"
            icon={Award}
            title="Connect a data source"
            body="Progress reads from intervals.icu and Garmin Connect. Connect one to start scoring weeks, badges, and quests."
          >
            <Link
              href="/settings"
              className={buttonClassName({ variant: "primary", size: "sm" })}
            >
              Open settings
            </Link>
          </EmptyPanel>
        </section>
      </div>
    );
  }

  if (query.isError) {
    return (
      <div className="space-y-5 sm:space-y-6">
        <ProgressToolbar />
        <SectionError
          title="Could not load Progress"
          error={query.error}
          onRetry={() => void query.refetch()}
          isRetrying={query.isFetching}
        />
      </div>
    );
  }

  if (!today || query.isPending || !data || !ledger.ready) {
    return (
      <div className="space-y-5 sm:space-y-6">
        <ProgressToolbar />
        <ProgressSkeleton />
      </div>
    );
  }

  const canGoPrev = Boolean(
    selectedWeekStart && selectedWeekStart > data.firstWeekStart,
  );
  const canGoNext = Boolean(
    selectedWeekStart &&
      currentWeekStart &&
      selectedWeekStart < currentWeekStart,
  );
  const earnedBadges = appliedAchievements.filter(
    (item) => item.unlockedAtIso,
  ).length;
  const progressPercent = Math.round(rank.progressRatio * 100);
  const availableXp = getAvailableXp(
    xpSummary.totalXp,
    ledger.state.spentXp,
  );
  const ownedBadgeCount = ledger.state.ownedBadgeIds.length;

  function scrollToDetails() {
    window.requestAnimationFrame(() => {
      detailsRef.current?.scrollIntoView({
        behavior: "smooth",
        block: "start",
      });
    });
  }

  function handleViewAllPrs() {
    setActiveTab("prs");
    scrollToDetails();
  }

  function handleOpenShop() {
    setActiveTab("shop");
    scrollToDetails();
  }

  function handleViewXpHistory() {
    setActiveTab("xp");
    scrollToDetails();
  }

  return (
    <div className="space-y-5 sm:space-y-6">
      <ProgressToolbar />

      {data.partial ? (
        <p className="text-xs text-muted">
          Some optional data did not load. Scores use the data that is
          available.
        </p>
      ) : null}

      <section
        aria-label="Rank and XP"
        className="rounded-2xl surface-3d p-4 shadow-panel sm:p-5"
      >
        <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
          <button
            type="button"
            onClick={() => setRanksOpen(true)}
            aria-haspopup="dialog"
            aria-label={`View all ranks. Current rank: ${rank.current.name}`}
            className="group -mx-1.5 flex min-w-0 items-center gap-3 rounded-xl px-1.5 py-1 text-left transition-colors duration-150 hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
            <span
              aria-hidden="true"
              className="grid size-11 shrink-0 place-items-center rounded-xl bg-primary-container text-on-primary-container"
            >
              <Award className="size-5" strokeWidth={1.9} />
            </span>
            <span className="min-w-0">
              <span className="block text-[0.7rem] font-medium text-muted">
                Current rank
              </span>
              <span className="display-title flex items-center gap-1 truncate text-[1.3rem] text-on-surface">
                {rank.current.name}
                <ChevronRight
                  aria-hidden="true"
                  className="size-4 shrink-0 text-muted transition-transform duration-150 group-hover:translate-x-0.5"
                  strokeWidth={1.9}
                />
              </span>
              <span className="mt-0.5 block text-[0.7rem] font-medium text-secondary">
                View all {RANK_TIERS.length} ranks · ×
                {rank.current.xpMultiplier.toFixed(1)} XP
              </span>
            </span>
          </button>
          <div className="min-w-[13rem] flex-1">
            <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 text-xs">
              <span className="tnum font-semibold text-on-surface">
                {xpSummary.totalXp.toLocaleString("en-US")} XP
              </span>
              {rank.next ? (
                <span className="tnum text-muted">
                  {rank.xpToNext.toLocaleString("en-US")} XP to{" "}
                  {rank.next.name}
                </span>
              ) : (
                <span className="text-muted">Top rank reached</span>
              )}
            </div>
            <div
              role="progressbar"
              aria-label={
                rank.next ? `Progress to ${rank.next.name}` : "Top rank reached"
              }
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={progressPercent}
              className="mt-2 h-2 overflow-hidden rounded-full bg-surface-muted"
            >
              <div
                className="h-full rounded-full bg-primary transition-[width] duration-300"
                style={{ width: `${progressPercent}%` }}
              />
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-muted">
              {rank.next
                ? rank.weeksNeededForNext > 0
                  ? `Also needed for ${rank.next.name}: ${rank.weeksNeededForNext} more week${
                      rank.weeksNeededForNext === 1 ? "" : "s"
                    } at 80% or higher.`
                  : `${rank.consistentWeeks} consistent week${
                      rank.consistentWeeks === 1 ? "" : "s"
                    } at 80% or higher.`
                : `${rank.consistentWeeks} consistent weeks at 80% or higher.`}
            </p>
            <button
              type="button"
              onClick={handleOpenShop}
              className="mt-1.5 rounded-md text-left text-xs font-semibold text-secondary underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              {availableXp.toLocaleString("en-US")} XP available · Open shop
            </button>
          </div>
        </div>
      </section>

      {preferences.streakEnabled ? (
        <ActivityStreakCard
          streak={ledger.state.streak}
          today={today}
          activeDays={activeDays}
          onOpenShop={handleOpenShop}
        />
      ) : null}

      <XpRulesCard onViewHistory={handleViewXpHistory} />

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-1">
          <ArrowButton
            label="Previous week"
            direction="previous"
            disabled={!canGoPrev}
            onClick={() => {
              if (selectedWeekStart) {
                setSelectedWeekOverride(addDays(selectedWeekStart, -7));
              }
            }}
          />
          <h2 className="min-w-0 truncate px-1 text-sm font-semibold text-on-surface">
            {selectedWeekStart
              ? formatWeekLabel(selectedWeekStart)
              : "This week"}
          </h2>
          <ArrowButton
            label="Next week"
            direction="next"
            disabled={!canGoNext}
            onClick={() => {
              if (selectedWeekStart) {
                setSelectedWeekOverride(addDays(selectedWeekStart, 7));
              }
            }}
          />
        </div>
        {selectedWeekStart && currentWeekStart && selectedWeekStart !== currentWeekStart ? (
          <Button
            variant="outline"
            size="sm"
            onClick={() => setSelectedWeekOverride(null)}
          >
            This week
          </Button>
        ) : (
          <span className="text-xs text-muted">Weeks start Monday</span>
        )}
      </div>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)] lg:items-stretch lg:gap-5">
        <ComplianceCard
          analysis={selectedWeek}
          weekStart={selectedWeekStart ?? data.currentWeekStart}
        />
        <RadarCard axes={data.radar} onShare={() => setShareOpen(true)} />
      </div>

      <PrsCard prs={appliedPrs} onViewAll={handleViewAllPrs} />

      <QuestBanner
        ready={ledger.ready}
        evaluation={questEvaluation}
        onStart={() => setQuestDialogOpen(true)}
        onChange={() => setQuestDialogOpen(true)}
        onClear={clearQuest}
      />

      <section
        ref={detailsRef}
        aria-label="Progress details"
        className="scroll-mt-20 overflow-hidden rounded-2xl surface-3d shadow-panel"
      >
        <div className="relative">
          <div
            ref={tabsScrollerRef}
            role="tablist"
            aria-label="Progress sections"
            onKeyDown={handleTabKeyDown}
            onScroll={onTabsScroll}
            className="scrollbar-none flex gap-0.5 overflow-x-auto border-b border-outline px-1 pt-2 sm:gap-1 sm:px-3"
          >
          {TABS.map((tab) => {
            const selected = activeTab === tab.id;
            const count =
              tab.id === "achievements"
                ? `${earnedBadges}/${appliedAchievements.length}`
                : tab.id === "prs"
                  ? String(appliedPrs.length)
                  : tab.id === "shop"
                    ? `${ownedBadgeCount}/${AVATAR_BADGES.length}`
                    : String(xpSummary.events.length);
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                data-tab={tab.id}
                id={`progress-tab-${tab.id}`}
                aria-selected={selected}
                aria-controls={`progress-panel-${tab.id}`}
                tabIndex={selected ? 0 : -1}
                onClick={() => setActiveTab(tab.id)}
                className={cn(
                  "relative shrink-0 rounded-t-lg px-1.5 py-2.5 text-[0.8125rem] font-medium transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-ring sm:px-3 sm:text-sm",
                  selected
                    ? "text-on-surface"
                    : "text-muted hover:text-on-surface",
                )}
              >
                {tab.label}
                <span className="tnum ml-1.5 hidden rounded-full bg-surface-muted px-1.5 py-0.5 text-[0.68rem] font-semibold text-muted sm:inline">
                  {count}
                </span>
                {selected ? (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-2 bottom-0 h-0.5 rounded-full bg-primary"
                  />
                ) : null}
              </button>
            );
          })}
          </div>
          <ScrollEdgeMask edges={tabEdges} tone="surface" radius="none" />
        </div>
        <div
          role="tabpanel"
          id={`progress-panel-${activeTab}`}
          aria-labelledby={`progress-tab-${activeTab}`}
          className="p-4 sm:p-5"
        >
          {activeTab === "achievements" ? (
            <AchievementsPanel achievements={appliedAchievements} />
          ) : activeTab === "prs" ? (
            <SilentPrsPanel prs={appliedPrs} />
          ) : activeTab === "shop" ? (
            <BadgeShopPanel
              totalXp={xpSummary.totalXp}
              spentXp={ledger.state.spentXp}
              ownedBadgeIds={ledger.state.ownedBadgeIds}
              equippedBadgeId={ledger.state.equippedBadgeId}
              dayFreezes={ledger.state.streak.dayFreezes}
              weekFreezes={ledger.state.streak.weekFreezes}
              weekFreezeUntil={ledger.state.streak.weekFreezeUntil}
              today={today}
              onBuy={ledger.buyBadge}
              onEquip={ledger.equipBadge}
              onBuyFreeze={ledger.buyStreakFreeze}
            />
          ) : (
            <XpHistoryPanel
              events={xpSummary.events}
              totalXp={xpSummary.totalXp}
              consistentWeeks={xpSummary.consistentWeeks}
            />
          )}
        </div>
      </section>

      <p className="px-1 text-xs leading-relaxed text-muted">
        Progress is calculated on this device from intervals.icu and Garmin
        data. It is not a leaderboard, and it never rewards extra volume or
        skipping rest. XP can be spent on streak freezes and avatar badges in
        the Shop tab.
      </p>

      {questDialogOpen ? (
        <QuestDialog
          today={today}
          upcomingRaces={data.upcomingRaces}
          activeQuest={quest}
          onStart={handleStartQuest}
          onClose={() => setQuestDialogOpen(false)}
        />
      ) : null}

      {shareOpen && shareData ? (
        <ShareCardDialog
          data={shareData}
          onClose={() => setShareOpen(false)}
        />
      ) : null}

      {ranksOpen ? (
        <RanksDialog rank={rank} onClose={() => setRanksOpen(false)} />
      ) : null}
    </div>
  );
}
