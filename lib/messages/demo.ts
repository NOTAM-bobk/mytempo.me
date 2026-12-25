import { addDays, type DateKey } from "@/lib/date-keys";
import { COMMUNITY_GROUP_ID } from "@/lib/messages/rules";
import type {
  ChatMessage,
  ChatSummary,
  DirectContact,
  IntervalsOverview,
  MessagePerson,
  MessagesMe,
  MyTempoOverview,
} from "@/lib/messages/types";

/**
 * Deterministic sample conversations for the read-only demo session. Dates
 * follow the demo viewer's local day so chats look current.
 */

export const DEMO_ME: MessagesMe = { id: "i0", name: "Alex Morgan" };

export const DEMO_PEOPLE: MessagePerson[] = [
  { id: "i40021", name: "Maya Chen", detail: "Boulder, United States" },
  { id: "i40055", name: "Jonas Weber", detail: "Zurich, Switzerland" },
  { id: "i40088", name: "Priya Nair", detail: "London, United Kingdom" },
  { id: "i40121", name: "Tomás Silva", detail: "Lisbon, Portugal" },
  { id: "i40144", name: "Lena Fischer", detail: "Berlin, Germany" },
];

type DemoEntry = {
  senderId: string;
  senderName: string;
  content: string;
  dayOffset: number;
  time: string;
};

function timestamp(today: DateKey, entry: DemoEntry): string {
  return `${addDays(today, entry.dayOffset)}T${entry.time}:00Z`;
}

function buildMessages(
  today: DateKey,
  entries: readonly DemoEntry[],
  prefix: string,
): ChatMessage[] {
  return entries.map((entry, index) => ({
    id: `${prefix}-${index + 1}`,
    senderId: entry.senderId,
    senderName: entry.senderName,
    content: entry.content,
    createdAt: timestamp(today, entry),
    mine: entry.senderId === DEMO_ME.id,
    type: "TEXT",
  }));
}

function summarize(
  base: Omit<ChatSummary, "preview" | "lastSenderName" | "updatedAt">,
  messages: readonly ChatMessage[],
): ChatSummary {
  const last = messages[messages.length - 1];
  return {
    ...base,
    preview: last ? last.content.replace(/\s+/g, " ").slice(0, 160) : null,
    lastSenderName: last?.senderName ?? null,
    updatedAt: last?.createdAt ?? null,
  };
}

const GROUP_FIXTURES: Array<{
  id: string;
  name: string;
  members: Array<{ id: string; name: string }>;
  entries: DemoEntry[];
}> = [
  {
    id: COMMUNITY_GROUP_ID,
    name: "Zone2 Community",
    members: [
      { id: "i40021", name: "Maya Chen" },
      { id: "i40055", name: "Jonas Weber" },
      { id: "i40088", name: "Priya Nair" },
      { id: "i40121", name: "Tomás Silva" },
    ],
    entries: [
      {
        senderId: "i40021",
        senderName: "Maya Chen",
        content:
          "Welcome to Zone2 Community. Share your easy days, race plans, and questions here.",
        dayOffset: -1,
        time: "09:00",
      },
      {
        senderId: "i40055",
        senderName: "Jonas Weber",
        content: "Sunday long run check-in: who is heading out?",
        dayOffset: 0,
        time: "07:30",
      },
    ],
  },
  {
    id: "7c1f5e4a-2b1d-4f0a-9d63-6a1b2c3d4e5f",
    name: "Weekend long run crew",
    members: [
      { id: "i40021", name: "Maya Chen" },
      { id: "i40055", name: "Jonas Weber" },
      { id: "i40088", name: "Priya Nair" },
    ],
    entries: [
      {
        senderId: "i40021",
        senderName: "Maya Chen",
        content: "Sunday long run is on. 18 km, easy pace, coffee after?",
        dayOffset: -2,
        time: "18:12",
      },
      {
        senderId: "i0",
        senderName: "Alex Morgan",
        content: "I am in. Let's keep the first 10 km properly easy.",
        dayOffset: -2,
        time: "18:20",
      },
      {
        senderId: "i40055",
        senderName: "Jonas Weber",
        content: "Works for me. I can bring the flat route along the river.",
        dayOffset: -1,
        time: "07:45",
      },
      {
        senderId: "i40088",
        senderName: "Priya Nair",
        content: "Count me in. 8:30 at the bridge?",
        dayOffset: 0,
        time: "08:05",
      },
    ],
  },
  {
    id: "b2c9a0d1-6e3f-4a87-8f52-1d2e3f4a5b6c",
    name: "Tempo Tuesday",
    members: [
      { id: "i40144", name: "Lena Fischer" },
      { id: "i40121", name: "Tomás Silva" },
    ],
    entries: [
      {
        senderId: "i40144",
        senderName: "Lena Fischer",
        content: "Track session is 5 x 1 km at threshold. Who is pacing?",
        dayOffset: -3,
        time: "12:04",
      },
      {
        senderId: "i0",
        senderName: "Alex Morgan",
        content: "Happy to take the first two reps. Target around 4:05 per km.",
        dayOffset: -3,
        time: "12:18",
      },
      {
        senderId: "i40121",
        senderName: "Tomás Silva",
        content: "Perfect. I will bring the cones and a spare watch.",
        dayOffset: -3,
        time: "12:31",
      },
    ],
  },
];

const INTERVALS_FIXTURES: Array<{
  id: string;
  kind: ChatSummary["kind"];
  name: string;
  otherAthleteId: string | null;
  members: Array<{ id: string; name: string }>;
  unreadCount: number;
  entries: DemoEntry[];
}> = [
  {
    id: "91001",
    kind: "private",
    name: "Maya Chen",
    otherAthleteId: "i40021",
    members: [{ id: "i40021", name: "Maya Chen" }],
    unreadCount: 1,
    entries: [
      {
        senderId: "i0",
        senderName: "Alex Morgan",
        content: "Great workout this morning. That last tempo block looked strong.",
        dayOffset: -1,
        time: "09:12",
      },
      {
        senderId: "i40021",
        senderName: "Maya Chen",
        content: "Thanks! I held back on the first half like we talked about.",
        dayOffset: -1,
        time: "09:30",
      },
      {
        senderId: "i40021",
        senderName: "Maya Chen",
        content: "Are you still up for an easy ride on Thursday?",
        dayOffset: 0,
        time: "07:48",
      },
    ],
  },
  {
    id: "91002",
    kind: "group",
    name: "Riverside Run Club",
    otherAthleteId: null,
    members: [
      { id: "i40021", name: "Maya Chen" },
      { id: "i40055", name: "Jonas Weber" },
      { id: "i40088", name: "Priya Nair" },
      { id: "i40121", name: "Tomás Silva" },
    ],
    unreadCount: 0,
    entries: [
      {
        senderId: "i40055",
        senderName: "Jonas Weber",
        content: "Interval night moves to the track this week. Warm up at 6:45.",
        dayOffset: -2,
        time: "16:05",
      },
      {
        senderId: "i40088",
        senderName: "Priya Nair",
        content: "I will bring the timing gate. See everyone there.",
        dayOffset: -1,
        time: "10:22",
      },
    ],
  },
  {
    id: "91003",
    kind: "private",
    name: "Jonas Weber",
    otherAthleteId: "i40055",
    members: [{ id: "i40055", name: "Jonas Weber" }],
    unreadCount: 0,
    entries: [
      {
        senderId: "i40055",
        senderName: "Jonas Weber",
        content: "Nice consistency this month. Your fitness line is climbing steadily.",
        dayOffset: -4,
        time: "19:02",
      },
      {
        senderId: "i0",
        senderName: "Alex Morgan",
        content: "Thanks Jonas. Keeping most days easy has helped a lot.",
        dayOffset: -4,
        time: "19:16",
      },
    ],
  },
];

const DIRECT_FIXTURES: Array<{
  peer: { id: string; name: string; role: DirectContact["role"] };
  entries: DemoEntry[];
}> = [
  {
    peer: { id: "Z2-CACH2345", name: "Maya Chen", role: "coach" },
    entries: [
      {
        senderId: "Z2-CACH2345",
        senderName: "Maya Chen",
        content:
          "Hi Alex, I added your threshold session for Thursday. You can see it on your calendar now.",
        dayOffset: -1,
        time: "17:30",
      },
      {
        senderId: "i0",
        senderName: "Alex Morgan",
        content: "Thanks Coach! I will do it after work.",
        dayOffset: -1,
        time: "17:42",
      },
      {
        senderId: "Z2-CACH2345",
        senderName: "Maya Chen",
        content: "Great. Keep the warm-up easy and tell me how it feels.",
        dayOffset: 0,
        time: "08:10",
      },
    ],
  },
];

function demoDirectMessagesFor(
  peerId: string,
  today: DateKey,
): ChatMessage[] | null {
  const fixture = DIRECT_FIXTURES.find((item) => item.peer.id === peerId);
  if (!fixture) return null;
  return buildMessages(today, fixture.entries, `direct-${fixture.peer.id}`);
}

function demoDirectContacts(today: DateKey): DirectContact[] {
  return DIRECT_FIXTURES.map((fixture) => {
    const messages = buildMessages(
      today,
      fixture.entries,
      `direct-${fixture.peer.id}`,
    );
    const last = messages[messages.length - 1];
    return {
      id: fixture.peer.id,
      name: fixture.peer.name,
      role: fixture.peer.role,
      preview: last ? last.content.replace(/\s+/g, " ").slice(0, 160) : null,
      lastSenderName: last?.senderName ?? null,
      updatedAt: last?.createdAt ?? null,
    };
  });
}

export function demoMyTempoOverview(today: DateKey): MyTempoOverview {
  const groups = GROUP_FIXTURES.map((fixture) =>
    summarize(
      {
        id: fixture.id,
        kind: "group",
        name: fixture.name,
        unreadCount: 0,
        otherAthleteId: null,
        members: [{ id: DEMO_ME.id, name: DEMO_ME.name }, ...fixture.members],
        createdBy: DEMO_ME.id,
      },
      buildMessages(today, fixture.entries, fixture.id),
    ),
  ).sort((a, b) => {
    const pinned =
      Number(b.id === COMMUNITY_GROUP_ID) - Number(a.id === COMMUNITY_GROUP_ID);
    if (pinned !== 0) return pinned;
    return (b.updatedAt ?? "").localeCompare(a.updatedAt ?? "");
  });

  return {
    source: "mytempo",
    configured: true,
    demo: true,
    me: DEMO_ME,
    groups,
    people: DEMO_PEOPLE,
    contacts: demoDirectContacts(today),
  };
}

export function demoMyTempoMessages(
  groupId: string,
  today: DateKey,
): ChatMessage[] | null {
  const fixture = GROUP_FIXTURES.find((group) => group.id === groupId);
  if (!fixture) return null;
  return buildMessages(today, fixture.entries, fixture.id);
}

/** Demo direct chat with a coach, keyed by the coach's public ID. */
export function demoDirectMessages(
  contactId: string,
  today: DateKey,
): ChatMessage[] | null {
  return demoDirectMessagesFor(contactId.trim().toUpperCase(), today);
}

export function demoIntervalsOverview(today: DateKey): IntervalsOverview {
  const chats = INTERVALS_FIXTURES.map((fixture) =>
    summarize(
      {
        id: fixture.id,
        kind: fixture.kind,
        name: fixture.name,
        unreadCount: fixture.unreadCount,
        otherAthleteId: fixture.otherAthleteId,
        members: fixture.members,
        createdBy: null,
      },
      buildMessages(today, fixture.entries, `intervals-${fixture.id}`),
    ),
  ).sort((a, b) => (b.updatedAt ?? "").localeCompare(a.updatedAt ?? ""));

  return {
    source: "intervals",
    demo: true,
    me: DEMO_ME,
    chats,
    people: DEMO_PEOPLE,
  };
}

export function demoIntervalsMessages(
  chatId: string,
  today: DateKey,
): ChatMessage[] | null {
  const fixture = INTERVALS_FIXTURES.find((chat) => chat.id === chatId);
  if (!fixture) return null;
  return buildMessages(today, fixture.entries, `intervals-${fixture.id}`);
}
