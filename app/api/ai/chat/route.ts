import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { runAiChat } from "@/lib/ai/chat";
import type { ChatStreamEvent } from "@/lib/ai/chat-events";
import { resolveAiConfig } from "@/lib/ai/config";
import { aiChatFailure } from "@/lib/ai/errors";
import { encodeNdjsonEvent } from "@/lib/ai/ndjson";
import {
  isValidDateKey,
  MAX_DATE_KEY,
  MIN_DATE_KEY,
  type DateKey,
} from "@/lib/date-keys";
import { jsonError } from "@/lib/http";
import { aiRateLimiter } from "@/lib/security/rate-limit";
import { isSameOriginRequest } from "@/lib/security/same-origin";
import { readSessionFromCookies } from "@/lib/session-server";
import type { UnitSystem } from "@/lib/units";

export const maxDuration = 60;

const MAX_BODY_LENGTH = 65_536;

const chatRequestSchema = z
  .object({
    messages: z
      .array(
        z
          .object({
            role: z.enum(["user", "assistant"]),
            content: z
              .string()
              .trim()
              .min(1, "Write a message first.")
              .max(4_000, "Keep each message to 4,000 characters or fewer."),
          })
          .strict(),
      )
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
  })
  .strict();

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
  if (!resolveAiConfig(session)) {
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

  const limit = aiRateLimiter.check(session.sid);
  if (!limit.allowed) {
    return jsonError(
      429,
      "rate_limited",
      "Too many AI messages. Wait a minute, then try again.",
      { headers: { "Retry-After": String(limit.retryAfterSeconds) } },
    );
  }

  const today: DateKey =
    parsed.data.today ?? new Date().toISOString().slice(0, 10);
  const units: UnitSystem = parsed.data.units ?? "metric";
  const encoder = new TextEncoder();

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      try {
        const send = (event: ChatStreamEvent) => {
          if (request.signal.aborted) return;
          try {
            controller.enqueue(encoder.encode(encodeNdjsonEvent(event)));
          } catch {
            // The client closed the stream; there is nowhere left to write.
          }
        };
        const result = await runAiChat(
          {
            messages: parsed.data.messages,
            today,
            weekStartsOn: parsed.data.weekStartsOn ?? 1,
            units,
            session,
            signal: request.signal,
          },
          { onEvent: send },
        );
        send({ type: "done", result });
      } catch (error) {
        if (!request.signal.aborted) {
          const failure = aiChatFailure(error);
          try {
            controller.enqueue(
              encoder.encode(
                encodeNdjsonEvent({ type: "error", error: failure }),
              ),
            );
          } catch {
            // The client closed the stream.
          }
        }
      } finally {
        try {
          controller.close();
        } catch {
          // The stream was already cancelled by the client.
        }
      }
    },
  });

  return new Response(stream, {
    status: 200,
    headers: {
      "Content-Type": "application/x-ndjson; charset=utf-8",
      "Cache-Control": "no-store",
      Vary: "Cookie",
      "X-Accel-Buffering": "no",
    },
  });
}
