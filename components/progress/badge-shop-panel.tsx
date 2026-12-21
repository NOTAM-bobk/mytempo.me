"use client";

import { useState } from "react";
import {
  Bike,
  Check,
  Compass,
  Crown,
  Flame,
  Footprints,
  Gem,
  HeartPulse,
  Leaf,
  Mountain,
  Rocket,
  ShieldCheck,
  Snowflake,
  Sparkles,
  Star,
  Trophy,
  Waves,
  Zap,
  type LucideIcon,
} from "lucide-react";
import { AthleteAvatar } from "@/components/app/athlete-avatar";
import { Button } from "@/components/ui/button";
import { InlineAlert } from "@/components/ui/inline-alert";
import { formatDayShort } from "@/lib/calendar-format";
import type { DateKey } from "@/lib/date-keys";
import {
  AVATAR_BADGES,
  getAvatarBadge,
  getAvailableXp,
  getBadgeRingTier,
  type AvatarBadgeIcon,
  type AvatarBadgeId,
} from "@/lib/progress/shop";
import {
  getStreakShopItem,
  STREAK_SHOP_ITEMS,
  WEEKLY_FREE_STREAK_FREEZES,
  type StreakShopItemId,
} from "@/lib/progress/streak";
import { cn } from "@/lib/utils";

const BADGE_ICONS: Record<AvatarBadgeIcon, LucideIcon> = {
  sprout: Leaf,
  flame: Flame,
  star: Star,
  zap: Zap,
  mountain: Mountain,
  footprints: Footprints,
  heart: HeartPulse,
  bike: Bike,
  shield: ShieldCheck,
  waves: Waves,
  rocket: Rocket,
  crown: Crown,
  compass: Compass,
  sparkles: Sparkles,
  gem: Gem,
  trophy: Trophy,
};

type ShopMessage = { tone: "success" | "error"; text: string };

export type BuyBadgeResult =
  | { ok: true }
  | { ok: false; reason: string; shortfall?: number };

export type EquipBadgeResult =
  | { ok: true }
  | { ok: false; reason: string };

export type BuyFreezeResult =
  | { ok: true }
  | { ok: false; reason: string; shortfall?: number };

/**
 * Rewards shop. Earned XP buys Streak Freezes, the premium Week Freeze, and
 * cosmetic avatar badges. One owned badge can be equipped on the avatar in
 * the top bar and account menu.
 */
export function BadgeShopPanel({
  totalXp,
  spentXp,
  ownedBadgeIds,
  equippedBadgeId,
  dayFreezes,
  weekFreezes,
  weekFreezeUntil,
  today,
  onBuy,
  onEquip,
  onBuyFreeze,
}: {
  totalXp: number;
  spentXp: number;
  ownedBadgeIds: readonly AvatarBadgeId[];
  equippedBadgeId: AvatarBadgeId | null;
  dayFreezes: number;
  weekFreezes: number;
  weekFreezeUntil: DateKey | null;
  today: DateKey;
  onBuy: (badgeId: AvatarBadgeId, totalXp: number) => BuyBadgeResult;
  onEquip: (badgeId: AvatarBadgeId | null) => EquipBadgeResult;
  onBuyFreeze: (itemId: StreakShopItemId, totalXp: number) => BuyFreezeResult;
}) {
  const [message, setMessage] = useState<ShopMessage | null>(null);
  const availableXp = getAvailableXp(totalXp, spentXp);
  const equipped = getAvatarBadge(equippedBadgeId);
  const owned = new Set<string>(ownedBadgeIds);
  const activeWeekFreezeUntil =
    weekFreezeUntil && weekFreezeUntil >= today ? weekFreezeUntil : null;

  function handleBuy(badgeId: AvatarBadgeId) {
    const badge = getAvatarBadge(badgeId);
    if (!badge) return;
    const result = onBuy(badgeId, totalXp);
    if (result.ok) {
      setMessage({
        tone: "success",
        text: `Bought ${badge.name} and equipped it on your avatar.`,
      });
      return;
    }
    if (result.reason === "insufficient_xp") {
      setMessage({
        tone: "error",
        text: `You need ${
          result.shortfall ?? Math.max(0, badge.costXp - availableXp)
        } more XP to buy ${badge.name}.`,
      });
      return;
    }
    if (result.reason === "already_owned") {
      setMessage({
        tone: "error",
        text: `You already own ${badge.name}.`,
      });
      return;
    }
    setMessage({
      tone: "error",
      text: "That badge is not available. Refresh and try again.",
    });
  }

  function handleEquip(badgeId: AvatarBadgeId | null) {
    const badge = badgeId ? getAvatarBadge(badgeId) : null;
    const result = onEquip(badgeId);
    if (result.ok) {
      setMessage({
        tone: "success",
        text: badge
          ? `${badge.name} is now on your avatar.`
          : "Badge removed from your avatar.",
      });
      return;
    }
    setMessage({
      tone: "error",
      text: "That badge cannot be equipped. Buy it first, then try again.",
    });
  }

  function handleBuyFreeze(itemId: StreakShopItemId) {
    const item = getStreakShopItem(itemId);
    if (!item) return;
    const result = onBuyFreeze(itemId, totalXp);
    if (result.ok) {
      const nowOwned =
        (item.id === "streak-freeze" ? dayFreezes : weekFreezes) + 1;
      setMessage({
        tone: "success",
        text:
          item.id === "streak-freeze"
            ? `Bought 1 Streak Freeze. You now have ${nowOwned} ${
                nowOwned === 1 ? "freeze" : "freezes"
              } ready for missed days.`
            : `Bought 1 Week Freeze. You now have ${nowOwned} ${
                nowOwned === 1 ? "Week Freeze" : "Week Freezes"
              }, each covering 7 missed days in a row.`,
      });
      return;
    }
    if (result.reason === "insufficient_xp") {
      setMessage({
        tone: "error",
        text: `You need ${
          result.shortfall ?? Math.max(0, item.costXp - availableXp)
        } more XP to buy ${item.name}.`,
      });
      return;
    }
    setMessage({
      tone: "error",
      text: "That freeze is not available. Refresh and try again.",
    });
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
        <div className="min-w-0">
          <h3 className="text-sm font-semibold text-on-surface">
            Rewards shop
          </h3>
          <p className="mt-0.5 max-w-2xl text-sm leading-relaxed text-muted">
            Spend available XP on streak protection or a badge for your avatar.
            Freezes are used automatically; equipped badges show in the top bar
            and account menu.
          </p>
        </div>
        <div className="flex items-center gap-3 rounded-xl border border-outline bg-surface-muted/40 px-3.5 py-2.5">
          <AthleteAvatar size="lg" badgeId={equipped?.id ?? null} />
          <div className="min-w-0">
            <p className="text-[0.68rem] font-semibold uppercase tracking-[0.12em] text-muted">
              Available XP
            </p>
            <p className="tnum display-title text-[1.3rem] leading-tight text-on-surface">
              {availableXp.toLocaleString("en-US")}
              <span className="ml-1 text-xs font-medium text-muted">
                / {Math.max(0, Math.floor(totalXp)).toLocaleString("en-US")}{" "}
                lifetime
              </span>
            </p>
            <p className="mt-0.5 truncate text-xs text-muted">
              {equipped ? `Showing ${equipped.name}` : "No badge equipped"}
            </p>
          </div>
        </div>
      </div>

      <div aria-live="polite">
        {message ? (
          <InlineAlert tone={message.tone}>{message.text}</InlineAlert>
        ) : null}
      </div>

      <section aria-labelledby="streak-freezes-heading" className="space-y-3">
        <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-2">
          <div className="min-w-0">
            <h4
              id="streak-freezes-heading"
              className="text-sm font-semibold text-on-surface"
            >
              Streak freezes
            </h4>
            <p className="mt-0.5 max-w-2xl text-xs leading-relaxed text-muted">
              A freeze keeps your activity streak alive when you miss a day.
              You get {WEEKLY_FREE_STREAK_FREEZES} free Streak Freezes every
              Monday, and leftover freezes stay in your inventory.
            </p>
          </div>
          <p className="tnum inline-flex shrink-0 items-center gap-1.5 rounded-full bg-freeze-soft px-2.5 py-1 text-xs font-semibold text-freeze">
            <Snowflake aria-hidden="true" className="size-3.5" strokeWidth={2} />
            {dayFreezes} Streak · {weekFreezes} Week
          </p>
        </div>

        <ul className="grid gap-3 sm:grid-cols-2">
          {STREAK_SHOP_ITEMS.map((item) => {
            const isWeekFreeze = item.id === "week-freeze";
            const ownedCount = isWeekFreeze ? weekFreezes : dayFreezes;
            const shortfall = Math.max(0, item.costXp - availableXp);
            const affordable = shortfall === 0;

            return (
              <li
                key={item.id}
                className={cn(
                  "flex flex-col gap-3 rounded-xl border p-4",
                  isWeekFreeze
                    ? "border-[color-mix(in_oklab,var(--freeze)_35%,transparent)] bg-freeze-soft/35"
                    : "border-outline bg-surface-muted/25",
                )}
              >
                <div className="flex items-start gap-3">
                  <span
                    aria-hidden="true"
                    className={cn(
                      "grid size-10 shrink-0 place-items-center rounded-full ring-2 ring-surface",
                      isWeekFreeze
                        ? "bg-freeze text-surface"
                        : "bg-freeze-soft text-freeze",
                    )}
                  >
                    <Snowflake className="size-5" strokeWidth={2} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <h5 className="text-sm font-semibold text-on-surface">
                          {item.name}
                        </h5>
                        <span
                          className={cn(
                            "rounded-full px-1.5 py-0.5 text-[0.6rem] font-bold uppercase leading-none tracking-[0.08em]",
                            isWeekFreeze
                              ? "bg-freeze text-surface"
                              : "bg-surface text-muted ring-1 ring-outline",
                          )}
                        >
                          {isWeekFreeze
                            ? `${item.daysCovered}-day cover`
                            : "1 missed day"}
                        </span>
                      </div>
                      <span className="tnum text-xs font-semibold text-muted">
                        {item.costXp.toLocaleString("en-US")} XP
                      </span>
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-muted">
                      {item.description}
                    </p>
                  </div>
                </div>

                {isWeekFreeze ? (
                  <div
                    aria-hidden="true"
                    className="mt-3 flex items-center gap-1"
                  >
                    {Array.from({ length: item.daysCovered }, (_, index) => (
                      <span
                        key={index}
                        className={cn(
                          "h-1.5 flex-1 rounded-full",
                          activeWeekFreezeUntil || ownedCount > 0
                            ? "bg-freeze"
                            : "bg-freeze/25",
                        )}
                      />
                    ))}
                  </div>
                ) : null}

                <div className="mt-auto flex flex-wrap items-center justify-between gap-2 border-t border-outline/70 pt-3">
                  <span
                    className={cn(
                      "text-xs font-medium",
                      activeWeekFreezeUntil && isWeekFreeze
                        ? "text-freeze"
                        : "text-muted",
                    )}
                  >
                    {activeWeekFreezeUntil && isWeekFreeze
                      ? `Active through ${formatDayShort(activeWeekFreezeUntil)} · ${ownedCount} ready`
                      : ownedCount > 0
                        ? `${ownedCount} ready`
                        : affordable
                          ? "Ready to buy"
                          : `Need ${shortfall.toLocaleString("en-US")} more XP`}
                  </span>
                  <Button
                    size="sm"
                    disabled={!affordable}
                    aria-label={`Buy ${item.name} for ${item.costXp} XP`}
                    onClick={() => handleBuyFreeze(item.id)}
                  >
                    Buy
                  </Button>
                </div>
              </li>
            );
          })}
        </ul>
      </section>

      <section aria-labelledby="avatar-badges-heading" className="space-y-3">
        <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-2">
          <div className="min-w-0">
            <h4
              id="avatar-badges-heading"
              className="text-sm font-semibold text-on-surface"
            >
              Avatar badges
            </h4>
            <p className="mt-0.5 max-w-2xl text-xs leading-relaxed text-muted">
              Cosmetic rings for your avatar. Each price step adds polish:
              solid, glow, gradient, prism, and legend rings. Equip any badge
              you own to show it in the top bar and account menu.
            </p>
          </div>
          {equipped ? (
            <Button
              variant="outline"
              size="sm"
              onClick={() => handleEquip(null)}
            >
              Remove badge
            </Button>
          ) : null}
        </div>

        <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {AVATAR_BADGES.map((badge) => {
            const Icon = BADGE_ICONS[badge.icon];
            const isOwned = owned.has(badge.id);
            const isEquipped = equippedBadgeId === badge.id;
            const shortfall = Math.max(0, badge.costXp - availableXp);
            const affordable = shortfall === 0;
            const ringTier = getBadgeRingTier(badge.costXp);

            return (
              <li
                key={badge.id}
                className={cn(
                  "flex flex-col gap-3 rounded-xl border p-4",
                  isEquipped
                    ? "border-secondary/45 bg-secondary-container/20"
                    : isOwned
                      ? "border-outline bg-surface-muted/30"
                      : "border-outline bg-surface-muted/15",
                )}
              >
                <div className="flex items-start gap-3">
                  <span
                    aria-hidden="true"
                    style={{ backgroundColor: badge.color }}
                    className="grid size-10 shrink-0 place-items-center rounded-full text-white ring-2 ring-surface"
                  >
                    <Icon className="size-5 shrink-0" strokeWidth={2} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5">
                      <h5 className="text-sm font-semibold text-on-surface">
                        {badge.name}
                      </h5>
                      <span className="tnum text-xs font-semibold text-muted">
                        {badge.costXp.toLocaleString("en-US")} XP
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs leading-relaxed text-muted">
                      {badge.description}
                    </p>
                    <p className="mt-1.5 text-[0.68rem] font-medium uppercase tracking-[0.1em] text-faint">
                      {ringTier.name}
                    </p>
                  </div>
                </div>

                <div className="mt-auto flex flex-wrap items-center justify-between gap-2 border-t border-outline/70 pt-3">
                  <span
                    className={cn(
                      "inline-flex items-center gap-1 text-xs font-medium",
                      isEquipped
                        ? "text-secondary"
                        : isOwned
                          ? "text-on-surface"
                          : "text-muted",
                    )}
                  >
                    {isEquipped ? (
                      <>
                        <Check
                          aria-hidden="true"
                          className="size-3.5"
                          strokeWidth={2.4}
                        />
                        Equipped
                      </>
                    ) : isOwned ? (
                      "Owned"
                    ) : affordable ? (
                      "Ready to buy"
                    ) : (
                      `Need ${shortfall.toLocaleString("en-US")} more XP`
                    )}
                  </span>

                  {isOwned ? (
                    isEquipped ? (
                      <Button
                        variant="outline"
                        size="sm"
                        aria-label={`Unequip ${badge.name}`}
                        onClick={() => handleEquip(null)}
                      >
                        Unequip
                      </Button>
                    ) : (
                      <Button
                        variant="outline"
                        size="sm"
                        aria-label={`Equip ${badge.name}`}
                        onClick={() => handleEquip(badge.id)}
                      >
                        Equip
                      </Button>
                    )
                  ) : (
                    <Button
                      size="sm"
                      disabled={!affordable}
                      aria-label={`Buy ${badge.name} for ${badge.costXp} XP`}
                      onClick={() => handleBuy(badge.id)}
                    >
                      Buy
                    </Button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      </section>

      <p className="text-xs leading-relaxed text-muted">
        Purchases stay in this browser. Spending XP does not lower your rank:
        rank uses lifetime XP.
      </p>
    </div>
  );
}
