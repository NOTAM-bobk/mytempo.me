import { describe, expect, it } from "vitest";
import { addDays } from "@/lib/date-keys";
import {
  defaultProgressState,
  parseProgressState,
  serializeProgressState,
} from "@/lib/progress/ledger";
import {
  STREAK_SHOP_ITEMS,
  WEEKLY_FREE_STREAK_FREEZES,
  defaultStreakState,
  getActiveWeekFreezeUntil,
  getStreakShopItem,
  previewActivityStreak,
  purchaseStreakFreeze,
  syncActivityStreak,
  syncLedgerActivityStreak,
  type StreakState,
} from "@/lib/progress/streak";
import { makeActivity } from "./helpers/progress-fixtures";

const TODAY = "2026-12-20"; // Sunday; week starts Monday 2026-12-14.

function activity(day: string, id = `activity-${day}`) {
  return makeActivity({
    id,
    startDateLocal: `${day}T07:00:00`,
    startDate: `${day}T12:00:00Z`,
  });
}

function activitiesOn(...days: string[]) {
  return days.map((day) => activity(day));
}

function seeded(overrides: Partial<StreakState> = {}): StreakState {
  return {
    ...defaultStreakState(),
    initialized: true,
    weekFreezes: 0,
    dayFreezes: 0,
    ...overrides,
  };
}

describe("activity streak seeding", () => {
  it("counts consecutive activity days through today and grants two free freezes", () => {
    const state = syncActivityStreak(
      defaultStreakState(),
      activitiesOn("2026-12-17", "2026-12-18", "2026-12-19", TODAY),
      TODAY,
    );

    expect(state).toMatchObject({
      initialized: true,
      current: 4,
      longest: 4,
      lastActiveDay: TODAY,
      lastRolledDay: "2026-12-19",
      lastFreeGrantWeek: "2026-12-14",
      dayFreezes: WEEKLY_FREE_STREAK_FREEZES,
      weekFreezes: 0,
      weekFreezeUntil: null,
      frozenDays: [],
    });
  });

  it("returns the same object when nothing changed", () => {
    const first = syncActivityStreak(
      defaultStreakState(),
      activitiesOn("2026-12-18", "2026-12-19"),
      TODAY,
    );
    const second = syncActivityStreak(
      first,
      activitiesOn("2026-12-18", "2026-12-19"),
      TODAY,
    );
    expect(second).toBe(first);
    expect(second.current).toBe(2);
    expect(second.lastActiveDay).toBe("2026-12-19");
  });

  it("auto-uses a freeze when yesterday was missed but keeps today open", () => {
    const state = syncActivityStreak(
      defaultStreakState(),
      activitiesOn("2026-12-17", "2026-12-18"),
      TODAY,
    );

    expect(state.current).toBe(2);
    expect(state.lastActiveDay).toBe("2026-12-18");
    expect(state.lastRolledDay).toBe("2026-12-19");
    expect(state.dayFreezes).toBe(1);
    expect(state.frozenDays).toEqual(["2026-12-19"]);
  });

  it("does not spend freezes when the recent gap is too large", () => {
    const state = syncActivityStreak(
      defaultStreakState(),
      activitiesOn("2026-12-15"),
      TODAY,
    );

    expect(state.current).toBe(0);
    expect(state.longest).toBe(0);
    expect(state.lastActiveDay).toBeNull();
    expect(state.dayFreezes).toBe(WEEKLY_FREE_STREAK_FREEZES);
    expect(state.frozenDays).toEqual([]);
  });

  it("only uses a seeded Week Freeze for days after it starts", () => {
    const state = syncActivityStreak(
      { ...defaultStreakState(), weekFreezes: 1 },
      activitiesOn("2026-12-09", "2026-12-18"),
      TODAY,
    );

    // Starting at Dec 9 would spend both day freezes and the Week Freeze, then
    // break on Dec 19. The surviving streak is just Dec 18, with Dec 19 frozen.
    expect(state.current).toBe(1);
    expect(state.lastActiveDay).toBe("2026-12-18");
    expect(state.dayFreezes).toBe(1);
    expect(state.weekFreezes).toBe(1);
    expect(state.frozenDays).toEqual(["2026-12-19"]);
  });

  it("keeps a seeded Week Freeze active across later missed days", () => {
    const state = syncActivityStreak(
      { ...defaultStreakState(), weekFreezes: 1 },
      activitiesOn("2026-12-12", "2026-12-15"),
      "2026-12-17",
    );

    expect(state.current).toBe(2);
    expect(state.dayFreezes).toBe(0);
    expect(state.weekFreezes).toBe(0);
    expect(state.weekFreezeUntil).toBe("2026-12-22");
    expect(state.frozenDays).toEqual([
      "2026-12-13",
      "2026-12-14",
      "2026-12-16",
    ]);
  });

  it("ignores limited stubs and counts multiple activities on one day once", () => {
    const state = syncActivityStreak(
      defaultStreakState(),
      [
        activity("2026-12-19", "a1"),
        activity("2026-12-19", "a2"),
        makeActivity({
          id: "stub",
          startDateLocal: "2026-12-18T07:00:00",
          limited: true,
        }),
        activity(TODAY, "a3"),
      ],
      TODAY,
    );
    expect(state.current).toBe(2);
    expect(state.longest).toBe(2);
  });

  it("does not double-count an activity day when it becomes yesterday", () => {
    const seededToday = syncActivityStreak(
      defaultStreakState(),
      activitiesOn("2026-12-19", TODAY),
      TODAY,
    );
    expect(seededToday.current).toBe(2);

    const nextDay = syncActivityStreak(
      seededToday,
      activitiesOn("2026-12-19", TODAY),
      "2026-12-21",
    );
    expect(nextDay.current).toBe(2);
    expect(nextDay.longest).toBe(2);
    expect(nextDay.lastRolledDay).toBe(TODAY);
    expect(nextDay.frozenDays).toEqual([]);
    expect(nextDay.dayFreezes).toBe(WEEKLY_FREE_STREAK_FREEZES * 2);
  });
});

describe("streak freezes and weekly grants", () => {
  it("uses one Streak Freeze per missed day and breaks when none remain", () => {
    let state = syncActivityStreak(
      defaultStreakState(),
      activitiesOn("2026-12-17", "2026-12-18", "2026-12-19"),
      TODAY,
    );
    expect(state.current).toBe(3);
    expect(state.dayFreezes).toBe(2);

    // Monday: Sunday was missed (one freeze), then two more free freezes arrive.
    state = syncActivityStreak(
      state,
      activitiesOn("2026-12-17", "2026-12-18", "2026-12-19"),
      "2026-12-21",
    );
    expect(state).toMatchObject({
      current: 3,
      dayFreezes: 3,
      lastFreeGrantWeek: "2026-12-21",
      lastRolledDay: "2026-12-20",
      frozenDays: ["2026-12-20"],
    });

    state = syncActivityStreak(
      state,
      activitiesOn("2026-12-17", "2026-12-18", "2026-12-19"),
      "2026-12-22",
    );
    expect(state.current).toBe(3);
    expect(state.dayFreezes).toBe(2);

    state = syncActivityStreak(
      state,
      activitiesOn("2026-12-17", "2026-12-18", "2026-12-19"),
      "2026-12-23",
    );
    state = syncActivityStreak(
      state,
      activitiesOn("2026-12-17", "2026-12-18", "2026-12-19"),
      "2026-12-24",
    );
    expect(state.current).toBe(3);
    expect(state.dayFreezes).toBe(0);

    state = syncActivityStreak(
      state,
      activitiesOn("2026-12-17", "2026-12-18", "2026-12-19"),
      "2026-12-25",
    );
    expect(state.current).toBe(0);
    expect(state.longest).toBe(3);
    expect(state.frozenDays).toEqual([
      "2026-12-20",
      "2026-12-21",
      "2026-12-22",
      "2026-12-23",
    ]);
  });

  it("grants two free freezes for every Monday week that passed", () => {
    const state = syncActivityStreak(
      seeded({
        current: 1,
        longest: 1,
        lastActiveDay: "2026-12-27",
        lastRolledDay: "2026-12-27",
        lastFreeGrantWeek: "2026-12-07",
        dayFreezes: 0,
        weekFreezes: 0,
      }),
      activitiesOn("2026-12-27"),
      "2026-12-28",
    );

    // Dec 14, Dec 21, and Dec 28 are three Monday grants.
    expect(state.dayFreezes).toBe(WEEKLY_FREE_STREAK_FREEZES * 3);
    expect(state.lastFreeGrantWeek).toBe("2026-12-28");
    expect(state.current).toBe(1);
  });

  it("uses Streak Freezes before a Week Freeze", () => {
    const start = seeded({
      current: 2,
      longest: 2,
      lastActiveDay: TODAY,
      lastRolledDay: TODAY,
      lastFreeGrantWeek: "2026-12-21",
      dayFreezes: 1,
      weekFreezes: 1,
    });

    const firstMiss = syncActivityStreak(start, [], "2026-12-22");
    expect(firstMiss.current).toBe(2);
    expect(firstMiss.lastRolledDay).toBe("2026-12-21");
    expect(firstMiss.dayFreezes).toBe(0);
    expect(firstMiss.weekFreezes).toBe(1);
    expect(firstMiss.weekFreezeUntil).toBeNull();
    expect(firstMiss.frozenDays).toEqual(["2026-12-21"]);

    const secondMiss = syncActivityStreak(firstMiss, [], "2026-12-23");
    expect(secondMiss.current).toBe(2);
    expect(secondMiss.dayFreezes).toBe(0);
    expect(secondMiss.weekFreezes).toBe(0);
    expect(secondMiss.weekFreezeUntil).toBe("2026-12-28");
    expect(secondMiss.frozenDays).toEqual(["2026-12-21", "2026-12-22"]);
  });

  it("auto-uses a Week Freeze for seven missed days, then breaks on the eighth", () => {
    let state = seeded({
      current: 2,
      longest: 4,
      lastActiveDay: TODAY,
      lastRolledDay: TODAY,
      // Isolate the Week Freeze from the Monday free-freeze grant so the
      // seventh covered day is followed by an uncovered missed day.
      lastFreeGrantWeek: "2026-12-28",
      dayFreezes: 0,
      weekFreezes: 1,
    });

    state = syncActivityStreak(state, [], "2026-12-22");
    expect(state.weekFreezes).toBe(0);
    expect(state.weekFreezeUntil).toBe("2026-12-27");
    expect(state.frozenDays).toEqual(["2026-12-21"]);

    // Days 22 through 27 are covered by the active Week Freeze.
    for (const day of [
      "2026-12-23",
      "2026-12-24",
      "2026-12-25",
      "2026-12-26",
      "2026-12-27",
      "2026-12-28",
    ]) {
      state = syncActivityStreak(state, [], day);
      expect(state.current).toBe(2);
    }
    expect(state.frozenDays).toEqual([
      "2026-12-21",
      "2026-12-22",
      "2026-12-23",
      "2026-12-24",
      "2026-12-25",
      "2026-12-26",
      "2026-12-27",
    ]);

    state = syncActivityStreak(state, [], "2026-12-29");
    expect(state.current).toBe(0);
    expect(state.longest).toBe(4);
    expect(state.weekFreezeUntil).toBeNull();
  });

  it("keeps counting active days while a Week Freeze is active", () => {
    let state = seeded({
      current: 2,
      longest: 2,
      lastActiveDay: TODAY,
      lastRolledDay: TODAY,
      lastFreeGrantWeek: "2026-12-21",
      weekFreezes: 1,
    });
    state = syncActivityStreak(state, [], "2026-12-22");
    expect(state.weekFreezeUntil).toBe("2026-12-27");

    state = syncActivityStreak(
      state,
      activitiesOn("2026-12-24"),
      "2026-12-24",
    );
    expect(state.current).toBe(3);
    expect(state.lastActiveDay).toBe("2026-12-24");
    expect(state.weekFreezeUntil).toBe("2026-12-27");

    state = syncActivityStreak(
      state,
      activitiesOn("2026-12-24"),
      "2026-12-25",
    );
    expect(state.current).toBe(3);
    expect(state.lastActiveDay).toBe("2026-12-24");
  });

  it("starts a new streak after a break and keeps the best streak", () => {
    let state = seeded({
      current: 5,
      longest: 5,
      lastActiveDay: "2026-12-15",
      lastRolledDay: "2026-12-15",
      lastFreeGrantWeek: "2026-12-14",
      dayFreezes: 0,
      weekFreezes: 0,
    });

    state = syncActivityStreak(state, [], "2026-12-17");
    expect(state.current).toBe(0);
    expect(state.longest).toBe(5);

    state = syncActivityStreak(
      state,
      activitiesOn("2026-12-17"),
      "2026-12-17",
    );
    expect(state.current).toBe(1);
    expect(state.longest).toBe(5);
    expect(state.lastActiveDay).toBe("2026-12-17");
  });

  it("reports an active Week Freeze only through its coverage window", () => {
    const state = seeded({ weekFreezeUntil: "2026-12-27" });
    expect(getActiveWeekFreezeUntil(state, "2026-12-27")).toBe("2026-12-27");
    expect(getActiveWeekFreezeUntil(state, "2026-12-28")).toBeNull();
    expect(getActiveWeekFreezeUntil(state, null)).toBeNull();
  });
});

describe("account menu streak preview", () => {
  it("previews missed days and weekly grants without changing stored state", () => {
    const stored = seeded({
      current: 2,
      longest: 2,
      lastActiveDay: TODAY,
      lastRolledDay: TODAY,
      lastFreeGrantWeek: "2026-12-14",
      dayFreezes: 2,
    });
    const before = structuredClone(stored);

    const preview = previewActivityStreak(stored, "2026-12-22");
    expect(preview.current).toBe(2);
    // Monday's two free freezes arrive first, then one covers Monday itself.
    expect(preview.dayFreezes).toBe(3);
    expect(preview.lastFreeGrantWeek).toBe("2026-12-21");
    expect(preview.frozenDays).toEqual(["2026-12-21"]);
    expect(preview.lastRolledDay).toBe("2026-12-21");
    expect(stored).toEqual(before);
  });

  it("shows a broken streak from finished days but keeps today open", () => {
    const stored = seeded({
      current: 2,
      longest: 2,
      lastActiveDay: TODAY,
      lastRolledDay: TODAY,
      lastFreeGrantWeek: "2026-12-21",
      dayFreezes: 0,
    });

    // Monday: Sunday (today) has not finished yet.
    expect(previewActivityStreak(stored, "2026-12-21").current).toBe(2);
    // Tuesday: Sunday is now a finished missed day with no freeze, while
    // Monday (the new "today") is still open.
    expect(previewActivityStreak(stored, "2026-12-22").current).toBe(0);
  });

  it("returns uninitialized state unchanged", () => {
    const fresh = defaultStreakState();
    expect(previewActivityStreak(fresh, TODAY)).toBe(fresh);
  });
});

describe("streak freeze shop", () => {
  it("offers a single-day freeze and a more expensive Week Freeze", () => {
    expect(STREAK_SHOP_ITEMS).toHaveLength(2);
    const day = getStreakShopItem("streak-freeze");
    const week = getStreakShopItem("week-freeze");
    expect(day).toMatchObject({ daysCovered: 1, costXp: 120 });
    expect(week).toMatchObject({ daysCovered: 7, costXp: 600 });
    expect(week!.costXp).toBeGreaterThan(day!.costXp);
    expect(getStreakShopItem("ghost")).toBeNull();
  });

  it("buys freezes with available XP and leaves badges and lifetime XP intact", () => {
    const state = {
      spentXp: 0,
      streak: seeded({ dayFreezes: 2, weekFreezes: 0 }),
    };
    const day = purchaseStreakFreeze(state, "streak-freeze", 1_000);
    expect(day.ok).toBe(true);
    if (!day.ok) return;
    expect(day.spentXp).toBe(120);
    expect(day.streak.dayFreezes).toBe(3);
    expect(day.streak.weekFreezes).toBe(0);
    expect(state.spentXp).toBe(0);

    const week = purchaseStreakFreeze(
      { spentXp: day.spentXp, streak: day.streak },
      "week-freeze",
      1_000,
    );
    expect(week.ok).toBe(true);
    if (!week.ok) return;
    expect(week.spentXp).toBe(720);
    expect(week.streak.dayFreezes).toBe(3);
    expect(week.streak.weekFreezes).toBe(1);
  });

  it("rejects purchases with too little available XP or an unknown item", () => {
    const state = {
      spentXp: 500,
      streak: seeded({ dayFreezes: 1 }),
    };
    expect(purchaseStreakFreeze(state, "streak-freeze", 600)).toEqual({
      ok: false,
      reason: "insufficient_xp",
      shortfall: 20,
    });
    expect(purchaseStreakFreeze(state, "week-freeze", 1_000)).toEqual({
      ok: false,
      reason: "insufficient_xp",
      shortfall: 100,
    });
    expect(purchaseStreakFreeze(state, "ghost", 1_000)).toEqual({
      ok: false,
      reason: "unknown_item",
    });
    expect(state.streak.dayFreezes).toBe(1);
  });

  it("adds bought freezes to the progress ledger and syncs it together", () => {
    const ledger = defaultProgressState();
    const synced = syncLedgerActivityStreak(
      ledger,
      activitiesOn("2026-12-19", TODAY),
      TODAY,
    );
    expect(synced).not.toBe(ledger);
    expect(synced.streak.current).toBe(2);
    expect(syncLedgerActivityStreak(synced, activitiesOn("2026-12-19", TODAY), TODAY)).toBe(
      synced,
    );

    const bought = purchaseStreakFreeze(synced, "week-freeze", 5_000);
    expect(bought.ok).toBe(true);
    if (!bought.ok) return;
    const next = {
      ...synced,
      spentXp: bought.spentXp,
      streak: bought.streak,
    };
    const parsed = parseProgressState(serializeProgressState(next));
    expect(parsed.spentXp).toBe(600);
    expect(parsed.streak.weekFreezes).toBe(1);
    expect(parsed.streak.current).toBe(2);
  });

  it("cleans malformed streak data without discarding the rest of the ledger", () => {
    const parsed = parseProgressState(
      JSON.stringify({
        version: 1,
        spentXp: 300,
        ownedBadgeIds: ["flame"],
        equippedBadgeId: "flame",
        streak: {
          initialized: true,
          current: -4,
          longest: 2,
          lastActiveDay: "not-a-day",
          lastRolledDay: "2026-12-19",
          lastFreeGrantWeek: null,
          dayFreezes: 3.9,
          weekFreezes: -2,
          weekFreezeUntil: "nope",
          frozenDays: ["bad", "2026-12-18", "2026-12-18", 9],
        },
      }),
    );
    expect(parsed.spentXp).toBe(300);
    expect(parsed.ownedBadgeIds).toEqual(["flame"]);
    expect(parsed.equippedBadgeId).toBe("flame");
    expect(parsed.streak).toMatchObject({
      initialized: true,
      current: 0,
      longest: 2,
      lastActiveDay: null,
      lastRolledDay: "2026-12-19",
      dayFreezes: 3,
      weekFreezes: 0,
      weekFreezeUntil: null,
      frozenDays: ["2026-12-18"],
    });

    const weird = parseProgressState(
      JSON.stringify({
        version: 1,
        spentXp: 150,
        ownedBadgeIds: ["zap"],
        equippedBadgeId: "zap",
        streak: "oops",
      }),
    );
    expect(weird.spentXp).toBe(150);
    expect(weird.equippedBadgeId).toBe("zap");
    expect(weird.streak).toEqual(defaultStreakState());
  });

  it("keeps purchased freezes when the streak initializes later", () => {
    const bought = purchaseStreakFreeze(
      { spentXp: 0, streak: defaultStreakState() },
      "streak-freeze",
      1_000,
    );
    expect(bought.ok).toBe(true);
    if (!bought.ok) return;
    const state = syncActivityStreak(
      bought.streak,
      activitiesOn(addDays(TODAY, -1)),
      TODAY,
    );
    expect(state.current).toBe(1);
    expect(state.dayFreezes).toBe(1 + WEEKLY_FREE_STREAK_FREEZES);
  });
});
