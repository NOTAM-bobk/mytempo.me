import {
  Activity,
  Brain,
  CalendarDays,
  CalendarRange,
  HeartPulse,
  MessageSquareText,
  MessagesSquare,
  TrendingUp,
  Trophy,
  Wrench,
  type LucideIcon,
} from "lucide-react";

export type LandingLink = { href: string; label: string; external?: boolean };

/** A section anchor in the app tour, with the icon shown in the header menu. */
export type InsideLink = LandingLink & { icon: LucideIcon };

/**
 * Sections of the app tour, shared by the header menu and the footer.
 * `#calendar` points at the hero, which shows the calendar itself.
 */
export const INSIDE_LINKS: readonly InsideLink[] = [
  { href: "#calendar", label: "Calendar", icon: CalendarDays },
  { href: "#activities", label: "Activities", icon: Activity },
  { href: "#plan", label: "Planning", icon: CalendarRange },
  { href: "#fitness", label: "Fitness & wellness", icon: TrendingUp },
  { href: "#recovery", label: "Recovery", icon: HeartPulse },
  { href: "#progress", label: "Progress", icon: Trophy },
  { href: "#ai", label: "AI assistant", icon: MessageSquareText },
  { href: "#brain", label: "Athlete Brain", icon: Brain },
  { href: "#messages", label: "Messages", icon: MessagesSquare },
  { href: "#tools", label: "Tools", icon: Wrench },
];

// Main policy pages plus the map data credit used by activity routes.
export const LEGAL_LINKS: readonly LandingLink[] = [
  { href: "/privacy", label: "Privacy policy" },
  { href: "/cookies", label: "Cookie policy" },
  { href: "/terms", label: "Terms of use" },
  { href: "/security", label: "Security" },
  {
    href: "https://www.openstreetmap.org/copyright",
    label: "OpenStreetMap",
    external: true,
  },
];
