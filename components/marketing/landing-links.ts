export type LandingLink = { href: string; label: string; external?: boolean };

/** Sections of the "Inside the app" area, shared by the header and footer. */
export const INSIDE_LINKS: readonly LandingLink[] = [
  { href: "#calendar", label: "Calendar and planning" },
  { href: "#activities", label: "Activities" },
  { href: "#fitness", label: "Fitness, fatigue, and form" },
  { href: "#recovery", label: "Recovery in context" },
  { href: "#ai", label: "AI assistant" },
  { href: "#messages", label: "Messages" },
  { href: "#tools", label: "Tools" },
];

// Every link resolves to a real policy page or a titled section on one.
export const LEGAL_LINKS: readonly LandingLink[] = [
  { href: "/privacy", label: "Privacy policy" },
  { href: "/cookies", label: "Cookie policy" },
  { href: "/terms", label: "Terms of use" },
  { href: "/security", label: "Security" },
  {
    href: "/privacy#what-mytempo-me-does-not-do",
    label: "What mytempo.me does not do",
  },
  {
    href: "/privacy#garmin-and-other-providers",
    label: "Garmin and other providers",
  },
  {
    href: "/privacy#ai-assistant-optional",
    label: "AI assistant and your data",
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
