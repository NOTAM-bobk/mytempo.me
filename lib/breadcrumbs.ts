export type Breadcrumb = {
  /** Link target for parent crumbs; null for the current screen. */
  href: string | null;
  label: string;
};

const SECTION_LABELS: Record<string, string> = {
  calendar: "Calendar",
  activities: "Activities",
  fitness: "Fitness & wellness",
  wellness: "Fitness & wellness",
  tools: "Tools",
  progress: "Progress",
  insights: "Recovery",
  ai: "AI",
  automation: "Automation",
  planning: "Planning",
  settings: "Settings",
};

function normalizePath(pathname: string): string {
  const withoutQuery = pathname.split(/[?#]/, 1)[0] ?? pathname;
  if (withoutQuery.length > 1 && withoutQuery.endsWith("/")) {
    return withoutQuery.slice(0, -1);
  }
  return withoutQuery;
}

/**
 * Breadcrumb trail for the app top bar. The first crumb is the sidebar
 * section; detail screens add one trailing crumb.
 */
export function getBreadcrumbs(pathname: string): Breadcrumb[] {
  const path = normalizePath(pathname);
  const segments = path.split("/").filter(Boolean);
  const section = segments[0];
  if (!section) return [];

  const sectionHref = `/${section}`;
  const sectionLabel = SECTION_LABELS[section] ?? "Home";
  const crumbs: Breadcrumb[] = [
    { href: sectionHref, label: sectionLabel },
  ];

  if (section === "activities" && segments.length > 1) {
    crumbs.push({ href: null, label: "Activity" });
  }

  return crumbs;
}

/** Name of the current tab for the top bar, such as "Calendar". */
export function getPageTitle(pathname: string): string {
  const crumbs = getBreadcrumbs(pathname);
  return crumbs[crumbs.length - 1]?.label ?? "";
}
