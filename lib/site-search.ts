import {
  searchCalendar,
  type CalendarSearchResult,
} from "@/lib/calendar-search";
import type {
  ActivitySummary,
  CalendarEventSummary,
} from "@/lib/intervals/types";
import { NAV_ITEM_META } from "@/lib/nav";

export type SiteSearchEntry = {
  id: string;
  title: string;
  subtitle: string;
  href: string;
  keywords: string;
  category: "Page" | "Tool";
};

export type SiteSearchResult =
  | {
      kind: "page";
      id: string;
      title: string;
      subtitle: string;
      href: string;
      category: "Page" | "Tool";
    }
  | CalendarSearchResult;

const PAGE_KEYWORDS: Record<string, string> = {
  brain: "athlete brain notes memory facts profile goals health ai remember",
  calendar: "week month agenda schedule events notes plan training upload",
  activities: "workouts sessions history runs rides upload fit tcx gpx manual",
  fitness: "wellness ctl atl tsb load fatigue form volume trends charts",
  recovery: "garmin sleep hrv resting heart rate steps readiness insights",
  tools: "calculators zones curves predictor splits gear shoes bikes convert stamina age insta paces gap grade track band calories vdot",
  progress: "xp rank badges quests achievements prs streak shop compliance radar",
  messages: "chat chats zone2 group intervals inbox",
  ai: "assistant coach chat plan builder",
  automation: "rules workflows triggers schedule",
  planning: "plans workouts race training plan builder calendar",
};

const EXTRA_PAGES: readonly SiteSearchEntry[] = [
  {
    id: "messages-zone2",
    title: "Zone2 Group",
    subtitle: "Group chats hosted by zone2.fyi.",
    href: "/messages?source=mytempo",
    keywords: "messages chat group zone2 crew",
    category: "Page",
  },
  {
    id: "messages-intervals",
    title: "intervals.icu chats",
    subtitle: "Your private, group, and activity chats from intervals.icu.",
    href: "/messages?source=intervals",
    keywords: "messages chat intervals private group activity",
    category: "Page",
  },
  {
    id: "settings",
    title: "Settings",
    subtitle:
      "Connections, units, theme, heart-rate zones, notifications, and more.",
    href: "/settings",
    keywords:
      "preferences connections providers keys units theme accent import profile notifications offline privacy sign out",
    category: "Page",
  },
  {
    id: "settings-hr-zones",
    title: "Heart rate zones",
    subtitle: "Set custom heart-rate zones for each sport.",
    href: "/settings#hr-zones-heading",
    keywords: "hr bpm zones running cycling swimming max hr training zones",
    category: "Page",
  },
  {
    id: "settings-connections",
    title: "Connections",
    subtitle: "Connect or remove intervals.icu, Garmin, Garmin MCP, and AI.",
    href: "/settings#connections-heading",
    keywords: "api key connect disconnect providers garmin intervals ai",
    category: "Page",
  },
];

const TOOL_ENTRIES: readonly SiteSearchEntry[] = [
  {
    id: "tool-zones",
    title: "Zones",
    subtitle: "Heart rate, power, and pace zones by sport.",
    href: "/tools?tool=zones",
    keywords: "hr heart rate power pace ftp lthr threshold training zones",
    category: "Tool",
  },
  {
    id: "tool-insta",
    title: "Insta post",
    subtitle:
      "Turn an activity or a whole week of workouts into Instagram post images.",
    href: "/tools?tool=insta",
    keywords:
      "instagram story share image post picture background text week batch drafts drag canvas presets saved design undo snap",
    category: "Tool",
  },
  {
    id: "tool-curves",
    title: "Curves",
    subtitle: "Power and pace curves with period comparison.",
    href: "/tools?tool=curves",
    keywords: "power pace curve best efforts watts",
    category: "Tool",
  },
  {
    id: "tool-heatmap",
    title: "Heatmap",
    subtitle: "Route heatmap of your activities on the map.",
    href: "/tools?tool=heatmap",
    keywords: "heatmap map routes gps activity heat",
    category: "Tool",
  },
  {
    id: "tool-predictor",
    title: "Race predictor",
    subtitle: "Predict 5K, 10K, half marathon, and marathon times.",
    href: "/tools?tool=predictor",
    keywords: "race time riegel 5k 10k half marathon prediction",
    category: "Tool",
  },
  {
    id: "tool-splits",
    title: "Splits calculator",
    subtitle: "Build even splits for a distance and finish time.",
    href: "/tools?tool=splits",
    keywords: "split pace lap calculator even splits",
    category: "Tool",
  },
  {
    id: "tool-gear",
    title: "Gear tracker",
    subtitle: "Track shoe, bike, and other gear mileage and alerts.",
    href: "/tools?tool=gear",
    keywords: "gear shoes shoe trainers bike bikes cycling other mileage intervals",
    category: "Tool",
  },
  {
    id: "tool-convert",
    title: "Distance converter",
    subtitle: "Convert distance and pace units.",
    href: "/tools?tool=convert",
    keywords: "convert km miles pace distance meters feet yards",
    category: "Tool",
  },
  {
    id: "tool-form",
    title: "Form calculator",
    subtitle: "Training form from fitness and fatigue.",
    href: "/tools?tool=form",
    keywords: "form tsb ctl atl fresh fatigued recovery",
    category: "Tool",
  },
  {
    id: "tool-stamina",
    title: "Stamina calculator",
    subtitle: "Compare first-half and second-half fade.",
    href: "/tools?tool=stamina",
    keywords: "stamina fade negative split pacing",
    category: "Tool",
  },
  {
    id: "tool-age",
    title: "Age calculator",
    subtitle: "Max heart rate and zones by age.",
    href: "/tools?tool=age",
    keywords: "age max hr heart rate tanaka karvonen",
    category: "Tool",
  },
  {
    id: "tool-paces",
    title: "Training paces",
    subtitle: "Easy, steady, threshold, interval, and speed paces from a race result.",
    href: "/tools?tool=paces",
    keywords: "training paces vdot daniels easy threshold tempo interval speed race result",
    category: "Tool",
  },
  {
    id: "tool-gap",
    title: "Grade-adjusted pace",
    subtitle: "Flat-equivalent pace and time for hilly runs.",
    href: "/tools?tool=gap",
    keywords: "gap grade adjusted pace hills elevation climb uphill treadmill",
    category: "Tool",
  },
  {
    id: "tool-track",
    title: "Track splits",
    subtitle: "Laps, 400 m splits, and cumulative times for any track lane.",
    href: "/tools?tool=track",
    keywords: "track laps 400m lane splits speed interval",
    category: "Tool",
  },
  {
    id: "tool-band",
    title: "Pace band",
    subtitle: "Printable race pace band with splits and pacing plans.",
    href: "/tools?tool=band",
    keywords: "pace band wristband print race splits marathon half negative positive",
    category: "Tool",
  },
  {
    id: "tool-calories",
    title: "Calorie calculator",
    subtitle: "Estimate running calories from weight, pace, and hills.",
    href: "/tools?tool=calories",
    keywords: "calories kcal running burn energy weight met hills",
    category: "Tool",
  },
];

/** Pages, settings sections, and tools that the site search can open. */
export const SITE_PAGES: readonly SiteSearchEntry[] = [
  ...NAV_ITEM_META.map((item) => ({
    id: item.id,
    title: item.label,
    subtitle: item.description,
    href: item.href,
    keywords: PAGE_KEYWORDS[item.id] ?? item.id,
    category: "Page" as const,
  })),
  ...EXTRA_PAGES,
  ...TOOL_ENTRIES,
];

type RankedSiteResult = {
  result: SiteSearchResult;
  rank: number;
  order: number;
};

function entryRank(entry: SiteSearchEntry, query: string): number | null {
  const title = entry.title.toLowerCase();
  if (title.startsWith(query)) return 0;
  if (title.includes(query)) return 1;
  if (
    `${entry.subtitle} ${entry.keywords} ${entry.href}`
      .toLowerCase()
      .includes(query)
  ) {
    return 2;
  }
  return null;
}

function calendarRank(title: string, query: string): number {
  const lower = title.toLowerCase();
  if (lower.startsWith(query)) return 0;
  if (lower.includes(query)) return 1;
  return 2;
}

/**
 * Search the whole site: pages, settings sections, tools, plus the activities
 * and planned events from the loaded calendar window. Title matches sort
 * first, then keyword and note matches.
 */
export function searchSite(
  activities: readonly ActivitySummary[],
  events: readonly CalendarEventSummary[],
  rawQuery: string,
  limit = 30,
): SiteSearchResult[] {
  const query = rawQuery.trim().toLowerCase();
  if (query.length === 0) return [];

  const ranked: RankedSiteResult[] = [];
  let order = 0;

  for (const entry of SITE_PAGES) {
    const rank = entryRank(entry, query);
    if (rank === null) continue;
    ranked.push({
      rank,
      order: order++,
      result: {
        kind: "page",
        id: entry.id,
        title: entry.title,
        subtitle: entry.subtitle,
        href: entry.href,
        category: entry.category,
      },
    });
  }

  for (const result of searchCalendar(activities, events, query, limit)) {
    ranked.push({
      rank: calendarRank(result.title, query),
      order: order++,
      result,
    });
  }

  ranked.sort((a, b) => a.rank - b.rank || a.order - b.order);
  return ranked.slice(0, limit).map((item) => item.result);
}
