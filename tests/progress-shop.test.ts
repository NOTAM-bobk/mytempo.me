import { describe, expect, it } from "vitest";
import { addDays } from "@/lib/date-keys";
import {
  demoActivities,
  demoActivityZoneSummaries,
  demoTodayKey,
  demoWellnessRange,
} from "@/lib/demo/data";
import {
  defaultProgressState,
  parseProgressState,
  serializeProgressState,
} from "@/lib/progress/ledger";
import { detectSilentPrs } from "@/lib/progress/silentPrs";
import {
  AVATAR_BADGES,
  BADGE_RING_TIERS,
  checkBadgePurchase,
  defaultBadgeShopState,
  equipBadge,
  getAvatarBadge,
  getAvailableXp,
  getBadgeRingTier,
  isAvatarBadgeId,
  normalizeOwnedBadgeIds,
  purchaseBadge,
  type BadgeShopState,
} from "@/lib/progress/shop";

const FLAME_COST = getAvatarBadge("flame")!.costXp;
const ZAP_COST = getAvatarBadge("zap")!.costXp;
const CROWN_COST = getAvatarBadge("crown")!.costXp;

describe("avatar badge catalog", () => {
  it("has at least 14 badges with unique ids, icons, positive costs, and valid colors", () => {
    expect(AVATAR_BADGES.length).toBeGreaterThanOrEqual(14);
    const ids = AVATAR_BADGES.map((badge) => badge.id);
    expect(new Set(ids).size).toBe(ids.length);
    const icons = AVATAR_BADGES.map((badge) => badge.icon);
    expect(new Set(icons).size).toBe(icons.length);
    const names = AVATAR_BADGES.map((badge) => badge.name);
    expect(new Set(names).size).toBe(names.length);
    const costs = AVATAR_BADGES.map((badge) => badge.costXp);
    for (let index = 1; index < costs.length; index += 1) {
      expect(costs[index]!).toBeGreaterThan(costs[index - 1]!);
    }
    for (const badge of AVATAR_BADGES) {
      expect(isAvatarBadgeId(badge.id)).toBe(true);
      expect(badge.costXp).toBeGreaterThan(0);
      expect(badge.color).toMatch(/^#[0-9a-f]{6}$/i);
      expect(badge.name.length).toBeGreaterThan(0);
      expect(badge.description.length).toBeGreaterThan(0);
    }
    expect(getAvatarBadge("flame")?.name).toBe("Campfire");
    expect(getAvatarBadge("not-a-badge")).toBeNull();
    expect(getAvatarBadge(null)).toBeNull();
  });

  it("assigns a ring tier that rises with badge cost", () => {
    const thresholds = BADGE_RING_TIERS.map((tier) => tier.minCostXp);
    expect(thresholds[0]).toBe(0);
    for (let index = 1; index < thresholds.length; index += 1) {
      expect(thresholds[index]!).toBeGreaterThan(thresholds[index - 1]!);
    }
    let previousIndex = 0;
    for (const badge of AVATAR_BADGES) {
      const tier = getBadgeRingTier(badge.costXp);
      const index = BADGE_RING_TIERS.findIndex((item) => item.id === tier.id);
      expect(index).toBeGreaterThanOrEqual(previousIndex);
      previousIndex = index;
    }
    const tiersUsed = new Set(
      AVATAR_BADGES.map((badge) => getBadgeRingTier(badge.costXp).id),
    );
    expect(tiersUsed.size).toBe(BADGE_RING_TIERS.length);
    expect(getBadgeRingTier(getAvatarBadge("sprout")!.costXp).id).toBe("solid");
    expect(getBadgeRingTier(getAvatarBadge("mountain")!.costXp).id).toBe("glow");
    expect(getBadgeRingTier(getAvatarBadge("shield")!.costXp).id).toBe("gradient");
    expect(getBadgeRingTier(getAvatarBadge("compass")!.costXp).id).toBe("prism");
    expect(getBadgeRingTier(getAvatarBadge("trophy")!.costXp).id).toBe("legend");
  });

  it("normalizes owned badge ids and keeps only known badges", () => {
    expect(
      normalizeOwnedBadgeIds(["flame", "ghost", "flame", 7, "crown"]),
    ).toEqual(["flame", "crown"]);
  });
});

describe("XP balance and purchases", () => {
  it("subtracts spent XP from lifetime XP without going negative", () => {
    expect(getAvailableXp(1000, 0)).toBe(1000);
    expect(getAvailableXp(1000, 450)).toBe(550);
    expect(getAvailableXp(300, 450)).toBe(0);
    expect(getAvailableXp(-100, 0)).toBe(0);
    expect(getAvailableXp(1000.9, 100.2)).toBe(900);
  });

  it("buys a badge, spends XP, and equips it", () => {
    const initial = defaultBadgeShopState();
    const check = checkBadgePurchase(initial, "flame", 1000);
    expect(check.ok).toBe(true);

    const result = purchaseBadge(initial, "flame", 1000);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.badge.id).toBe("flame");
    expect(result.state).toEqual({
      spentXp: FLAME_COST,
      ownedBadgeIds: ["flame"],
      equippedBadgeId: "flame",
    });
    expect(initial).toEqual(defaultBadgeShopState());
  });

  it("rejects a purchase when available XP is too low", () => {
    const state: BadgeShopState = {
      spentXp: 400,
      ownedBadgeIds: ["flame"],
      equippedBadgeId: "flame",
    };
    const totalXp = 400 + CROWN_COST - 25;
    const check = checkBadgePurchase(state, "crown", totalXp);
    expect(check).toEqual({
      ok: false,
      reason: "insufficient_xp",
      shortfall: 25,
    });
    const result = purchaseBadge(state, "crown", totalXp);
    expect(result).toEqual({
      ok: false,
      reason: "insufficient_xp",
      shortfall: 25,
    });
    expect(state.ownedBadgeIds).toEqual(["flame"]);
  });

  it("rejects buying the same badge twice or an unknown badge", () => {
    const state: BadgeShopState = {
      spentXp: FLAME_COST,
      ownedBadgeIds: ["flame"],
      equippedBadgeId: "flame",
    };
    expect(purchaseBadge(state, "flame", 5000)).toEqual({
      ok: false,
      reason: "already_owned",
    });
    expect(purchaseBadge(state, "ghost", 5000)).toEqual({
      ok: false,
      reason: "unknown_badge",
    });
  });

  it("buys several badges in order and keeps the total within lifetime XP", () => {
    const totalXp = FLAME_COST + ZAP_COST + 50;
    let state = defaultBadgeShopState();
    const first = purchaseBadge(state, "flame", totalXp);
    expect(first.ok).toBe(true);
    if (!first.ok) return;
    state = first.state;
    const second = purchaseBadge(state, "zap", totalXp);
    expect(second.ok).toBe(true);
    if (!second.ok) return;
    state = second.state;
    expect(state.spentXp).toBe(FLAME_COST + ZAP_COST);
    expect(state.equippedBadgeId).toBe("zap");
    expect(getAvailableXp(totalXp, state.spentXp)).toBe(50);

    const third = purchaseBadge(state, "sprout", totalXp);
    expect(third.ok).toBe(false);
    if (third.ok) return;
    expect(third.reason).toBe("insufficient_xp");
  });
});

describe("equipping badges", () => {
  it("equips only owned badges and can remove the badge", () => {
    const state: BadgeShopState = {
      spentXp: FLAME_COST + ZAP_COST,
      ownedBadgeIds: ["flame", "zap"],
      equippedBadgeId: "zap",
    };

    const notOwned = equipBadge(state, "crown");
    expect(notOwned).toEqual({ ok: false, reason: "not_owned" });
    const unknown = equipBadge(state, "ghost");
    expect(unknown).toEqual({ ok: false, reason: "unknown_badge" });

    const same = equipBadge(state, "zap");
    expect(same.ok && same.state).toBe(state);

    const switched = equipBadge(state, "flame");
    expect(switched.ok).toBe(true);
    if (!switched.ok) return;
    expect(switched.state.equippedBadgeId).toBe("flame");

    const removed = equipBadge(switched.state, null);
    expect(removed.ok).toBe(true);
    if (!removed.ok) return;
    expect(removed.state.equippedBadgeId).toBeNull();

    const removedAgain = equipBadge(removed.state, null);
    expect(removedAgain.ok && removedAgain.state).toBe(removed.state);
  });
});

describe("shop state in the progress ledger", () => {
  it("round-trips purchases through storage and keeps the defaults", () => {
    const totalXp = 2000;
    const bought = purchaseBadge(defaultBadgeShopState(), "crown", totalXp);
    expect(bought.ok).toBe(true);
    if (!bought.ok) return;

    const state = {
      ...defaultProgressState(),
      spentXp: bought.state.spentXp,
      ownedBadgeIds: bought.state.ownedBadgeIds,
      equippedBadgeId: bought.state.equippedBadgeId,
    };
    const parsed = parseProgressState(serializeProgressState(state));
    expect(parsed.spentXp).toBe(bought.state.spentXp);
    expect(parsed.ownedBadgeIds).toEqual(["crown"]);
    expect(parsed.equippedBadgeId).toBe("crown");
    expect(parsed).toEqual(state);
  });
});

describe("demo mode PRs", () => {
  it("detects realistic PRs from the deterministic demo data", () => {
    const today = demoTodayKey();
    const oldest = addDays(today, -84);
    const activities = demoActivities(oldest, today, today);
    const wellness = demoWellnessRange(oldest, today);
    const zoneSummaries = demoActivityZoneSummaries(oldest, today, today);
    const prs = detectSilentPrs({
      today,
      unitSystem: "metric",
      activities,
      wellness,
      garminDays: [],
      zoneSummaries,
    });
    const types = new Set(prs.map((pr) => pr.type));
    expect(prs.length).toBeGreaterThanOrEqual(5);
    expect(types.size).toBeGreaterThanOrEqual(6);
    expect(types.has("power_hr_20m")).toBe(true);
    expect(types.has("fastest_5k_block")).toBe(true);
    expect(types.has("fastest_10k_block")).toBe(true);
    expect(types.has("longest_run")).toBe(true);
    expect(types.has("longest_ride")).toBe(true);
    expect(types.has("biggest_climb")).toBe(true);
    expect(types.has("best_swim_pace")).toBe(true);
    expect(types.has("biggest_week")).toBe(true);
  });
});
