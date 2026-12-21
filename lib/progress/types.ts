import type { DateKey } from "@/lib/date-keys";

export type ProgressFeatureSettings = {
  progressEnabled: boolean;
  showInlineBadges: boolean;
  preferredUnitSystem: "metric" | "imperial";
};

export type ComplianceComponentKey =
  | "sessionCompletion"
  | "durationAdherence"
  | "zoneDiscipline"
  | "restDayCompliance";

export type ComplianceMode = "planned" | "fallback" | "empty";

export type ComplianceBreakdown = {
  /** Local date the seven-day week starts (a Monday on the Progress page). */
  weekStartIso: DateKey;
  weekEndIso: DateKey;
  /** 0..100. Zero when mode is "empty"; the UI shows a dash instead. */
  overallScore: number;
  hasPlannedSessions: boolean;
  /** 0..100 each. Zero when the component is not in activeComponents. */
  sessionCompletion: number;
  durationAdherence: number;
  zoneDiscipline: number;
  restDayCompliance: number;
  summaryNote: string;
  /** "planned": weighted four-part score. "fallback": no planned sessions. */
  mode: ComplianceMode;
  activeComponents: ComplianceComponentKey[];
  /** Fallback components, when the week has no planned sessions. */
  consistencyScore: number | null;
  recoveryScore: number | null;
  evaluatedDays: number;
  plannedSessions: number;
  completedSessions: number;
  smartSwaps: number;
  restDaysHonored: number;
  restDaysPlanned: number;
  activeDays: number;
};

export type RadarAxisKey =
  | "endurance"
  | "threshold"
  | "vo2max"
  | "consistency"
  | "recovery";

export type RadarAxis = {
  key: RadarAxisKey;
  label: string;
  score: number;
  delta30d: number | null;
  available: boolean;
  explanation: string;
  /** Extra guidance, for example when Garmin Connect is not connected. */
  note?: string;
};

export type XpEventType =
  | "planned_workout_completed"
  | "easy_day_discipline"
  | "rest_day_honored"
  | "smart_recovery_swap"
  | "weekly_compliance_bonus"
  | "achievement_unlocked"
  | "silent_pr_unlocked";

export type XpLimitPeriod = "daily" | "weekly" | "monthly";

export type XpEvent = {
  id: string;
  timestampIso: string;
  type: XpEventType;
  /** Awarded XP after activity scaling, rank multiplier, and limits. */
  xp: number;
  title: string;
  sourceActivityId?: string;
  metadata?: Record<string, string | number | boolean>;
  /** Base XP after activity scaling, before the rank multiplier and limits. */
  baseXp?: number;
  /** XP after the rank multiplier, before daily/weekly/monthly limits. */
  rawXp?: number;
  /** Rank multiplier applied when this award was earned. */
  rankMultiplier?: number;
  /** Rank id at the moment this award was earned. */
  rankId?: string;
  /** Limit that reduced this award, when it was capped. */
  limitedBy?: XpLimitPeriod;
};

export type RankTier = {
  id: string;
  name: string;
  minXp: number;
  minConsistentWeeks: number;
  /** Multiplier applied to XP earned while at this rank. */
  xpMultiplier: number;
};

export type RankProgress = {
  current: RankTier;
  next: RankTier | null;
  totalXp: number;
  consistentWeeks: number;
  xpIntoRank: number;
  xpForNext: number;
  xpToNext: number;
  progressRatio: number;
  /** Weeks at 80% or more still needed before the next rank can unlock. */
  weeksNeededForNext: number;
};

export type QuestPresetId = "base-8" | "build-12" | "race-taper";

export type QuestMilestone = {
  id: string;
  title: string;
  description: string;
  targetValue: number;
  currentValue: number;
  completed: boolean;
  completedAtIso?: string;
};

export type QuestRecord = {
  presetId: QuestPresetId;
  name: string;
  startDateIso: DateKey;
  endDateIso: DateKey;
  raceName?: string | null;
  raceEventId?: string | null;
};

export type TrainingQuest = {
  id: string;
  name: string;
  startDateIso: DateKey;
  endDateIso: DateKey;
  status: "active" | "completed";
  milestones: QuestMilestone[];
};

export type AchievementCategory =
  | "discipline"
  | "recovery"
  | "execution"
  | "taper"
  | "endurance";

export type Achievement = {
  id: string;
  slug: string;
  title: string;
  category: AchievementCategory;
  description: string;
  criteriaText: string;
  unlockedAtIso?: string;
  /** 0..1 */
  progress: number;
  /** Short text for the locked state, e.g. "2 of 4 weeks". */
  progressLabel: string;
  xpReward: number;
};

export type SilentPrType =
  | "power_hr_20m"
  | "fastest_5k_block"
  | "fastest_10k_block"
  | "longest_run"
  | "longest_ride"
  | "biggest_climb"
  | "biggest_week"
  | "best_swim_pace"
  | "lowest_rhr_7d"
  | "aerobic_efficiency";

export type SilentPr = {
  id: string;
  type: SilentPrType;
  title: string;
  metricLabel: string;
  achievedDateIso: DateKey;
  activityId?: string;
  unlockedAtIso?: string;
};

export type RecoverySample = {
  date: DateKey;
  sleepSeconds: number | null;
  sleepScore: number | null;
  hrv: number | null;
  hrvStatus: string | null;
  hrvLow: number | null;
  hrvHigh: number | null;
  restingHeartRate: number | null;
};
