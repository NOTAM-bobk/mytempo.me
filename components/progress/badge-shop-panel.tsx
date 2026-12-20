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
import {
  AVATAR_BADGES,
  getAvatarBadge,
  getAvailableXp,
  type AvatarBadgeIcon,
  type AvatarBadgeId,
} from "@/lib/progress/shop";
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

/**
 * Avatar badge shop. Earned XP buys cosmetic badges, one of which can be
 * equipped to show on the avatar in the top bar and account menu.
 */
export function BadgeShopPanel({
  totalXp,
  spentXp,
  ownedBadgeIds,
  equippedBadgeId,
  onBuy,
  onEquip,
}: {
  totalXp: number;
  spentXp: number;
  ownedBadgeIds: readonly AvatarBadgeId[];
  equippedBadgeId: AvatarBadgeId | null;
  onBuy: (badgeId: AvatarBadgeId, totalXp: number) => BuyBadgeResult;
  onEquip: (badgeId: AvatarBadgeId | null) => EquipBadgeResult;
}) {
  const [message, setMessage] = useState<ShopMessage | null>(null);
  const availableXp = getAvailableXp(totalXp, spentXp);
  const equipped = getAvatarBadge(equippedBadgeId);
  const owned = new Set<string>(ownedBadgeIds);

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

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
        <div className="min-w-0">
          <h3 className="text-sm font-semibold text-on-surface">
            Avatar badge shop
          </h3>
          <p className="mt-0.5 max-w-2xl text-sm leading-relaxed text-muted">
            Spend the XP you earn from training on a badge for your avatar.
            Equip any badge you own to show it in the top bar and account menu.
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

      {equipped ? (
        <div className="flex justify-end">
          <Button
            variant="outline"
            size="sm"
            onClick={() => handleEquip(null)}
          >
            Remove badge
          </Button>
        </div>
      ) : null}

      <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {AVATAR_BADGES.map((badge) => {
          const Icon = BADGE_ICONS[badge.icon];
          const isOwned = owned.has(badge.id);
          const isEquipped = equippedBadgeId === badge.id;
          const shortfall = Math.max(0, badge.costXp - availableXp);
          const affordable = shortfall === 0;

          return (
            <li
              key={badge.id}
              className={cn(
                "flex flex-col rounded-xl border p-4",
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
                    <h4 className="text-sm font-semibold text-on-surface">
                      {badge.name}
                    </h4>
                    <span className="tnum text-xs font-semibold text-muted">
                      {badge.costXp.toLocaleString("en-US")} XP
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs leading-relaxed text-muted">
                    {badge.description}
                  </p>
                </div>
              </div>

              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-outline/70 pt-3">
                <span
                  className={cn(
                    "inline-flex items-center gap-1 text-xs font-medium",
                    isEquipped
                      ? "text-secondary"
                      : isOwned
                        ? "text-on-surface"
                        : affordable
                          ? "text-muted"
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

      <p className="text-xs leading-relaxed text-muted">
        Purchases stay in this browser. Spending XP does not lower your rank:
        rank uses lifetime XP.
      </p>
    </div>
  );
}
