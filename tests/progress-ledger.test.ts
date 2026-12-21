import { describe, expect, it } from "vitest";
import {
  PROGRESS_LEDGER_VERSION,
  PROGRESS_STORAGE_KEY,
  applyLedger,
  defaultProgressState,
  mergeDetectedLedger,
  parseProgressState,
  serializeProgressState,
  type ProgressLedgerState,
} from "@/lib/progress/ledger";
import { defaultStreakState } from "@/lib/progress/streak";
import type { Achievement, QuestRecord, SilentPr } from "@/lib/progress/types";

const QUEST: QuestRecord = {
  presetId: "base-8",
  name: "8-Week Base",
  startDateIso: "2026-12-14",
  endDateIso: "2027-02-07",
  raceName: null,
  raceEventId: null,
};

function achievement(
  id: string,
  unlockedAtIso?: string,
): Achievement {
  return {
    id,
    slug: id,
    title: id,
    category: "discipline",
    description: "desc",
    criteriaText: "criteria",
    ...(unlockedAtIso ? { unlockedAtIso } : {}),
    progress: unlockedAtIso ? 1 : 0,
    progressLabel: unlockedAtIso ? "Done" : "0 of 1",
    xpReward: 100,
  };
}

function pr(id: string, achievedDateIso: string, extra: Partial<SilentPr> = {}): SilentPr {
  return {
    id,
    type: "power_hr_20m",
    title: "Best 20-minute power",
    metricLabel: "240 W @ 140 bpm",
    achievedDateIso,
    ...extra,
  };
}

describe("progress ledger storage", () => {
  it("uses a versioned device-local storage key and defaults", () => {
    expect(PROGRESS_STORAGE_KEY).toBe("splitline:progress:v1");
    expect(PROGRESS_LEDGER_VERSION).toBe(1);
    expect(defaultProgressState()).toEqual({
      version: 1,
      quest: null,
      achievements: {},
      prs: {},
      spentXp: 0,
      ownedBadgeIds: [],
      equippedBadgeId: null,
      streak: defaultStreakState(),
    });
  });

  it("parses valid stored state and falls back safely on bad data", () => {
    const state: ProgressLedgerState = {
      version: 1,
      quest: QUEST,
      achievements: { "actually-rested": "2026-12-08T12:00:00" },
      prs: {
        "power_hr_20m:a1": {
          id: "power_hr_20m:a1",
          type: "power_hr_20m",
          title: "Best 20-minute power",
          metricLabel: "240 W @ 140 bpm",
          achievedDateIso: "2026-12-07",
          activityId: "a1",
          unlockedAtIso: "2026-12-07T12:00:00",
        },
      },
      spentXp: 450,
      ownedBadgeIds: ["sprout", "flame", "zap"],
      equippedBadgeId: "flame",
      streak: {
        initialized: true,
        current: 4,
        longest: 9,
        lastActiveDay: "2026-12-12",
        lastRolledDay: "2026-12-11",
        lastFreeGrantWeek: "2026-12-07",
        dayFreezes: 2,
        weekFreezes: 1,
        weekFreezeUntil: "2026-12-15",
        frozenDays: ["2026-12-06"],
      },
    };
    expect(parseProgressState(serializeProgressState(state))).toEqual(state);

    expect(parseProgressState(null)).toEqual(defaultProgressState());
    expect(parseProgressState("")).toEqual(defaultProgressState());
    expect(parseProgressState("{not json")).toEqual(defaultProgressState());
    expect(parseProgressState(JSON.stringify({ version: 2 }))).toEqual(
      defaultProgressState(),
    );
    expect(
      parseProgressState(
        JSON.stringify({
          version: 1,
          quest: { presetId: "unknown", name: "x" },
        }),
      ),
    ).toEqual(defaultProgressState());

    // Older payloads without achievement, PR, or shop fields still load.
    expect(
      parseProgressState(JSON.stringify({ version: 1, quest: QUEST })),
    ).toEqual({
      version: 1,
      quest: QUEST,
      achievements: {},
      prs: {},
      spentXp: 0,
      ownedBadgeIds: [],
      equippedBadgeId: null,
      streak: defaultStreakState(),
    });
  });

  it("cleans shop fields: drops unknown badges and unequips badges not owned", () => {
    const parsed = parseProgressState(
      JSON.stringify({
        version: 1,
        spentXp: 300,
        ownedBadgeIds: ["flame", "unknown-badge", "flame", 42],
        equippedBadgeId: "crown",
      }),
    );
    expect(parsed.spentXp).toBe(300);
    expect(parsed.ownedBadgeIds).toEqual(["flame"]);
    expect(parsed.equippedBadgeId).toBeNull();

    const equipped = parseProgressState(
      JSON.stringify({
        version: 1,
        spentXp: 450,
        ownedBadgeIds: ["flame", "zap"],
        equippedBadgeId: "zap",
      }),
    );
    expect(equipped.equippedBadgeId).toBe("zap");

    const badSpent = parseProgressState(
      JSON.stringify({ version: 1, spentXp: -50 }),
    );
    expect(badSpent).toEqual(defaultProgressState());
  });
});

describe("new silent PR types in storage", () => {
  it("round-trips every new PR type through storage", () => {
    const state: ProgressLedgerState = {
      ...defaultProgressState(),
      prs: {
        "longest_ride:r1": {
          id: "longest_ride:r1",
          type: "longest_ride",
          title: "Longest ride",
          metricLabel: "65 km",
          achievedDateIso: "2026-12-09",
          activityId: "r1",
          unlockedAtIso: "2026-12-09T12:00:00",
        },
        "fastest_10k_block:run1": {
          id: "fastest_10k_block:run1",
          type: "fastest_10k_block",
          title: "Fastest 10K block",
          metricLabel: "41:40 · 4:10 /km",
          achievedDateIso: "2026-12-05",
          activityId: "run1",
          unlockedAtIso: "2026-12-05T12:00:00",
        },
        "biggest_week:2026-12-10": {
          id: "biggest_week:2026-12-10",
          type: "biggest_week",
          title: "Biggest training week",
          metricLabel: "500 load · 7 days",
          achievedDateIso: "2026-12-10",
          unlockedAtIso: "2026-12-10T12:00:00",
        },
      },
    };
    expect(parseProgressState(serializeProgressState(state))).toEqual(state);
  });
});

describe("mergeDetectedLedger", () => {
  it("adds newly unlocked badges and PRs, then stays stable", () => {
    const state = defaultProgressState();
    const achievements = [
      achievement("actually-rested", "2026-12-08T12:00:00"),
      achievement("zero-ego-day", "2026-12-07T12:00:00"),
      achievement("negative-split"),
    ];
    const prs = [
      pr("power_hr_20m:a1", "2026-12-07", { activityId: "a1" }),
      pr("lowest_rhr_7d:2026-11-26", "2026-11-26", {
        unlockedAtIso: "2026-11-26T09:00:00",
      }),
    ];
    const merged = mergeDetectedLedger(state, achievements, prs);
    expect(merged.achievements).toEqual({
      "actually-rested": "2026-12-08T12:00:00",
      "zero-ego-day": "2026-12-07T12:00:00",
    });
    expect(merged.prs["power_hr_20m:a1"]).toEqual({
      id: "power_hr_20m:a1",
      type: "power_hr_20m",
      title: "Best 20-minute power",
      metricLabel: "240 W @ 140 bpm",
      achievedDateIso: "2026-12-07",
      activityId: "a1",
      unlockedAtIso: "2026-12-07T12:00:00",
    });
    expect(merged.prs["lowest_rhr_7d:2026-11-26"]?.unlockedAtIso).toBe(
      "2026-11-26T09:00:00",
    );
    expect(state).toEqual(defaultProgressState());

    // Nothing new: the exact same object comes back.
    expect(mergeDetectedLedger(merged, achievements, prs)).toBe(merged);

    // Existing dates win over later detections.
    const later = mergeDetectedLedger(
      merged,
      [achievement("actually-rested", "2027-01-01T12:00:00")],
      [pr("power_hr_20m:a1", "2027-01-01")],
    );
    expect(later).toBe(merged);
  });
});

describe("applyLedger", () => {
  it("keeps saved unlock dates and earned badges even when detection moves on", () => {
    const state: ProgressLedgerState = {
      version: 1,
      quest: QUEST,
      spentXp: 0,
      ownedBadgeIds: [],
      equippedBadgeId: null,
      streak: defaultStreakState(),
      achievements: {
        "actually-rested": "2026-11-08T12:00:00",
        "zero-ego-day": "2026-12-07T12:00:00",
      },
      prs: {
        "power_hr_20m:a1": {
          id: "power_hr_20m:a1",
          type: "power_hr_20m",
          title: "Best 20-minute power",
          metricLabel: "240 W @ 140 bpm",
          achievedDateIso: "2026-12-07",
          activityId: "a1",
          unlockedAtIso: "2026-12-07T12:00:00",
        },
        "fastest_5k_block:old": {
          id: "fastest_5k_block:old",
          type: "fastest_5k_block",
          title: "Fastest 5K block",
          metricLabel: "25:00 · 5:00 /km",
          achievedDateIso: "2026-10-01",
          unlockedAtIso: "2026-10-01T12:00:00",
        },
      },
    };
    const detectedAchievements = [
      achievement("actually-rested"),
      achievement("zero-ego-day", "2026-12-07T12:00:00"),
      achievement("negative-split", "2026-12-12T12:00:00"),
      achievement("consistency-anchor"),
    ];
    const detectedPrs = [
      pr("power_hr_20m:a1", "2026-12-07", {
        unlockedAtIso: "2026-12-07T12:00:00",
        metricLabel: "250 W @ 139 bpm",
      }),
      pr("lowest_rhr_7d:2026-11-26", "2026-11-26"),
    ];

    const applied = applyLedger(detectedAchievements, detectedPrs, state);
    const rested = applied.achievements.find(
      (item) => item.id === "actually-rested",
    );
    expect(rested?.unlockedAtIso).toBe("2026-11-08T12:00:00");
    expect(rested?.progress).toBe(1);
    expect(
      applied.achievements.find((item) => item.id === "negative-split")
        ?.unlockedAtIso,
    ).toBe("2026-12-12T12:00:00");
    expect(
      applied.achievements.find((item) => item.id === "consistency-anchor")
        ?.unlockedAtIso,
    ).toBeUndefined();

    expect(applied.prs.map((item) => item.id)).toEqual([
      "power_hr_20m:a1",
      "lowest_rhr_7d:2026-11-26",
      "fastest_5k_block:old",
    ]);
    expect(applied.prs.find((item) => item.id === "power_hr_20m:a1")).toMatchObject({
      metricLabel: "250 W @ 139 bpm",
      unlockedAtIso: "2026-12-07T12:00:00",
    });
    expect(applied.prs.find((item) => item.id === "lowest_rhr_7d:2026-11-26")?.unlockedAtIso).toBe(
      "2026-11-26T12:00:00",
    );
    expect(applied.prs.find((item) => item.id === "fastest_5k_block:old")?.achievedDateIso).toBe(
      "2026-10-01",
    );
  });
});
