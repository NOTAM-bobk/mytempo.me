import type { NavItemId, Preferences } from "@/lib/prefs";
import type { ProviderStatus } from "@/lib/providers";

export type NavItemMeta = {
  id: NavItemId;
  label: string;
  description: string;
  href: string;
};

/**
 * Every item that can appear in the sidebar, phone More sheet, or bottom bar.
 * Settings uses this list to show the sidebar visibility switches.
 */
export const NAV_ITEM_META: readonly NavItemMeta[] = [
  {
    id: "calendar",
    label: "Calendar",
    description: "Training calendar, planned events, and daily notes.",
    href: "/calendar",
  },
  {
    id: "activities",
    label: "Activities",
    description: "Completed activities and activity details.",
    href: "/activities",
  },
  {
    id: "planning",
    label: "Planning",
    description: "Training plans and race planning.",
    href: "/planning",
  },
  {
    id: "fitness",
    label: "Fitness & wellness",
    description: "Fitness trends, wellness, recovery, and training load.",
    href: "/fitness",
  },
  {
    id: "progress",
    label: "Progress",
    description: "XP, PRs, badges, quests, and achievements.",
    href: "/progress",
  },
  {
    id: "messages",
    label: "Messages",
    description: "Zone2 Group and intervals.icu chats.",
    href: "/messages",
  },
  {
    id: "ai",
    label: "AI Coach",
    description: "AI coach for training, recovery, and plans.",
    href: "/ai",
  },
  {
    id: "brain",
    label: "Athlete Brain",
    description: "Facts and notes about you from activities, AI, and you.",
    href: "/brain",
  },
  {
    id: "automation",
    label: "Automation",
    description: "Automation rules and scheduled workflows.",
    href: "/automation",
  },
  {
    id: "tools",
    label: "Tools",
    description: "Pace, time, and training calculators.",
    href: "/tools",
  },
];

export function isNavItemHidden(
  preferences: Pick<Preferences, "hiddenNavItems">,
  id: NavItemId,
): boolean {
  return preferences.hiddenNavItems.includes(id);
}

/**
 * Why a navigation item is not available right now, or null when it can be
 * shown. Hidden preferences for unavailable items are kept for later.
 */
export function getNavUnavailableReason(
  id: NavItemId,
  providers: ProviderStatus,
  preferences: Pick<Preferences, "progressEnabled">,
  hasAccount = false,
): string | null {
  switch (id) {
    case "calendar":
    case "activities":
    case "fitness":
      return providers.intervals || providers.garmin
        ? null
        : "Unavailable until intervals.icu or Garmin is connected.";
    case "tools":
      // Calculators and curves from uploaded activity files work with no
      // data connection.
      return null;
    case "recovery":
      // Legacy id with no sidebar item; Recovery is part of Fitness & wellness.
      return null;
    case "progress":
      if (!preferences.progressEnabled) {
        return "Unavailable while Progress & Achievements is off.";
      }
      return providers.intervals || providers.garmin
        ? null
        : "Unavailable until intervals.icu or Garmin is connected.";
    case "messages":
      return providers.intervals || hasAccount
        ? null
        : "Unavailable until intervals.icu is connected.";
    case "ai":
    case "brain":
    case "automation":
    case "planning":
      return null;
  }
}
