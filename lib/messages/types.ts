/**
 * Shared, client-safe types for messaging. Server routes rebuild every
 * provider payload into these shapes before it reaches the browser.
 */

export type MessageSource = "mytempo" | "intervals";

export type ChatKind = "private" | "group" | "activity";

export type ChatMember = {
  id: string;
  name: string;
};

export type MessagePerson = {
  id: string;
  name: string;
  /** Short public hint such as a city or country, never an email address. */
  detail: string | null;
};

export type ChatSummary = {
  id: string;
  kind: ChatKind;
  name: string;
  preview: string | null;
  lastSenderName: string | null;
  updatedAt: string | null;
  unreadCount: number;
  otherAthleteId: string | null;
  members: ChatMember[];
  createdBy: string | null;
};

export type ChatMessage = {
  id: string;
  senderId: string;
  senderName: string;
  content: string;
  createdAt: string;
  mine: boolean;
  /** Provider message type, always "TEXT" for messages typed in zone2.fyi. */
  type: string;
};

export type MessagesMe = {
  id: string;
  name: string;
};

/** A coach or athlete linked through an accepted coaching request. */
export type DirectContact = {
  /** The contact's Zone2 public ID, used to open and send the chat. */
  id: string;
  name: string;
  /** The contact's role on the coaching link. */
  role: "coach" | "athlete";
  preview: string | null;
  lastSenderName: string | null;
  updatedAt: string | null;
};

export type MyTempoOverview = {
  source: "mytempo";
  configured: boolean;
  demo: boolean;
  me: MessagesMe;
  groups: ChatSummary[];
  people: MessagePerson[];
  /** Accepted coaches and athletes the account can message directly. */
  contacts: DirectContact[];
};

export type IntervalsOverview = {
  source: "intervals";
  demo: boolean;
  me: MessagesMe;
  chats: ChatSummary[];
  people: MessagePerson[];
};

export type ChatThread = {
  chat: ChatSummary;
  messages: ChatMessage[];
};
