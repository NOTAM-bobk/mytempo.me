import { describe, expect, it } from "vitest";
import {
  demoIntervalsMessages,
  demoIntervalsOverview,
  demoMyTempoMessages,
  demoMyTempoOverview,
} from "@/lib/messages/demo";
import {
  athleteRefSchema,
  cleanDisplayName,
  cleanMessageContent,
  groupNameSchema,
  mytempoActionSchema,
  toPublicIntervalsChat,
  toPublicIntervalsChats,
  toPublicIntervalsMessages,
  toPublicIntervalsPeople,
  toPublicIntervalsSendResult,
} from "@/lib/messages/rules";

const TODAY = "2026-12-20";
const ME = "i12345";

describe("message sanitizers", () => {
  it("rebuilds intervals.icu chats without private fields", () => {
    const raw = {
      id: 91001,
      type: "PRIVATE",
      name: "  Maya   Chen ",
      other_athlete_id: "i40021",
      new_message_count: 3,
      updated: "2026-12-20T09:00:00Z",
      created: "2026-12-01T09:00:00Z",
      members: [
        {
          athlete_id: "i40021",
          name: "Maya Chen",
          email: "maya@secret.test",
          profile_medium: "https://secret.test/maya.jpg",
        },
        { athlete_id: "i40021", name: "Duplicate" },
        { athlete_id: "i40000", firstname: "Jonas", lastname: "Weber" },
      ],
      last_message: {
        content: "  See you at 8.\nBring a light. ",
        name: "Maya Chen",
        email: "maya@secret.test",
      },
      email: "chat@secret.test",
    };

    const chat = toPublicIntervalsChat(raw, ME);
    expect(chat).toEqual({
      id: "91001",
      kind: "private",
      name: "Maya Chen",
      preview: "See you at 8. Bring a light.",
      lastSenderName: "Maya Chen",
      updatedAt: "2026-12-20T09:00:00Z",
      unreadCount: 3,
      otherAthleteId: "i40021",
      members: [
        { id: "i40021", name: "Maya Chen" },
        { id: "i40000", name: "Jonas Weber" },
      ],
      createdBy: null,
    });
    expect(JSON.stringify(chat)).not.toContain("secret.test");
  });

  it("sorts chats by latest update and skips records without ids", () => {
    const chats = toPublicIntervalsChats(
      [
        { id: 1, type: "GROUP", name: "Old group", updated: "2026-12-18T10:00:00Z" },
        { id: 2, type: "ACTIVITY", name: "New activity chat", updated: "2026-12-20T10:00:00Z" },
        { name: "No id" },
        null,
      ],
      ME,
    );
    expect(chats?.map((chat) => chat.id)).toEqual(["2", "1"]);
    expect(chats?.[0]?.kind).toBe("activity");
    expect(toPublicIntervalsChats({ not: "a list" }, ME)).toBeNull();
  });

  it("drops deleted and empty messages and keeps line breaks", () => {
    const messages = toPublicIntervalsMessages(
      [
        {
          id: 102,
          athlete_id: "i40021",
          name: "Maya Chen",
          content: "Line one\r\n\r\nLine\u0007 two",
          created: "2026-12-20T09:05:00Z",
          type: "TEXT",
          email: "maya@secret.test",
        },
        { id: 103, athlete_id: "i40021", name: "Maya", content: "Gone", deleted: true },
        { id: 104, athlete_id: "i40021", name: "Maya", content: "   " },
        {
          id: 101,
          athlete_id: ME,
          name: "Alex Morgan",
          content: "Earlier",
          created: "2026-12-20T09:00:00Z",
        },
      ],
      ME,
      "91001",
    );

    expect(messages).toEqual([
      {
        id: "91001:102",
        senderId: "i40021",
        senderName: "Maya Chen",
        content: "Line one\n\nLine two",
        createdAt: "2026-12-20T09:05:00Z",
        mine: false,
        type: "TEXT",
      },
      {
        id: "91001:101",
        senderId: ME,
        senderName: "Alex Morgan",
        content: "Earlier",
        createdAt: "2026-12-20T09:00:00Z",
        mine: true,
        type: "TEXT",
      },
    ]);
    expect(toPublicIntervalsMessages("nope", ME, "1")).toBeNull();
  });

  it("builds a public people list without self, emails, or photos", () => {
    const people = toPublicIntervalsPeople(
      [
        { id: "i12345", name: "Me", email: "me@secret.test" },
        {
          id: "i40021",
          name: "Maya Chen",
          city: "Boulder",
          state: "CO",
          country: "United States",
          email: "maya@secret.test",
          profile_medium: "https://secret.test/maya.jpg",
        },
        { id: "i40055", firstname: "Jonas", lastname: "Weber", country: "Switzerland" },
        { id: "i40021", name: "Duplicate" },
        { id: "i40088" },
      ],
      ME,
    );

    expect(people).toEqual([
      { id: "i40088", name: "Athlete i40088", detail: null },
      { id: "i40055", name: "Jonas Weber", detail: "Switzerland" },
      { id: "i40021", name: "Maya Chen", detail: "Boulder, CO, United States" },
    ]);
    expect(JSON.stringify(people)).not.toContain("secret.test");
    expect(toPublicIntervalsPeople({ not: "a list" }, ME)).toEqual([]);
  });

  it("reads send results from full and id-only responses", () => {
    const full = toPublicIntervalsSendResult(
      {
        id: 500,
        message: {
          id: 500,
          athlete_id: ME,
          name: "Alex Morgan",
          content: "Hello",
          created: "2026-12-20T09:10:00Z",
          email: "me@secret.test",
        },
        new_chat: {
          id: 91005,
          type: "PRIVATE",
          name: "Maya Chen",
          other_athlete_id: "i40021",
        },
      },
      ME,
    );
    expect(full.chat?.id).toBe("91005");
    expect(full.message?.id).toBe("91005:500");
    expect(full.message?.mine).toBe(true);
    expect(JSON.stringify(full)).not.toContain("secret.test");

    const idOnly = toPublicIntervalsSendResult({ id: 501 }, ME);
    expect(idOnly).toEqual({ message: null, chat: null });
  });

  it("cleans display names and message content", () => {
    expect(cleanDisplayName("  Maya\u0000  Chen ", "Athlete")).toBe("Maya Chen");
    expect(cleanDisplayName("   ", "Athlete")).toBe("Athlete");
    expect(cleanMessageContent("  Hi\u0000 there\r\nfriend  ")).toBe(
      "Hi there\nfriend",
    );
    expect(cleanMessageContent("x".repeat(2_500))).toHaveLength(2_000);
  });
});

describe("message request validation", () => {
  it("validates athlete refs, group names, and message content", () => {
    expect(athleteRefSchema.safeParse("i12345").success).toBe(true);
    expect(athleteRefSchema.safeParse("i40021").success).toBe(true);
    expect(athleteRefSchema.safeParse("").success).toBe(false);
    expect(athleteRefSchema.safeParse("i12345; drop table").success).toBe(false);
    expect(athleteRefSchema.safeParse("x".repeat(41)).success).toBe(false);

    expect(groupNameSchema.parse("  Weekend   crew ")).toBe("Weekend crew");
    expect(groupNameSchema.safeParse("A").success).toBe(false);
    expect(groupNameSchema.safeParse("x".repeat(61)).success).toBe(false);
  });

  it("accepts only supported Mytempo actions with valid fields", () => {
    const groupId = "7c1f5e4a-2b1d-4f0a-9d63-6a1b2c3d4e5f";
    expect(
      mytempoActionSchema.safeParse({
        action: "send",
        groupId,
        content: "  Hello team  ",
      }),
    ).toMatchObject({ success: true, data: { content: "Hello team" } });
    expect(
      mytempoActionSchema.safeParse({
        action: "create_group",
        name: "Run crew",
        members: [{ id: "i40021", name: "Maya" }],
      }).success,
    ).toBe(true);
    expect(
      mytempoActionSchema.safeParse({
        action: "add_member",
        groupId,
        member: { id: "i40021", name: "Maya" },
      }).success,
    ).toBe(true);
    expect(
      mytempoActionSchema.safeParse({
        action: "send",
        groupId: "not-a-uuid",
        content: "Hello",
      }).success,
    ).toBe(false);
    expect(
      mytempoActionSchema.safeParse({
        action: "delete_group",
        groupId,
      }).success,
    ).toBe(true);
    expect(
      mytempoActionSchema.safeParse({
        action: "rename_group",
        groupId,
        name: "Track club",
      }).success,
    ).toBe(true);
    expect(
      mytempoActionSchema.safeParse({
        action: "delete_message",
        groupId,
      }).success,
    ).toBe(false);
    expect(
      mytempoActionSchema.safeParse({
        action: "send",
        groupId,
        content: "   ",
      }).success,
    ).toBe(false);
  });
});

describe("demo message data", () => {
  it("builds Mytempo Group samples with the demo viewer as a member", () => {
    const overview = demoMyTempoOverview(TODAY);
    expect(overview.demo).toBe(true);
    expect(overview.configured).toBe(true);
    expect(overview.groups.length).toBeGreaterThanOrEqual(2);
    expect(overview.groups[0]?.members[0]?.id).toBe("i0");
    expect(overview.groups[0]?.preview).toBeTruthy();
    expect(overview.people.length).toBeGreaterThan(0);

    const group = overview.groups.find((item) =>
      item.name.includes("Weekend"),
    )!;
    const messages = demoMyTempoMessages(group.id, TODAY);
    expect(messages?.length).toBeGreaterThan(0);
    expect(messages?.some((message) => message.mine)).toBe(true);
    expect(demoMyTempoMessages("unknown", TODAY)).toBeNull();
  });

  it("builds intervals.icu samples with unread and group chats", () => {
    const overview = demoIntervalsOverview(TODAY);
    expect(overview.demo).toBe(true);
    expect(overview.chats.some((chat) => chat.unreadCount > 0)).toBe(true);
    expect(overview.chats.some((chat) => chat.kind === "group")).toBe(true);

    const first = overview.chats[0]!;
    const messages = demoIntervalsMessages(first.id, TODAY);
    expect(messages?.length).toBeGreaterThan(0);
    expect(messages?.[0]?.createdAt.startsWith("2026-12-")).toBe(true);
    expect(demoIntervalsMessages("missing", TODAY)).toBeNull();
  });
});
