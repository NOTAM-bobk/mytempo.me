import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import {
  runAiChat,
  type ChatMessage,
  type ChatResult,
  type ChatStreamEvent,
} from "@/lib/ai/chat";
import {
  CHAT_ATTACHMENT_IMAGE_DATA_URL_MAX_CHARS,
  CHAT_ATTACHMENT_TEXT_MAX_CHARS,
  MAX_CHAT_ATTACHMENTS,
} from "@/lib/ai/attachments";
import { resolveAiConfig } from "@/lib/ai/config";
import { aiChatFailure } from "@/lib/ai/errors";
import { encodeNdjsonEvent } from "@/lib/ai/ndjson";
import {
  isValidDateKey,
  MAX_DATE_KEY,
  MIN_DATE_KEY,
  type DateKey,
} from "@/lib/date-keys";
import { BRAIN_CATEGORIES, BRAIN_SOURCES } from "@/lib/brain";
import { buildDemoChatReply } from "@/lib/demo/ai";
import { jsonError } from "@/lib/http";
import { preferencesSchema } from "@/lib/prefs";
import {
  aiChatDailyLimiter,
  aiChatHourlyLimiter,
  aiRateLimiter,
  type SlidingWindowRateLimiter,
} from "@/lib/security/rate-limit";
import { isSameOriginRequest } from "@/lib/security/same-origin";
import { readSessionFromCookies } from "@/lib/session-server";
import type { UnitSystem } from "@/lib/units";

export const maxDuration = 60;

const MAX_BODY_LENGTH = 7_000_000;

const brainChatEntrySchema = z
  .object({
    id: z.string().trim().min(1).max(80),
    title: z.string().trim().min(1).max(80),
    detail: z.string().trim().max(600),
    category: z.enum(BRAIN_CATEGORIES),
    source: z.enum(BRAIN_SOURCES),
  })
  .strict();

const chatAttachmentSchema = z.discriminatedUnion("kind", [
  z
    .object({
      kind: z.literal("image"),
      name: z.string().trim().min(1).max(120),
      mimeType: z.enum(["image/png", "image/jpeg", "image/webp", "image/gif"]),
      dataUrl: z
        .string()
        .max(CHAT_ATTACHMENT_IMAGE_DATA_URL_MAX_CHARS)
        .regex(
          /^data:image\/(?:png|jpeg|webp|gif);base64,[A-Za-z0-9+/]+=*$/,
          "That image could not be read.",
        ),
    })
    .strict(),
  z
    .object({
      kind: z.literal("file"),
      name: z.string().trim().min(1).max(120),
      mimeType: z.string().trim().max(120),
      text: z.string().min(1).max(CHAT_ATTACHMENT_TEXT_MAX_CHARS),
    })
    .strict(),
]);

const chatMessageSchema = z
  .object({
    role: z.enum(["user", "assistant"]),
    content: z
      .string()
      .trim()
      .max(4_000, "Keep each message to 4,000 characters or fewer."),
    attachments: z
      .array(chatAttachmentSchema)
      .max(
        MAX_CHAT_ATTACHMENTS,
        `Attach up to ${MAX_CHAT_ATTACHMENTS} images or files at a time.`,
      )
      .optional(),
  })
  .strict()
  .superRefine((message, context) => {
    if (message.role === "assistant" && message.content.length === 0) {
      context.addIssue({
        code: "custom",
        path: ["content"],
        message: "Write a message first.",
      });
      return;
    }
    if (
      message.role === "user" &&
      message.content.length === 0 &&
      (message.attachments?.length ?? 0) === 0
    ) {
      context.addIssue({
        code: "custom",
        path: ["content"],
        message: "Write a message or add an attachment first.",
      });
    }
    if (
      message.role === "assistant" &&
      (message.attachments?.length ?? 0) > 0
    ) {
      context.addIssue({
        code: "custom",
        path: ["attachments"],
        message: "Attachments are only supported on user messages.",
      });
    }
  });

const chatRequestSchema = z
  .object({
    messages: z
      .array(chatMessageSchema)
      .min(1, "Send a message first.")
      .max(20, "This chat is too long. Start a new chat."),
    today: z
      .string()
      .refine(
        (value) =>
          isValidDateKey(value) &&
          value >= MIN_DATE_KEY &&
          value <= MAX_DATE_KEY,
      )
      .optional(),
    weekStartsOn: z.union([z.literal(0), z.literal(1)]).optional(),
    units: z.enum(["metric", "imperial"]).optional(),
    preferences: preferencesSchema.optional(),
    brain: z.array(brainChatEntrySchema).max(80).optional(),
  })
  .strict();

function ndjsonResponse(stream: ReadableStream<Uint8Array>): NextResponse {
  const response = new NextResponse(stream, { status: 200 });
  response.headers.set("Content-Type", "application/x-ndjson; charset=utf-8");
  response.headers.set("Cache-Control", "no-store");
  response.headers.set("Vary", "Cookie");
  return response;
}

/** One done event for replies that do not stream (demo mode). */
function singleResultStream(result: ChatResult): ReadableStream<Uint8Array> {
  const encoder = new TextEncoder();
  return new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(
        encoder.encode(encodeNdjsonEvent({ type: "done", result })),
      );
      controller.close();
    },
  });
}

async function readJsonBody(
  request: NextRequest,
): Promise<{ ok: true; body: unknown } | { ok: false; response: NextResponse }> {
  const contentType = request.headers.get("content-type")?.toLowerCase() ?? "";
  if (!contentType.startsWith("application/json")) {
    return {
      ok: false,
      response: jsonError(415, "validation_error", "Send this request as JSON."),
    };
  }
  const declaredLength = Number(request.headers.get("content-length") ?? "0");
  if (Number.isFinite(declaredLength) && declaredLength > MAX_BODY_LENGTH) {
    return {
      ok: false,
      response: jsonError(413, "validation_error", "The request is too large."),
    };
  }
  let raw: string;
  try {
    raw = await request.text();
  } catch {
    return {
      ok: false,
      response: jsonError(400, "validation_error", "Could not read the request."),
    };
  }
  if (raw.length > MAX_BODY_LENGTH) {
    return {
      ok: false,
      response: jsonError(413, "validation_error", "The request is too large."),
    };
  }
  try {
    return { ok: true, body: JSON.parse(raw) as unknown };
  } catch {
    return {
      ok: false,
      response: jsonError(400, "validation_error", "Send a valid JSON body."),
    };
  }
}

export async function POST(request: NextRequest) {
  if (!isSameOriginRequest(request)) {
    return jsonError(403, "forbidden", "This request came from another site.");
  }

  const session = await readSessionFromCookies();
  if (!session) {
    return jsonError(401, "reauth_required", "Connect an account to continue.");
  }
  if (!session.demo && !resolveAiConfig(session)) {
    return jsonError(
      409,
      "ai_not_configured",
      "Add an AI key in Settings to chat with the assistant.",
    );
  }

  const parsedBody = await readJsonBody(request);
  if (!parsedBody.ok) return parsedBody.response;

  const parsed = chatRequestSchema.safeParse(parsedBody.body);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    const field =
      typeof issue?.path[0] === "string" ? issue.path[0] : undefined;
    return jsonError(
      400,
      "validation_error",
      issue?.message ?? "Check your message and try again.",
      field ? { field } : undefined,
    );
  }

  // Three layers per session: a short burst guard, an hourly guard, and a
  // daily ceiling. Each check only runs when the layer before it allowed the
  // request, so a blocked request never spends quota in the other windows.
  const chatRateLimits: readonly [SlidingWindowRateLimiter, string][] = [
    [aiRateLimiter, "Too many messages at once."],
    [aiChatHourlyLimiter, "You reached the hourly message limit."],
    [aiChatDailyLimiter, "You reached the daily message limit."],
  ];
  for (const [limiter, message] of chatRateLimits) {
    const limit = limiter.check(session.sid);
    if (!limit.allowed) {
      return jsonError(429, "rate_limited", message, {
        headers: { "Retry-After": String(limit.retryAfterSeconds) },
      });
    }
  }

  if (session.demo) {
    const demoToday =
      parsed.data.today ??
      session.demoDate ??
      new Date().toISOString().slice(0, 10);
    const result = buildDemoChatReply(parsed.data.messages, {
      today: demoToday,
      preferences: parsed.data.preferences,
      brain: parsed.data.brain,
    });
    return ndjsonResponse(singleResultStream(result));
  }

  const today: DateKey =
    parsed.data.today ?? new Date().toISOString().slice(0, 10);
  const units: UnitSystem = parsed.data.units ?? "metric";
  const encoder = new TextEncoder();
  let closed = false;
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (event: ChatStreamEvent) => {
        if (closed) return;
        try {
          controller.enqueue(encoder.encode(encodeNdjsonEvent(event)));
        } catch {
          closed = true;
        }
      };
      try {
        const result = await runAiChat(
          {
            messages: parsed.data.messages as ChatMessage[],
            today,
            weekStartsOn: parsed.data.weekStartsOn ?? 1,
            units,
            session,
            ...(parsed.data.preferences
              ? { preferences: parsed.data.preferences }
              : {}),
            ...(parsed.data.brain ? { brain: parsed.data.brain } : {}),
            signal: request.signal,
          },
          { onEvent: send },
        );
        send({ type: "done", result });
      } catch (error) {
        // Errors after the stream opens arrive as an event so the chat UI can
        // show the message and offer a retry.
        send({ type: "error", error: aiChatFailure(error) });
      } finally {
        if (!closed) {
          closed = true;
          try {
            controller.close();
          } catch {
            // The client already closed the stream.
          }
        }
      }
    },
    cancel() {
      closed = true;
    },
  });
  return ndjsonResponse(stream);
}
