"use client";

import {
  Bike,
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
  UserRound,
  Waves,
  Zap,
  type LucideIcon,
} from "lucide-react";
import { useProfileAvatar } from "@/components/providers/profile-avatar-provider";
import {
  getAvatarBadge,
  type AvatarBadgeIcon,
} from "@/lib/progress/shop";
import { cn, getInitials } from "@/lib/utils";

const sizeClasses = {
  sm: "size-8 text-[11px]",
  md: "size-9 text-xs",
  lg: "size-12 text-sm",
  xl: "size-16 text-base",
} as const;

const badgeSizeClasses = {
  sm: "size-3.5",
  md: "size-4",
  lg: "size-5",
  xl: "size-6",
} as const;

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

export function AthleteAvatar({
  name,
  size = "md",
  className,
  badgeId = null,
}: {
  name?: string | null;
  size?: keyof typeof sizeClasses;
  className?: string;
  /** Equipped avatar badge from the Progress shop. */
  badgeId?: string | null;
}) {
  const { avatarUrl } = useProfileAvatar();
  const badge = getAvatarBadge(badgeId);
  const BadgeIcon = badge ? BADGE_ICONS[badge.icon] : null;

  return (
    <span
      aria-hidden="true"
      data-avatar-badge={badge?.id}
      data-custom-avatar={avatarUrl ? "true" : undefined}
      className={cn(
        "relative grid shrink-0 place-items-center rounded-full bg-surface-container font-medium text-on-surface ring-1 ring-outline",
        sizeClasses[size],
        className,
      )}
    >
      {avatarUrl ? (
        // The icon is a device-local data URL, so it needs no image loader.
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={avatarUrl}
          alt=""
          draggable={false}
          className="size-full rounded-full object-cover"
        />
      ) : name ? (
        getInitials(name)
      ) : (
        <UserRound className="size-[45%]" strokeWidth={1.75} />
      )}
      {badge && BadgeIcon ? (
        <span
          title={badge.name}
          style={{ backgroundColor: badge.color }}
          className={cn(
            "absolute -bottom-1 -right-1 grid place-items-center rounded-full text-white shadow-sm ring-2 ring-surface",
            badgeSizeClasses[size],
          )}
        >
          <BadgeIcon
            className="size-[64%] shrink-0"
            strokeWidth={2.4}
            aria-hidden="true"
          />
        </span>
      ) : null}
    </span>
  );
}
