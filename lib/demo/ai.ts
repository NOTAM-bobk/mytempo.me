import {
  prepareAppWriteAction,
  type PreparedAppAction,
} from "@/lib/ai/app-tools";
import type {
  ChatMessage,
  ChatResult,
  PendingAction,
} from "@/lib/ai/chat-events";
import type { AiTrainingPlan } from "@/lib/ai/plan";
import type { BrainCategory, BrainChatEntry } from "@/lib/brain";
import {
  applyRuleToResult,
  type AutomationActivity,
  type AutomationResult,
  type AutomationRule,
  type AutomationRuleDraft,
} from "@/lib/automation";
import {
  addDays,
  diffDays,
  isValidDateKey,
  startOfWeekKey,
  weekdayOfKey,
  type DateKey,
} from "@/lib/date-keys";
import type { PlannedEventCategory } from "@/lib/planning";
import type {
  NavItemId,
  Preferences,
  PreferencesPatch,
} from "@/lib/prefs";
import {
  buildTrainingPlan,
  defaultPlanForm,
  getPlanTemplate,
  parseTargetTimeInput,
  type PlanFormValues,
  type PlanGoal,
  type PlanLevel,
  type PlanTemplateId,
} from "@/lib/plan-templates";
import { SPORT_GROUPS, getSportGroup, type SportGroupId } from "@/lib/sports";
import {
  formatDistanceShort,
  formatDurationShort,
  formatPace,
  type UnitSystem,
} from "@/lib/units";

const SPORT_PLURALS: Record<SportGroupId, [string, string]> = {
  run: ["run", "runs"],
  ride: ["ride", "rides"],
  swim: ["swim", "swims"],
  strength: ["strength session", "strength sessions"],
  walk: ["walk", "walks"],
  other: ["session", "sessions"],
};

function timeOfDayLabel(startedAt: string | null | undefined): string {
  const match = /T(\d{2}):/.exec(startedAt ?? "");
  if (!match) return "Daily";
  const hour = Number(match[1]);
  if (hour < 11) return "Morning";
  if (hour < 14) return "Midday";
  if (hour < 18) return "Afternoon";
  return "Evening";
}

/* -------------------------------------------------------------------------- */
/* Demo chat actions                                                          */
/* -------------------------------------------------------------------------- */

type DemoChatOptions = {
  today?: DateKey;
  preferences?: Preferences;
  brain?: readonly BrainChatEntry[];
};

const DEMO_WEEKDAY_PATTERNS: Array<[RegExp, number]> = [
  [/\bsunday\b/, 0],
  [/\bmonday\b/, 1],
  [/\btuesday\b/, 2],
  [/\bwednesday\b/, 3],
  [/\bthursday\b/, 4],
  [/\bfriday\b/, 5],
  [/\bsaturday\b/, 6],
];

const DEMO_NAV_WORDS: Array<[RegExp, NavItemId]> = [
  [/\bcalendar\b/, "calendar"],
  [/\bactivities\b/, "activities"],
  [/\bfitness\b/, "fitness"],
  [/\brecovery\b/, "fitness"],
  [/\btools\b/, "tools"],
  [/\bprogress\b/, "progress"],
  [/\bmessages?\b/, "messages"],
  [/\bai\b|\bassistant\b/, "ai"],
  [/\bbrain\b/, "brain"],
  [/\bautomation\b/, "automation"],
  [/\bplanning\b/, "planning"],
];

const DEMO_NAV_ORDER: readonly NavItemId[] = [
  "calendar",
  "activities",
  "fitness",
  "tools",
  "progress",
  "messages",
  "ai",
  "brain",
  "automation",
  "planning",
];

const HIDE_VERB = /\b(?:hide|remove|turn off|disable)\b/;
const SHOW_VERB = /\b(?:show|unhide|restore|bring back|turn on|enable)\b/;

function stripWrappingQuotes(value: string): string {
  return value.trim().replace(/^["“”]+|["“”]+$/g, "").trim();
}

function parseDemoDate(text: string, today: DateKey): DateKey | null {
  const explicit = /\b(\d{4}-\d{2}-\d{2})\b/.exec(text);
  if (explicit?.[1] && isValidDateKey(explicit[1])) return explicit[1];
  if (/\btoday\b/.test(text)) return today;
  if (/\btomorrow\b/.test(text)) return addDays(today, 1);
  for (const [pattern, day] of DEMO_WEEKDAY_PATTERNS) {
    if (!pattern.test(text)) continue;
    const delta = (day - weekdayOfKey(today) + 7) % 7;
    return addDays(today, delta);
  }
  return null;
}

function parseDemoEventId(text: string): string | null {
  const match =
    /(?:event|id|#)\s*#?(\d{1,15})\b/i.exec(text) ?? /#(\d{1,15})\b/.exec(text);
  const value = match?.[1];
  if (!value || !/^[1-9]\d{0,15}$/.test(value)) return null;
  return value;
}

function extractQuotedName(text: string): string | null {
  const quoted = /["“”]([^"“”]{2,120})["“”]/.exec(text);
  if (quoted?.[1]) return stripWrappingQuotes(quoted[1]).slice(0, 160);
  const named =
    /\b(?:called|named|titled)\s+([^.;\n]{2,120}?)(?=\s+(?:on|for|at|this|next|tomorrow|today)\b|[.;,\n]|$)/i.exec(
      text,
    );
  if (named?.[1]) return stripWrappingQuotes(named[1]).slice(0, 160);
  return null;
}

function extractRenamedName(text: string): string | null {
  const renamed =
    /\b(?:rename|call it|title it)\b[^.]*?\bto\s+([^.;,\n]{2,120}?)(?=\s+on\s+|\s+for\s+|$)/i.exec(
      text,
    );
  if (!renamed?.[1]) return null;
  const cleaned = stripWrappingQuotes(renamed[1]);
  return cleaned.length >= 1 ? cleaned.slice(0, 160) : null;
}

function stripTrailingPunctuation(value: string): string {
  return value.trim().replace(/[.!?;:]+$/, "").trim();
}

const BRAIN_EDIT_VERBS =
  /\b(?:edit|update|change|fix|correct|rewrite|rename|retitle|revise|amend)\b/;

function findDemoBrainEntry(
  text: string,
  entries: readonly BrainChatEntry[],
): BrainChatEntry | null {
  const lower = text.toLowerCase();
  const byTitle = entries.find((entry) =>
    lower.includes(entry.title.toLowerCase()),
  );
  if (byTitle) return byTitle;
  const byWord = entries.find((entry) =>
    entry.title
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .some((word) => word.length >= 5 && lower.includes(word)),
  );
  if (byWord) return byWord;
  return entries.length === 1 ? entries[0]! : null;
}

function parseDemoBrainEdit(
  rawText: string,
  entry: BrainChatEntry,
): { title: string; detail: string } | null {
  const text = rawText.trim();
  const lower = text.toLowerCase();
  const wantsTitle =
    /\b(?:rename|retitle)\b|\bcall it\b/.test(lower) ||
    (/\b(?:title|name)\b/.test(lower) && /\bto\b/.test(lower));
  const titleMatch = wantsTitle
    ? (/\bto\s+([^.;\n]+)$/i.exec(text) ??
      /\bcall it\s+([^.;\n]+)$/i.exec(text))
    : null;
  const newTitle = titleMatch?.[1]
    ? stripTrailingPunctuation(stripWrappingQuotes(titleMatch[1])).slice(0, 80)
    : null;

  let newDetail: string | null = null;
  const quoted =
    /(?:to|say|says|read|reads|:)\s*["“]([^"“”]+)["”]/i.exec(text);
  if (quoted?.[1]) newDetail = quoted[1];
  if (!newDetail) {
    const toSay =
      /\b(?:should say|should read|to say|to read|to mention|says|say)\b[:\s]+(.+)$/i.exec(
        text,
      );
    if (toSay?.[1]) newDetail = toSay[1];
  }
  if (!newDetail && !newTitle) {
    const toChange = /\b(?:to|as)\s+(.+)$/i.exec(text);
    if (toChange?.[1]) newDetail = toChange[1];
  }
  const detail = newDetail
    ? stripTrailingPunctuation(stripWrappingQuotes(newDetail)).slice(0, 600)
    : null;
  if (!newTitle && !detail) return null;
  return {
    title: newTitle ?? entry.title,
    detail: detail ?? entry.detail,
  };
}

function demoEventCategory(text: string): PlannedEventCategory {
  if (/\bnotes?\b/.test(text)) return "NOTE";
  if (/\brace\b|\bmarathon\b|\bhalf\b|\b5k\b|\b10k\b|\bparkrun\b/.test(text)) {
    return "RACE_A";
  }
  return "WORKOUT";
}

function demoEventSport(text: string): string {
  if (/\bswim|swimming|pool\b/.test(text)) return "Swim";
  if (/\bride|bike|cycling|cycle\b/.test(text)) return "Ride";
  if (/\b(?:strength|gym|lift|lifting|weights)\b/.test(text)) {
    return "WeightTraining";
  }
  if (/\b(?:hike|hiking)\b/.test(text)) return "Hike";
  if (/\btrail\b/.test(text)) return "TrailRun";
  return "Run";
}

function deriveDemoEventName(
  text: string,
  category: PlannedEventCategory,
  sport: string,
): string {
  if (category === "NOTE") return "Note";
  if (/\btempo\b/.test(text)) {
    return sport === "Ride"
      ? "Tempo ride"
      : sport === "Swim"
        ? "Tempo swim"
        : "Tempo run";
  }
  if (/\bintervals?\b/.test(text)) {
    return sport === "Run" ? "Intervals" : `Interval ${sport.toLowerCase()}`;
  }
  if (/\blong run\b/.test(text)) return "Long run";
  if (/\blong ride\b/.test(text)) return "Long ride";
  if (/\beasy\b/.test(text) && sport === "Run") return "Easy run";
  if (category === "RACE_A") return "Race";
  if (sport === "Run") return "Run";
  return `${sport} session`;
}

function buildDemoCreateEventArgs(
  rawText: string,
  today: DateKey,
): { ok: true; args: Record<string, unknown> } | { ok: false; reply: string } {
  const text = rawText.toLowerCase();
  const date = parseDemoDate(text, today);
  if (!date) {
    return {
      ok: false,
      reply:
        "What day should I add it to? Use a date like 2026-12-24 or a weekday like Friday.",
    };
  }
  const category = demoEventCategory(text);
  const sport = category === "NOTE" ? undefined : demoEventSport(text);
  const name =
    extractQuotedName(rawText) ??
    deriveDemoEventName(text, category, sport ?? "Run");
  const args: Record<string, unknown> = { name, date, category };
  if (sport) args.sport = sport;
  if (category !== "NOTE") {
    const isRepeat = /\d+\s*[x×]\s*\d+/i.test(text);
    if (!isRepeat) {
      const duration = /\b(\d{1,3})\s*(?:min|mins|minutes?)\b/i.exec(text);
      if (duration?.[1]) {
        const minutes = Number(duration[1]);
        if (minutes >= 1 && minutes <= 10080) args.durationMinutes = minutes;
      }
      const distance =
        /\b(\d+(?:\.\d+)?)\s*(km|kilometers?|kilometres?|k|mi|miles?)\b/i.exec(
          text,
        );
      if (distance?.[1]) {
        const value = Number(distance[1]);
        const unit = distance[2]!.toLowerCase();
        if (Number.isFinite(value) && value > 0) {
          const km = unit.startsWith("mi") ? value * 1.609344 : value;
          const rounded = Math.round(km * 100) / 100;
          if (rounded > 0 && rounded <= 1000) args.distanceKm = rounded;
        }
      }
    }
  }
  return { ok: true, args };
}

function parseDemoSettingsPatch(
  text: string,
  current?: Preferences,
): PreferencesPatch {
  const patch: Record<string, unknown> = {};

  const hasThemeWord = /\b(?:theme|mode)\b/.test(text);
  if (
    hasThemeWord ||
    /\b(?:switch|change|set|turn|make)\b[^.]*\b(?:dark|light|system)\b/.test(
      text,
    )
  ) {
    if (/\bdark\b/.test(text)) patch.theme = "dark";
    else if (/\blight\b/.test(text)) patch.theme = "light";
    else if (/\bsystem\b/.test(text)) patch.theme = "system";
  }

  if (/\b(?:accent|color|colour)\b/.test(text) && !/\bbackground\b/.test(text)) {
    for (const accent of ["neutral", "papaya", "teal", "blue", "violet", "rose"] as const) {
      if (new RegExp(`\\b${accent}\\b`).test(text)) {
        patch.accent = accent;
        break;
      }
    }
  }

  if (/\bbackground\b/.test(text)) {
    for (const background of ["sand", "sage", "sky", "lavender", "rose"] as const) {
      if (new RegExp(`\\b${background}\\b`).test(text)) {
        patch.background = background;
        break;
      }
    }
    if (!patch.background && /\b(?:default|reset|plain)\b/.test(text)) {
      patch.background = "default";
    }
  }

  if (
    /\bunits?\b/.test(text) &&
    /\b(?:profile|default)\b/.test(text) &&
    !/\b(?:metric|imperial)\b/.test(text)
  ) {
    patch.units = null;
  } else if (/\bmetric\b/.test(text) || /\bimperial\b/.test(text)) {
    const metricIndex = text.lastIndexOf("metric");
    const imperialIndex = text.lastIndexOf("imperial");
    patch.units = imperialIndex > metricIndex ? "imperial" : "metric";
  }

  if (
    /\b(?:sunday|monday)\b/.test(text) &&
    /\b(?:week|calendar|default)\b/.test(text) &&
    /\b(?:start|starts|starting|begin|begins|first)\b/.test(text)
  ) {
    patch.firstDayOfWeek = /\bsunday\b/.test(text) ? 0 : 1;
  }

  if (/\bview\b/.test(text)) {
    const viewMatch = /\b(week|month|agenda)\b/.exec(text);
    if (
      viewMatch?.[1] &&
      /\b(?:default|open|opens|set|change|switch|use)\b/.test(text)
    ) {
      patch.defaultCalendarView = viewMatch[1];
    }
  }

  if (
    /\bcollapse\b[^.]*\bsidebar\b|\bsidebar\b[^.]*\bcollapsed?\b/.test(text)
  ) {
    patch.sidebarCollapsed = true;
  } else if (/\b(?:expand|uncollapse|open)\b[^.]*\bsidebar\b/.test(text)) {
    patch.sidebarCollapsed = false;
  }

  const sidebarContext = /\b(?:sidebar|nav|navigation|menu)\b/.test(text);
  const hidden = new Set<NavItemId>(current?.hiddenNavItems ?? []);
  let hiddenChanged = false;
  const clauses = text
    .split(/\b(?:and|then)\b|[,;]/)
    .map((clause) => clause.trim())
    .filter(Boolean);

  let lastHide = false;
  let lastShow = false;
  for (const clause of clauses) {
    const clauseHide = HIDE_VERB.test(clause);
    const clauseShow = SHOW_VERB.test(clause);
    let hide = clauseHide;
    let show = clauseShow;
    if (!hide && !show) {
      // "hide calendar notes and daily metrics" shares the verb with the
      // second clause, so reuse the previous clause's verb.
      if (!lastHide && !lastShow) continue;
      hide = lastHide;
      show = lastShow;
    } else {
      lastHide = clauseHide;
      lastShow = clauseShow;
    }
    const on = show && !hide;

    let navClause = false;
    if (sidebarContext) {
      const otherPreferenceWords =
        /\b(?:notes?|planned|metrics?|activities|accent|theme|units?|week|view|offline|snapshot)\b/.test(
          clause,
        );
      const sidebarWordInClause = /\b(?:sidebar|nav|navigation|menu)\b/.test(
        clause,
      );
      if (sidebarWordInClause || !otherPreferenceWords) {
        if (/\b(?:all|everything)\b/.test(clause)) {
          if (show && !hide) hidden.clear();
          else if (hide && !show) {
            for (const id of DEMO_NAV_ORDER) hidden.add(id);
          }
          hiddenChanged = true;
          navClause = true;
        } else {
          for (const [pattern, id] of DEMO_NAV_WORDS) {
            if (!pattern.test(clause)) continue;
            navClause = true;
            hiddenChanged = true;
            if (hide) hidden.add(id);
            else hidden.delete(id);
          }
        }
      }
    }
    if (navClause) continue;

    if (/\binline\b/.test(clause) && /\b(?:progress|badges?)\b/.test(clause)) {
      patch.progressInlineBadges = on;
    } else if (/\bprogress\b/.test(clause)) {
      patch.progressEnabled = on;
    }
    if (/\boffline\b|\bsnapshot\b/.test(clause)) {
      patch.offlineSnapshot = on;
    }
    if (/\bnotes?\b/.test(clause)) {
      patch.calendarShowNotes = on;
    }
    if (/\bplanned(?:\s+events?)?\b/.test(clause)) {
      patch.calendarShowPlanned = on;
    }
    if (/\b(?:daily\s+)?metrics?\b/.test(clause)) {
      patch.calendarShowMetrics = on;
    }
    if (/\b(?:completed\s+)?activities\b/.test(clause)) {
      patch.calendarShowActivities = on;
    }
  }

  if (hiddenChanged) {
    patch.hiddenNavItems = DEMO_NAV_ORDER.filter((id) => hidden.has(id));
  }

  return patch as PreferencesPatch;
}

function demoPendingReply(
  prepared: Extract<PreparedAppAction, { ok: true }>,
  reply: string,
): ChatResult {
  const pending: PendingAction = {
    id: "demo-pending-1",
    tool: prepared.tool,
    label: prepared.label,
    arguments: prepared.arguments,
  };
  return { reply, actions: [], pending: [pending] };
}

/** Canned chat reply for the demo session. No network or AI key is used. */
export function buildDemoChatReply(
  messages: ChatMessage[],
  options: DemoChatOptions = {},
): ChatResult {
  const lastMessage = [...messages]
    .reverse()
    .find((message) => message.role === "user");
  const last = lastMessage?.content ?? "";
  const attachments = lastMessage?.attachments ?? [];
  if (attachments.length > 0) {
    const images = attachments.filter((item) => item.kind === "image").length;
    const files = attachments.length - images;
    const parts = [
      images > 0 ? `${images} image${images === 1 ? "" : "s"}` : null,
      files > 0 ? `${files} file${files === 1 ? "" : "s"}` : null,
    ].filter(Boolean);
    const names = attachments.map((item) => `"${item.name}"`).join(", ");
    return {
      reply: `I received your ${parts.join(
        " and ",
      )} (${names}), but the demo session cannot read images or files. Connect your own account and AI key to ask about attachments.`,
      actions: [],
      pending: [],
    };
  }
  const text = last.toLowerCase();
  const today =
    options.today && isValidDateKey(options.today)
      ? options.today
      : new Date().toISOString().slice(0, 10);
  const brainEntries = options.brain ?? [];
  const editableBrainEntries = brainEntries.filter(
    (entry) => entry.source !== "activity",
  );
  const matchesEditableNote = editableBrainEntries.some((entry) =>
    text.includes(entry.title.toLowerCase()),
  );
  const settingWords =
    /\b(?:calendar|planned|metrics?|sidebar|progress|offline|snapshot|inline|badges?)\b/.test(
      text,
    );
  const mentionsBrainOrNote =
    /\bbrain\b/.test(text) ||
    matchesEditableNote ||
    (!settingWords &&
      /\b(?:my|the|that|this)\s+(?:[\w'-]+\s+){0,4}notes?\b/.test(text));
  const brainEditIntent = BRAIN_EDIT_VERBS.test(text) && mentionsBrainOrNote;

  if (
    /\b(?:what can you do|what do you do|how can you help|what are your (?:skills|abilities))\b/.test(
      text,
    ) ||
    text.trim() === "help"
  ) {
    return {
      reply:
        "In the demo I can answer training questions from the sample week, change app settings in this browser (theme, accent, background, units, calendar display, and sidebar items), remember details in your Athlete Brain, edit brain notes, and prepare calendar events, notes, and edits to show how confirmation works. Demo calendar changes are read-only. Connect your own account to create real calendar events, manage Garmin workouts, and use live training data.",
      actions: [],
      pending: [],
    };
  }

  const explicitEventWord = /\b(?:events?|races?|notes?)\b/.test(text);
  const calendarWord = /\bcalendar\b/.test(text);
  const deleteVerb = /\b(?:delete|remove|cancel|drop)\b/.test(text);
  const updateVerb = /\b(?:update|move|reschedule|rename|edit|change)\b/.test(text);
  const createVerb = /\b(?:add|create|new|put|schedule|book)\b/.test(text);
  const activityWords =
    /\b(?:workout|run|ride|swim|session|tempo|intervals?|race|note|event)\b/.test(
      text,
    );
  const datePhrase =
    /\b(?:on|for)\s+(?:today|tomorrow|next\s+)?(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday|\d{4}-\d{2}-\d{2})\b/.test(
      text,
    );

  if (
    deleteVerb &&
    !brainEditIntent &&
    (explicitEventWord || (calendarWord && activityWords))
  ) {
    const eventId = parseDemoEventId(last);
    if (!eventId) {
      return {
        reply:
          'Tell me which event to delete with its event id, like "delete event 123". You can ask what is on your calendar to find ids.',
        actions: [],
        pending: [],
      };
    }
    const args: Record<string, unknown> = { eventId };
    const name = extractQuotedName(last);
    if (name) args.name = name;
    const date = parseDemoDate(text, today);
    if (date) args.date = date;
    const prepared = prepareAppWriteAction(
      "mytempo_delete_calendar_event",
      args,
    );
    if (!prepared.ok) return { reply: prepared.error, actions: [], pending: [] };
    return demoPendingReply(
      prepared,
      "I prepared this calendar change. Demo mode is read-only, so confirming it shows the read-only message instead of changing data.",
    );
  }

  if (
    updateVerb &&
    !brainEditIntent &&
    (explicitEventWord || (calendarWord && activityWords)) &&
    !deleteVerb
  ) {
    const eventId = parseDemoEventId(last);
    if (!eventId) {
      return {
        reply:
          'Tell me which event to change with its event id, like "move event 123 to Friday". You can ask what is on your calendar to find ids.',
        actions: [],
        pending: [],
      };
    }
    const category = demoEventCategory(text);
    const sport = category === "NOTE" ? undefined : demoEventSport(text);
    const date = parseDemoDate(text, today) ?? today;
    const name =
      extractQuotedName(last) ??
      extractRenamedName(last) ??
      deriveDemoEventName(text, category, sport ?? "Run");
    const args: Record<string, unknown> = { eventId, name, date, category };
    if (sport) args.sport = sport;
    const prepared = prepareAppWriteAction(
      "mytempo_update_calendar_event",
      args,
    );
    if (!prepared.ok) return { reply: prepared.error, actions: [], pending: [] };
    return demoPendingReply(
      prepared,
      "I prepared this calendar change. Demo mode is read-only, so confirming it shows the read-only message instead of changing data.",
    );
  }

  if (
    createVerb &&
    !brainEditIntent &&
    activityWords &&
    (calendarWord || explicitEventWord || datePhrase)
  ) {
    const built = buildDemoCreateEventArgs(last, today);
    if (!built.ok) return { reply: built.reply, actions: [], pending: [] };
    const prepared = prepareAppWriteAction(
      "mytempo_create_calendar_event",
      built.args,
    );
    if (!prepared.ok) return { reply: prepared.error, actions: [], pending: [] };
    return demoPendingReply(
      prepared,
      `I prepared "${String(prepared.arguments.name)}" for ${String(
        prepared.arguments.date,
      )}. Demo mode is read-only, so confirming it shows the read-only message instead of saving.`,
    );
  }

  if (
    /\b(?:what|which|any|list|show|see|check|tell)\b/.test(text) &&
    /\b(?:events?|races?|planned|schedule|calendar)\b/.test(text) &&
    !createVerb &&
    !deleteVerb &&
    !updateVerb
  ) {
    return {
      reply:
        "In the sample week, you have a 6 km easy run, an intervals session, and a long ride planned.",
      actions: [],
      pending: [],
    };
  }

  if (
    /\b(?:what are|what's|show|list|see|view)\b[^.]*\b(?:settings|preferences)\b/.test(
      text,
    ) &&
    !/\b(?:change|switch|set|update|turn|hide|enable|disable)\b/.test(text) &&
    options.preferences
  ) {
    const current = options.preferences;
    return {
      reply: `Current app settings: theme ${current.theme}, accent ${current.accent}, units ${
        current.units ?? "profile default"
      }, week starts on ${
        current.firstDayOfWeek === 1 ? "Monday" : "Sunday"
      }, default calendar view ${current.defaultCalendarView}, sidebar ${
        current.sidebarCollapsed ? "collapsed" : "expanded"
      }, hidden sidebar items: ${
        current.hiddenNavItems.length > 0
          ? current.hiddenNavItems.join(", ")
          : "none"
      }.`,
      actions: [],
      pending: [],
    };
  }

  if (brainEditIntent) {
    const entry = findDemoBrainEntry(last, editableBrainEntries);
    if (!entry) {
      const fact = brainEntries.find(
        (item) =>
          item.source === "activity" &&
          text.includes(item.title.toLowerCase()),
      );
      return {
        reply: fact
          ? `"${fact.title}" is an activity fact. It updates automatically from your activities, so it cannot be edited. Add your own note or ask me to remember a new detail.`
          : editableBrainEntries.length === 0
            ? 'There are no saved notes to edit yet. Tell me what to remember, like "remember that ...", or add a note on the Athlete Brain page.'
            : `Which note should I edit? Your saved notes are: ${editableBrainEntries
                .slice(0, 6)
                .map((item) => item.title)
                .join("; ")}.`,
        actions: [],
        pending: [],
      };
    }
    const parsed = parseDemoBrainEdit(last, entry);
    if (!parsed) {
      return {
        reply: `Tell me what to change in "${entry.title}", like "change my ${entry.title} note to say ...".`,
        actions: [],
        pending: [],
      };
    }
    const prepared = prepareAppWriteAction("mytempo_update_brain_entry", {
      id: entry.id,
      title: parsed.title,
      detail: parsed.detail,
    });
    if (prepared.ok) {
      return demoPendingReply(
        prepared,
        `I prepared an update for your Athlete Brain note "${parsed.title}". Confirm it below to save it in this browser.`,
      );
    }
  }

  const remember = /^\s*(?:please\s+)?remember(?:\s+that)?[\s:,-]+(.+)$/i.exec(
    last.trim(),
  );
  if (remember?.[1]) {
    const detail = remember[1].trim().replace(/\s+/g, " ").slice(0, 600);
    const title = detail
      .split(/\s+/)
      .slice(0, 7)
      .join(" ")
      .replace(/[.,;:!?]+$/, "")
      .slice(0, 80);
    let category: BrainCategory = "profile";
    if (/\b(?:injur|pain|sore|knee|back|ankle|hamstring|sleep|health|ill|sick)\b/.test(detail)) {
      category = "health";
    } else if (/\b(?:goal|race|target|marathon|aim|want to|plan to)\b/.test(detail)) {
      category = "goals";
    } else if (/\b(?:prefer|like|love|hate|favo(?:u)?rite|enjoy)\b/.test(detail)) {
      category = "preferences";
    } else if (/\b(?:train|run|bike|ride|swim|workout|session)\b/.test(detail)) {
      category = "training";
    }
    const existing = editableBrainEntries.find(
      (entry) => entry.title.toLowerCase() === title.toLowerCase(),
    );
    if (existing) {
      const prepared = prepareAppWriteAction("mytempo_update_brain_entry", {
        id: existing.id,
        title,
        detail,
      });
      if (prepared.ok) {
        return demoPendingReply(
          prepared,
          `I prepared an update to your Athlete Brain note "${title}". Confirm it below to save it in this browser.`,
        );
      }
    }
    const prepared = prepareAppWriteAction("mytempo_save_brain_entry", {
      title,
      detail,
      category,
    });
    if (prepared.ok) {
      return demoPendingReply(
        prepared,
        `I prepared a note for your Athlete Brain: "${title}". Confirm it below to save it in this browser.`,
      );
    }
  }

  if (
    /\b(?:athlete\s+)?brain\b/.test(text) &&
    /\b(?:what|show|list|see|view|know|remember|stored|saved)\b/.test(text)
  ) {
    const entries = brainEntries;
    return {
      reply:
        entries.length === 0
          ? 'Your Athlete Brain has no notes yet. Say "remember that ..." or add notes on the Athlete Brain page.'
          : `Your Athlete Brain has ${entries.length} ${
              entries.length === 1 ? "note" : "notes"
            }: ${entries
              .slice(0, 6)
              .map((entry) => `${entry.title} (${entry.detail})`)
              .join("; ")}${entries.length > 6 ? `; and ${entries.length - 6} more` : ""}. Open Athlete Brain to see them all.`,
      actions: [],
      pending: [],
    };
  }

  const patch = parseDemoSettingsPatch(text, options.preferences);
  if (Object.keys(patch).length > 0) {
    const prepared = prepareAppWriteAction(
      "mytempo_update_preferences",
      patch as Record<string, unknown>,
    );
    if (prepared.ok) {
      return demoPendingReply(
        prepared,
        `I prepared a settings change (${prepared.label.replace(
          /^Update settings:\s*/,
          "",
        )}). Confirm it below to apply it in this browser.`,
      );
    }
  }

  if (/\b(workout|plan|schedule|create|build|add)\b/.test(text)) {
    return {
      reply:
        "Demo mode cannot create workouts or change your calendar. Connect your account and Garmin MCP to plan real sessions. In the sample week, you have a 6 km easy run, an intervals session, and a long ride planned.",
      actions: [],
      pending: [],
    };
  }
  if (/\b(load|week|training|form|fitness|session|run)\b/.test(text)) {
    return {
      reply:
        "Sample training snapshot: last week had 5 sessions (3 runs, 1 ride, 1 strength), about 42 km of running, and a training load near 312. Fitness is steady and form is neutral. Open Fitness & wellness for the full charts.",
      actions: [],
      pending: [],
    };
  }
  if (/\b(shoe|shoes|gear|bike|mileage|alert)\b/.test(text)) {
    return {
      reply:
        "Gear lives in Tools → Gear. Add shoes, a bike, or other gear, set an alert mileage, and choose which runs or rides count; interval sessions can have their own shoe. You can add more than one item to an activity, and the distance splits evenly. In demo mode you can test the tracker with sample activities, but changes stay in this browser.",
      actions: [],
      pending: [],
    };
  }
  return {
    reply:
      'This is the zone2.fyi demo. You are looking at sample athlete Alex Morgan. Training data is read-only, and app settings, gear, and automation rules stay in this browser. Ask "what can you do" to see what the assistant can prepare. Connect your own account to use real training data.',
    actions: [],
    pending: [],
  };
}

function buildPeriodRecap(
  trigger: Extract<AutomationRule["trigger"], { type: "repeat" }>,
  activities: readonly AutomationActivity[],
  units: UnitSystem,
): string {
  const periodLabel = trigger.frequency === "monthly" ? "Last month" : "Last week";
  if (activities.length === 0) return `${periodLabel}: no matching activities.`;

  const sessions = activities.length;
  const totalMeters = activities.reduce(
    (sum, activity) => sum + (activity.distanceMeters ?? 0),
    0,
  );
  const totalLoad = activities.reduce(
    (sum, activity) => sum + (activity.trainingLoad ?? 0),
    0,
  );
  const counts = new Map<SportGroupId, number>();
  for (const activity of activities) {
    const group = getSportGroup(activity.type);
    counts.set(group, (counts.get(group) ?? 0) + 1);
  }
  const sportSummary = [...counts.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([group, count]) => {
      const [one, many] = SPORT_PLURALS[group];
      return `${count} ${count === 1 ? one : many}`;
    })
    .join(", ");

  const highlight = [...activities].sort(
    (a, b) =>
      (b.distanceMeters ?? 0) - (a.distanceMeters ?? 0) ||
      (b.trainingLoad ?? 0) - (a.trainingLoad ?? 0),
  )[0];
  const highlightDistance =
    highlight?.distanceMeters && highlight.distanceMeters > 0
      ? `${formatDistanceShort(highlight.distanceMeters, units)} `
      : "";

  const parts = [
    `${sessions} ${sessions === 1 ? "session" : "sessions"}`,
    totalMeters > 0 ? `${formatDistanceShort(totalMeters, units)} total` : null,
    sportSummary || null,
    totalLoad > 0 ? `load ${Math.round(totalLoad)}` : null,
  ].filter(Boolean);

  const highlightText = highlight
    ? ` Highlight: ${highlight.name}${highlightDistance ? ` (${highlightDistance.trim()})` : ""}.`
    : "";
  return `${periodLabel}: ${parts.join(", ")}.${highlightText}`;
}

export type DemoAutomationInput = {
  activity?: AutomationActivity;
  activities?: AutomationActivity[];
  periodStart?: string;
  periodEnd?: string;
};

/**
 * Deterministic stand-in for the AI automation preview so the demo shows
 * exactly what a rule would produce. Activity rules get one activity; repeat
 * rules get a recap of the activities in the tested period.
 */
export function buildDemoAutomationResult(
  rule: AutomationRule | AutomationRuleDraft,
  input: DemoAutomationInput,
  units: UnitSystem,
): AutomationResult {
  if (rule.trigger.type === "repeat") {
    const recap = buildPeriodRecap(
      rule.trigger,
      input.activities ?? [],
      units,
    );
    return applyRuleToResult(rule, {
      name: null,
      description: null,
      tag: null,
      recap,
      demo: true,
    });
  }

  const activity = input.activity;
  if (!activity) {
    return applyRuleToResult(rule, {
      name: null,
      description: null,
      tag: null,
      recap: null,
      demo: true,
    });
  }

  const distance = formatDistanceShort(activity.distanceMeters, units);
  const duration = formatDurationShort(activity.movingTimeSeconds) ?? "—";
  const pace =
    activity.averageSpeedMps !== null && activity.averageSpeedMps > 0
      ? formatPace(1000 / activity.averageSpeedMps, units)
      : null;
  const group = getSportGroup(activity.type);
  const sport = SPORT_GROUPS[group].label.toLowerCase();
  const prefix = timeOfDayLabel(activity.startedAt);
  const isQuality = /interval|lap|rep|tempo|threshold/i.test(activity.name);

  const name = isQuality
    ? `${prefix} ${distance} quality ${sport}`
    : `${prefix} ${distance} ${sport}`;

  const descriptionParts = [
    `${activity.name} on ${activity.date}: ${distance} in ${duration}`,
    pace ? `at ${pace}` : null,
    activity.averageHeartRate !== null
      ? `Average heart rate ${Math.round(activity.averageHeartRate)} bpm`
      : null,
  ].filter(Boolean);

  let description = descriptionParts.join(", ");
  if (activity.trainingLoad !== null) {
    description += `. Training load ${Math.round(activity.trainingLoad)}.`;
  } else {
    description += ".";
  }
  if (isQuality) {
    description += " A strong quality session with steady efforts.";
  }

  const recap = `Session recap: ${distance} ${sport} in ${duration}${
    pace ? ` at ${pace}` : ""
  }${isQuality ? ", with hard efforts" : ", kept mostly easy"}.${
    activity.trainingLoad !== null
      ? ` Load ${Math.round(activity.trainingLoad)}.`
      : ""
  } Keep the next day easy.`;

  return applyRuleToResult(rule, {
    name,
    description,
    tag: group,
    recap,
    demo: true,
  });
}

/* -------------------------------------------------------------------------- */
/* Demo AI training plan                                                      */
/* -------------------------------------------------------------------------- */

const NUMBER_WORDS: Record<string, number> = {
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
  eleven: 11,
  twelve: 12,
  sixteen: 16,
  twenty: 20,
};

export type DemoAiPlanInput = {
  prompt: string;
  today: DateKey;
  units: UnitSystem;
  weekStartsOn?: 0 | 1;
  raceDate?: DateKey | null;
  daysPerWeek?: number | null;
  goal?: PlanGoal | null;
};

function parseCount(token: string | undefined): number | null {
  if (!token) return null;
  const lower = token.toLowerCase();
  if (lower in NUMBER_WORDS) return NUMBER_WORDS[lower]!;
  const value = Number(lower);
  return Number.isFinite(value) ? value : null;
}

function detectPlanGoal(prompt: string): PlanGoal {
  const text = prompt.toLowerCase();
  if (/\bthreshold\b/.test(text)) return "threshold";
  if (/\b(?:speed|faster|quicker|sprint|speedwork)\b/.test(text)) return "speed";
  if (/\b(?:distance|endurance|longer|further|stamina|go further)\b/.test(text)) {
    return "distance";
  }
  return "race";
}

function detectPlanTemplate(prompt: string): PlanTemplateId {
  const text = prompt.toLowerCase();
  if (/\b(?:one|1)[\s-]*year\b|\b12[\s-]*months?\b|\byear[\s-]*(?:long|plan)\b/.test(text)) {
    return "year";
  }
  if (/half[\s-]*(?:iron(?:man)?|distance)|70\.3/.test(text)) return "half-iron";
  if (/olympic[\s-]*tri|standard tri/.test(text)) return "olympic";
  if (/sprint[\s-]*tri|\btriathlon\b/.test(text)) return "triathlon";
  if (/100\s*(?:mi|mile)|century/.test(text)) return "century";
  if (/(?:5|5\.0)\s*(?:k|km)\s*(?:swim|open[\s-]*water)/.test(text)) return "5k-swim";
  if (/\b50\s*k(?:m)?\b|ultra/.test(text)) return "50k";
  if (/\b15\s*k(?:m)?\b/.test(text)) return "15k";
  if (/10[\s-]*(?:mi|mile)/.test(text)) return "10mile";
  if (/half[\s-]*(?:marathon)?|21(?:\.1)?\s*k/.test(text)) return "half";
  if (/marathon|42(?:\.2)?\s*k/.test(text)) return "marathon";
  if (/\b1\s*(?:mi|mile)\b|one[\s-]*mile/.test(text)) return "mile";
  if (/\b5\s*k(?:m)?\b/.test(text)) return "5k";
  if (/\b10\s*k(?:m)?\b/.test(text)) return "10k";
  return "10k";
}

function detectLevel(prompt: string): PlanLevel {
  const text = prompt.toLowerCase();
  if (/beginner|new runner|new to running|from scratch|couch/.test(text)) {
    return "beginner";
  }
  if (/advanced|experienced|competitive|elite/.test(text)) return "advanced";
  return "intermediate";
}

function detectWeeks(prompt: string, templateId: PlanTemplateId): number {
  const template = getPlanTemplate(templateId);
  const match = /(\d{1,2}|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|sixteen|twenty)[\s-]*weeks?\b/i.exec(
    prompt,
  );
  const parsed = parseCount(match?.[1]);
  if (parsed === null) return template.defaultWeeks;
  return Math.min(template.maxWeeks, Math.max(template.minWeeks, Math.round(parsed)));
}

function detectDaysPerWeek(
  prompt: string,
  templateId: PlanTemplateId,
): number {
  const match =
    /(\d)\s*(?:days?|runs?|sessions?)\s*(?:a|per|each|\/)?\s*(?:week|wk)/i.exec(prompt) ??
    /(\d)\s*x\s*(?:a|per)?\s*(?:week|wk)/i.exec(prompt);
  const parsed = parseCount(match?.[1]);
  const fallback = templateId === "marathon" ? 5 : 4;
  if (parsed === null) return fallback;
  return Math.min(6, Math.max(3, Math.round(parsed)));
}

function detectLongRunDay(prompt: string): number {
  const text = prompt.toLowerCase();
  const days: Array<[RegExp, number]> = [
    [/\bsaturday\b/, 6],
    [/\bsunday\b/, 0],
    [/\bmonday\b/, 1],
    [/\btuesday\b/, 2],
    [/\bwednesday\b/, 3],
    [/\bthursday\b/, 4],
    [/\bfriday\b/, 5],
  ];
  for (const [pattern, day] of days) {
    if (pattern.test(text)) return day;
  }
  return 0;
}

function detectTargetTime(
  prompt: string,
  templateId: PlanTemplateId,
): string {
  const match =
    /(?:sub|under|goal(?: time)?(?: of)?|target(?: time)?(?: of)?|break)[\s-]+(\d{1,2}:\d{2}(?::\d{2})?)/i.exec(
      prompt,
    ) ?? /(?:sub|under)[\s-]+(\d{1,2}:\d{2})/i.exec(prompt);
  if (!match?.[1]) return "";
  const parsed = parseTargetTimeInput(match[1], templateId);
  return parsed.ok && parsed.seconds !== null ? match[1] : "";
}

/**
 * Deterministic stand-in for the AI plan route in demo mode. It reads the
 * distance, length, days per week, and goal time from the prompt, then uses
 * the same plan generator as the template builder so the demo shows a real,
 * personalized plan without calling a provider.
 */
export function buildDemoAiPlan(input: DemoAiPlanInput): AiTrainingPlan {
  const today = input.today;
  const prompt = input.prompt;
  const templateId = detectPlanTemplate(prompt);
  const template = getPlanTemplate(templateId);
  const level = detectLevel(prompt);
  const requestedWeeks = detectWeeks(prompt, templateId);
  const daysPerWeek = Math.min(
    6,
    Math.max(
      3,
      typeof input.daysPerWeek === "number"
        ? Math.round(input.daysPerWeek)
        : detectDaysPerWeek(prompt, templateId),
    ),
  );
  const longRunDay = String(detectLongRunDay(prompt));
  const targetTime = detectTargetTime(prompt, templateId);
  const goal = input.goal ?? detectPlanGoal(prompt);
  const startWeek = startOfWeekKey(today, 1);
  const defaultRaceDate = addDays(startWeek, requestedWeeks * 7 - 1);
  const unitMeters = input.units === "imperial" ? 1_609.344 : 1_000;
  const weeklyDistance = String(
    Math.round((template.baseWeeklyKm[level] * 1_000) / unitMeters),
  );

  let note = "";
  let raceDate = defaultRaceDate;
  const providedRace =
    input.raceDate && isValidDateKey(input.raceDate) && input.raceDate > today
      ? input.raceDate
      : null;
  if (providedRace) {
    const weekendWeeks =
      Math.floor(diffDays(startOfWeekKey(providedRace, 1), startWeek) / 7) + 1;
    if (weekendWeeks >= template.minWeeks) {
      raceDate = providedRace;
    } else {
      note = ` I moved race day to ${formatDemoDate(defaultRaceDate)} because ${formatDemoDate(
        providedRace,
      )} was too close for a safe ${template.name} build.`;
    }
  }

  const values: PlanFormValues = {
    templateId,
    goal,
    raceDate,
    daysPerWeek: String(daysPerWeek),
    weeklyDistance,
    level,
    targetTime,
    longRunDay,
  };
  let built = buildTrainingPlan(values, { today, units: input.units });
  if (!built.ok) {
    const fallback = defaultPlanForm(templateId, today, input.units);
    built = buildTrainingPlan(
      { ...fallback, daysPerWeek: String(daysPerWeek), level, longRunDay },
      { today, units: input.units },
    );
  }
  if (!built.ok) {
    // defaultPlanForm always produces a valid race date and inputs.
    throw new Error("Could not build the demo plan.");
  }
  const plan = built.plan;
  const sessionCount = plan.weeks.reduce(
    (sum, week) => sum + week.sessions.length,
    0,
  );

  const templateLabel = /\bplan$/i.test(template.name)
    ? template.name
    : `${template.name} plan`;
  return {
    title: `AI ${plan.title}`,
    summary: `A ${plan.summary.totalWeeks}-week ${templateLabel} for a ${level} athlete with ${daysPerWeek} training days a week, focused on ${goal}. It includes ${sessionCount} sessions and ends on ${formatDemoDate(
      plan.raceDate,
    )}.${note}`,
    raceDate: plan.raceDate,
    weeks: plan.weeks,
    notes: [
      ...plan.notes,
      "Demo plan: built from your prompt without calling an AI provider.",
    ],
  };
}

function formatDemoDate(dayKey: DateKey): string {
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${dayKey}T12:00:00Z`));
}
