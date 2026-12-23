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
  insights: "Fitness & wellness",
  messages: "Messages",
  ai: "AI Coach",
  brain: "Athlete Brain",
  automation: "Automation",
  planning: "Planning",
  settings: "Settings",
  athletes: "Athletes",
  coach: "Coach",
  clubs: "Clubs",
  "workout-library": "Workout library",
};

function normalizePath(pathname: string): string {
  const withoutQuery = pathname.split(/[?#]/, 1)[0] ?? pathname;
  if (withoutQuery.length > 1 && withoutQuery.endsWith("/")) {
    return withoutQuery.slice(0, -1);
  }
  return withoutQuery;
}

/**
 * Activity id for `/activities/<id>` routes, or null on other pages. The
 * `/activities/files` library has its own route and is not an activity id.
 */
export function getActivityIdFromPath(pathname: string): string | null {
  const path = normalizePath(pathname);
  const segments = path.split("/").filter(Boolean);
  if (segments[0] !== "activities" || segments.length !== 2) return null;
  const raw = segments[1];
  if (!raw || raw === "files") return null;
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
}

/**
 * Breadcrumb trail for the app top bar. The first crumb is the sidebar
 * section; detail screens add one trailing crumb. Pass the loaded activity
 * name so the trailing crumb shows the activity title instead of a generic
 * "Activity" label.
 */
export function getBreadcrumbs(
  pathname: string,
  options: { activityName?: string | null; athleteName?: string | null } = {},
): Breadcrumb[] {
  const path = normalizePath(pathname);
  const segments = path.split("/").filter(Boolean);
  const section = segments[0];
  if (!section) return [];

  // Coach pages sit under /coach. The top bar already shows a Coach tag, so
  // /coach reads as "Today" and the coach calendar as a single "Calendar"
  // crumb.
  if (section === "coach") {
    if (segments[1] === "calendar") {
      return [{ href: "/coach/calendar", label: "Calendar" }];
    }
    if (!segments[1]) {
      return [{ href: "/coach", label: "Today" }];
    }
    return [{ href: "/coach", label: SECTION_LABELS.coach ?? "Coach" }];
  }

  const sectionHref = `/${section}`;
  const sectionLabel = SECTION_LABELS[section] ?? "Home";
  const crumbs: Breadcrumb[] = [
    { href: sectionHref, label: sectionLabel },
  ];

  if (section === "activities" && segments[1] === "files") {
    crumbs.push(
      segments.length > 2
        ? { href: "/activities/files", label: "Activity files" }
        : { href: null, label: "Activity files" },
    );
    if (segments.length > 2) {
      crumbs.push({ href: null, label: "Activity file" });
    }
  } else if (section === "activities" && segments.length > 1) {
    const name = options.activityName?.trim();
    crumbs.push({ href: null, label: name ? name : "Activity" });
  }

  if (section === "athletes" && segments.length > 1) {
    const name = options.athleteName?.trim();
    crumbs.push({ href: null, label: name ? name : "Athlete" });
  }

  return crumbs;
}

/** Name of the current tab for the top bar, such as "Fitness & wellness". */
export function getPageTitle(pathname: string): string {
  const crumbs = getBreadcrumbs(pathname);
  return crumbs[crumbs.length - 1]?.label ?? "";
}
