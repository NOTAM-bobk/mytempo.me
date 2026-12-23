"use client";

import { useState, type CSSProperties } from "react";
import { UserRound } from "lucide-react";
import { useProfileAvatar } from "@/components/providers/profile-avatar-provider";
import { defaultAvatarUrl } from "@/lib/profile-avatar";
import { getAvatarBadge, getBadgeRingTier } from "@/lib/progress/shop";
import { cn, getInitials } from "@/lib/utils";

const sizeClasses = {
  sm: "size-8 text-[11px]",
  md: "size-9 text-xs",
  lg: "size-12 text-sm",
  xl: "size-16 text-base",
} as const;

/** Ring thickness in pixels, scaled to the avatar size. */
const ringWidths = {
  sm: 2,
  md: 2,
  lg: 3,
  xl: 3,
} as const;

export function AthleteAvatar({
  name,
  seed,
  size = "md",
  className,
  badgeId = null,
}: {
  name?: string | null;
  /** Stable value for the default DiceBear avatar. Never pass an email. */
  seed?: string | null;
  size?: keyof typeof sizeClasses;
  className?: string;
  /** Equipped avatar badge from the Progress shop. */
  badgeId?: string | null;
}) {
  const { avatarUrl } = useProfileAvatar();
  const badge = getAvatarBadge(badgeId);
  const ringTier = badge ? getBadgeRingTier(badge.costXp) : null;
  const defaultSrc = avatarUrl ? null : defaultAvatarUrl(seed ?? name);
  const src = avatarUrl ?? defaultSrc!;
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const showImage = src.length > 0 && failedSrc !== src;
  const isDefault = defaultSrc !== null && showImage;

  return (
    <span
      aria-hidden="true"
      data-avatar-badge={badge?.id}
      data-ring-tier={ringTier?.id}
      data-custom-avatar={avatarUrl ? "true" : undefined}
      data-default-avatar={isDefault ? "true" : undefined}
      className={cn(
        "relative grid shrink-0 place-items-center rounded-full",
        sizeClasses[size],
        className,
      )}
    >
      {badge && ringTier ? (
        <span
          className="avatar-ring"
          data-tier={ringTier.id}
          style={
            {
              "--avatar-ring-color": badge.color,
              "--avatar-ring-width": `${ringWidths[size]}px`,
            } as CSSProperties
          }
        />
      ) : null}
      <span className="relative grid size-full place-items-center overflow-hidden rounded-full bg-surface-container font-medium text-on-surface ring-1 ring-outline">
        {showImage ? (
          // Custom icons are device-local data URLs; the default comes from
          // the DiceBear avatar API. Neither needs an image loader.
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={src}
            alt=""
            draggable={false}
            referrerPolicy="no-referrer"
            onError={() => setFailedSrc(src)}
            className="size-full object-cover"
          />
        ) : name ? (
          getInitials(name)
        ) : (
          <UserRound className="size-[45%]" strokeWidth={1.75} />
        )}
      </span>
    </span>
  );
}
