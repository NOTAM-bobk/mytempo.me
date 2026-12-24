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
  Users,
  Workflow,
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
  { href: "#ai", label: "AI Coach", icon: MessageSquareText },
  { href: "#brain", label: "Athlete Brain", icon: Brain },
  { href: "#messages", label: "Messages", icon: MessagesSquare },
  { href: "#automation", label: "Automation", icon: Workflow },
  { href: "#coach", label: "Coach mode", icon: Users },
  { href: "#tools", label: "Tools", icon: Wrench },
];

// Main policy pages, their key sections, and the map data credit used by
// activity routes. Each section id matches a heading in the legal pages.
export const LEGAL_LINKS: readonly LandingLink[] = [
  { href: "/privacy", label: "Privacy policy" },
  { href: "/cookies", label: "Cookie policy" },
  { href: "/terms", label: "Terms of use" },
  { href: "/security", label: "Security" },
  {
    href: "/privacy#what-zone2-fyi-does-not-do",
    label: "What zone2.fyi does not do",
  },
  {
    href: "/privacy#garmin-and-other-providers",
    label: "Garmin and other providers",
  },
  {
    href: "/privacy#ai-coach-optional",
    label: "AI Coach and your data",
  },
  {
    href: "/terms#no-medical-or-coaching-advice",
    label: "No medical or coaching advice",
  },
  { href: "/cookies#managing-cookies", label: "Managing cookies" },
  {
    href: "/security#keys-stay-on-the-server",
    label: "How keys are stored",
  },
  {
    href: "https://www.openstreetmap.org/copyright",
    label: "OpenStreetMap attribution",
    external: true,
  },
];
