/**
 * Avatar badge shop rules. XP is earned from training and spent here on
 * cosmetic badges that appear on the athlete's avatar. Everything stays on
 * this device in the Progress ledger.
 */

export const AVATAR_BADGES = [
  {
    id: "sprout",
    name: "Trail Sprout",
    description: "For the first steady weeks of a new training block.",
    costXp: 150,
    color: "#2f7d4f",
    icon: "sprout",
  },
  {
    id: "flame",
    name: "Campfire",
    description: "Showed up week after week and kept the habit warm.",
    costXp: 300,
    color: "#c2410c",
    icon: "flame",
  },
  {
    id: "star",
    name: "Rising Star",
    description: "Early mornings and sessions that started to click.",
    costXp: 400,
    color: "#b7791f",
    icon: "star",
  },
  {
    id: "zap",
    name: "Live Wire",
    description: "Sharp sessions and fast finishes.",
    costXp: 450,
    color: "#b45309",
    icon: "zap",
  },
  {
    id: "mountain",
    name: "Ridge Runner",
    description: "Long days out and big climbs.",
    costXp: 650,
    color: "#0f766e",
    icon: "mountain",
  },
  {
    id: "footprints",
    name: "Trailblazer",
    description: "Miles on foot, one steady step after another.",
    costXp: 750,
    color: "#6d28d9",
    icon: "footprints",
  },
  {
    id: "heart",
    name: "Easy Does It",
    description: "Kept easy days truly easy and let recovery work.",
    costXp: 850,
    color: "#be123c",
    icon: "heart",
  },
  {
    id: "bike",
    name: "Pedal Power",
    description: "Hours in the saddle and watts that kept coming.",
    costXp: 950,
    color: "#0369a1",
    icon: "bike",
  },
  {
    id: "shield",
    name: "Recovery Guard",
    description: "Protected rest as carefully as hard training.",
    costXp: 1100,
    color: "#1d4ed8",
    icon: "shield",
  },
  {
    id: "waves",
    name: "Deep End",
    description: "Calm breathing and steady laps in the water.",
    costXp: 1250,
    color: "#0e7490",
    icon: "waves",
  },
  {
    id: "rocket",
    name: "Launch Mode",
    description: "A training block that finally took off.",
    costXp: 1400,
    color: "#4338ca",
    icon: "rocket",
  },
  {
    id: "crown",
    name: "Golden Week",
    description: "A long run of strong, consistent weeks.",
    costXp: 1500,
    color: "#a16207",
    icon: "crown",
  },
  {
    id: "compass",
    name: "True North",
    description: "Stuck to the plan without losing the fun.",
    costXp: 1800,
    color: "#4d7c0f",
    icon: "compass",
  },
  {
    id: "sparkles",
    name: "Peak Form",
    description: "Fitness, rest, and patience all in one place.",
    costXp: 2200,
    color: "#be185d",
    icon: "sparkles",
  },
  {
    id: "gem",
    name: "Hidden Gem",
    description: "The quiet wins nobody else sees.",
    costXp: 2800,
    color: "#6d28d9",
    icon: "gem",
  },
  {
    id: "trophy",
    name: "Hall of Tempo",
    description: "For athletes who made consistency a craft.",
    costXp: 3500,
    color: "#92400e",
    icon: "trophy",
  },
] as const;

/**
 * Ring styles for equipped badges. Each price step adds polish to the ring
 * that wraps the avatar: solid, soft glow, gradient, animated prism, and a
 * spinning legend ring with an aura.
 */
export const BADGE_RING_TIERS = [
  { id: "solid", name: "Solid ring", minCostXp: 0 },
  { id: "glow", name: "Glow ring", minCostXp: 600 },
  { id: "gradient", name: "Gradient ring", minCostXp: 1100 },
  { id: "prism", name: "Prism ring", minCostXp: 1800 },
  { id: "legend", name: "Legend ring", minCostXp: 2800 },
] as const;

export type AvatarBadge = (typeof AVATAR_BADGES)[number];
export type AvatarBadgeId = AvatarBadge["id"];
export type AvatarBadgeIcon = AvatarBadge["icon"];
export type BadgeRingTier = (typeof BADGE_RING_TIERS)[number];
export type BadgeRingTierId = BadgeRingTier["id"];

/** Ring tier for a badge cost. Higher costs never get a lower tier. */
export function getBadgeRingTier(costXp: number): BadgeRingTier {
  let tier: BadgeRingTier = BADGE_RING_TIERS[0];
  for (const candidate of BADGE_RING_TIERS) {
    if (costXp >= candidate.minCostXp) tier = candidate;
  }
  return tier;
}

export type BadgeShopState = {
  /** XP already spent on avatar badges. Never negative. */
  spentXp: number;
  ownedBadgeIds: AvatarBadgeId[];
  equippedBadgeId: AvatarBadgeId | null;
};

export function defaultBadgeShopState(): BadgeShopState {
  return { spentXp: 0, ownedBadgeIds: [], equippedBadgeId: null };
}

const BADGE_BY_ID = new Map<string, AvatarBadge>(
  AVATAR_BADGES.map((badge) => [badge.id, badge]),
);

export function isAvatarBadgeId(value: unknown): value is AvatarBadgeId {
  return typeof value === "string" && BADGE_BY_ID.has(value);
}

export function getAvatarBadge(id: string | null | undefined): AvatarBadge | null {
  if (typeof id !== "string") return null;
  return BADGE_BY_ID.get(id) ?? null;
}

/** Keep only known badge ids, in stored order, with no duplicates. */
export function normalizeOwnedBadgeIds(
  value: readonly unknown[],
): AvatarBadgeId[] {
  const seen = new Set<AvatarBadgeId>();
  const result: AvatarBadgeId[] = [];
  for (const raw of value) {
    if (!isAvatarBadgeId(raw) || seen.has(raw)) continue;
    seen.add(raw);
    result.push(raw);
  }
  return result;
}

/** XP left to spend. Lifetime XP still drives rank. */
export function getAvailableXp(totalXp: number, spentXp: number): number {
  const lifetime = Number.isFinite(totalXp) ? Math.max(0, Math.floor(totalXp)) : 0;
  const spent = Number.isFinite(spentXp) ? Math.max(0, Math.floor(spentXp)) : 0;
  return Math.max(0, lifetime - spent);
}

export type BadgePurchaseFailure =
  | "unknown_badge"
  | "already_owned"
  | "insufficient_xp";

export type BadgePurchaseCheck =
  | { ok: true; badge: AvatarBadge }
  | {
      ok: false;
      reason: BadgePurchaseFailure;
      shortfall?: number;
    };

/** Check whether a badge can be bought with the current available XP. */
export function checkBadgePurchase(
  state: BadgeShopState,
  badgeId: string,
  totalXp: number,
): BadgePurchaseCheck {
  const badge = getAvatarBadge(badgeId);
  if (!badge) return { ok: false, reason: "unknown_badge" };
  if (state.ownedBadgeIds.includes(badge.id)) {
    return { ok: false, reason: "already_owned" };
  }
  const available = getAvailableXp(totalXp, state.spentXp);
  if (available < badge.costXp) {
    return {
      ok: false,
      reason: "insufficient_xp",
      shortfall: badge.costXp - available,
    };
  }
  return { ok: true, badge };
}

export type BadgePurchaseResult =
  | { ok: true; state: BadgeShopState; badge: AvatarBadge }
  | { ok: false; reason: BadgePurchaseFailure; shortfall?: number };

/**
 * Buy a badge and equip it right away. Returns a new state object and never
 * mutates the input. XP cannot go negative.
 */
export function purchaseBadge(
  state: BadgeShopState,
  badgeId: string,
  totalXp: number,
): BadgePurchaseResult {
  const check = checkBadgePurchase(state, badgeId, totalXp);
  if (!check.ok) {
    return {
      ok: false,
      reason: check.reason,
      ...(check.shortfall !== undefined ? { shortfall: check.shortfall } : {}),
    };
  }
  return {
    ok: true,
    badge: check.badge,
    state: {
      spentXp: state.spentXp + check.badge.costXp,
      ownedBadgeIds: [...state.ownedBadgeIds, check.badge.id],
      equippedBadgeId: check.badge.id,
    },
  };
}

export type BadgeEquipFailure = "unknown_badge" | "not_owned";

export type BadgeEquipResult =
  | { ok: true; state: BadgeShopState }
  | { ok: false; reason: BadgeEquipFailure };

/**
 * Equip an owned badge, or pass null to show no badge. Returns the same state
 * object when nothing changes.
 */
export function equipBadge(
  state: BadgeShopState,
  badgeId: string | null,
): BadgeEquipResult {
  if (badgeId === null) {
    if (state.equippedBadgeId === null) return { ok: true, state };
    return { ok: true, state: { ...state, equippedBadgeId: null } };
  }
  if (!isAvatarBadgeId(badgeId)) {
    return { ok: false, reason: "unknown_badge" };
  }
  if (!state.ownedBadgeIds.includes(badgeId)) {
    return { ok: false, reason: "not_owned" };
  }
  if (state.equippedBadgeId === badgeId) return { ok: true, state };
  return { ok: true, state: { ...state, equippedBadgeId: badgeId } };
}
