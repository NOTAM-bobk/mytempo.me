import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { POST } from "@/app/api/ai/chat/route";
import type { ChatStreamEvent } from "@/lib/ai/chat";
import type { SessionPayload } from "@/lib/session";

const TODAY = "2026-12-20";
const ORIGIN = "http://localhost:3000";

let mockSession: SessionPayload | null = null;

vi.mock("@/lib/session-server", () => ({
  readSessionFromCookies: vi.fn(async () => mockSession),
}));

function demoSession(): SessionPayload {
  return {
    v: 1,
    sid: "test-session-id-123456",
    demo: true,
    demoDate: TODAY,
    iat: 1_700_000_000,
    exp: 1_800_000_000,
  };
}

beforeEach(() => {
  mockSession = demoSession();
});

afterEach(() => {
  mockSession = null;
  vi.unstubAllGlobals();
});

function makeRequest(body: unknown) {
  return new NextRequest(`${ORIGIN}/api/ai/chat`, {
    method: "POST",
    headers: {
      host: "localhost:3000",
      origin: ORIGIN,
      "content-type": "application/json",
    },
    body: JSON.stringify(body),
  });
}

async function readEvents(response: Response): Promise<ChatStreamEvent[]> {
  const text = await response.text();
  return text
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => JSON.parse(line) as ChatStreamEvent);
}

describe("POST /api/ai/chat", () => {
  it("streams a done event with pending calendar events in demo mode", async () => {
    const response = await POST(
      makeRequest({
        messages: [
          { role: "user", content: "Add a tempo run to my calendar tomorrow" },
        ],
        today: TODAY,
        weekStartsOn: 1,
        units: "metric",
      }),
    );

    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toContain(
      "application/x-ndjson",
    );
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(response.headers.get("vary")).toBe("Cookie");

    const events = await readEvents(response);
    expect(events).toHaveLength(1);
    const event = events[0]!;
    expect(event.type).toBe("done");
    if (event.type !== "done") return;
    expect(event.result.reply.length).toBeGreaterThan(0);
    expect(event.result.pending).toEqual([
      expect.objectContaining({
        tool: "mytempo_create_calendar_event",
        label: "Create calendar event: Tempo run on 2026-12-21",
      }),
    ]);
  });

  it("streams a pending settings change in demo mode", async () => {
    const response = await POST(
      makeRequest({
        messages: [
          {
            role: "user",
            content: "Switch to dark theme and hide Tools in the sidebar",
          },
        ],
        today: TODAY,
      }),
    );

    const events = await readEvents(response);
    expect(events).toHaveLength(1);
    const event = events[0]!;
    expect(event.type).toBe("done");
    if (event.type !== "done") return;
    expect(event.result.pending).toEqual([
      expect.objectContaining({
        tool: "mytempo_update_preferences",
        arguments: { theme: "dark", hiddenNavItems: ["tools"] },
      }),
    ]);
  });

  it("rate limits a session to 20 messages a minute with Retry-After", async () => {
    mockSession = { ...demoSession(), sid: "rate-limit-test-session-0001" };
    const body = {
      messages: [{ role: "user", content: "Hello" }],
      today: TODAY,
    };
    for (let index = 0; index < 20; index += 1) {
      const response = await POST(makeRequest(body));
      expect(response.status).toBe(200);
      await response.text();
    }

    const limited = await POST(makeRequest(body));
    expect(limited.status).toBe(429);
    expect(limited.headers.get("retry-after")).toMatch(/^\d+$/);
    const payload = (await limited.json()) as {
      error?: { code?: string; message?: string };
    };
    expect(payload.error?.code).toBe("rate_limited");
    expect(payload.error?.message).toBe("Too many messages at once.");
  });

  it("answers with a demo note when the message has attachments", async () => {
    const response = await POST(
      makeRequest({
        messages: [
          {
            role: "user",
            content: "What does this plan say?",
            attachments: [
              {
                kind: "file",
                name: "plan.txt",
                mimeType: "text/plain",
                text: "Mon: 5 km easy",
              },
            ],
          },
        ],
        today: TODAY,
      }),
    );
    expect(response.status).toBe(200);
    const events = await readEvents(response);
    const event = events[0]!;
    expect(event.type).toBe("done");
    if (event.type !== "done") return;
    expect(event.result.reply).toContain("demo session cannot read images or files");
    expect(event.result.reply).toContain("plan.txt");
  });

  it("accepts an image-only message and rejects invalid attachments", async () => {
    const image = {
      kind: "image",
      name: "run.png",
      mimeType: "image/png",
      dataUrl: "data:image/png;base64,iVBORw0KGgo=",
    };
    const accepted = await POST(
      makeRequest({
        messages: [{ role: "user", content: "", attachments: [image] }],
        today: TODAY,
      }),
    );
    expect(accepted.status).toBe(200);
    const events = await readEvents(accepted);
    const event = events[0]!;
    expect(event.type).toBe("done");
    if (event.type === "done") {
      expect(event.result.reply).toContain('1 image ("run.png")');
    }

    const file = {
      kind: "file",
      name: "notes.txt",
      mimeType: "text/plain",
      text: "hello",
    };
    const cases: Array<{ body: unknown; message: string }> = [
      {
        body: { messages: [{ role: "user", content: "  " }], today: TODAY },
        message: "Write a message or add an attachment first.",
      },
      {
        body: {
          messages: [
            {
              role: "user",
              content: "Too many files",
              attachments: Array.from({ length: 5 }, () => file),
            },
          ],
          today: TODAY,
        },
        message: "Attach up to 4 images or files at a time.",
      },
      {
        body: {
          messages: [
            { role: "assistant", content: "Hi", attachments: [file] },
          ],
          today: TODAY,
        },
        message: "Attachments are only supported on user messages.",
      },
      {
        body: {
          messages: [
            {
              role: "user",
              content: "Bad image",
              attachments: [
                { ...image, dataUrl: "data:image/png;base64,!!!!" },
              ],
            },
          ],
          today: TODAY,
        },
        message: "That image could not be read.",
      },
    ];
    for (const testCase of cases) {
      const rejected = await POST(makeRequest(testCase.body));
      expect(rejected.status).toBe(400);
      const payload = (await rejected.json()) as {
        error?: { code?: string; message?: string };
      };
      expect(payload.error?.code).toBe("validation_error");
      expect(payload.error?.message).toBe(testCase.message);
    }
  });

  it("rejects cross-site requests before streaming", async () => {
    const request = new NextRequest(`${ORIGIN}/api/ai/chat`, {
      method: "POST",
      headers: {
        host: "localhost:3000",
        origin: "https://evil.example",
        "content-type": "application/json",
      },
      body: JSON.stringify({
        messages: [{ role: "user", content: "Hello" }],
        today: TODAY,
      }),
    });
    const response = await POST(request);
    expect(response.status).toBe(403);
  });
});
