import type { NextRequest } from "next/server";
import { demoTodayKey } from "@/lib/demo/data";
import { jsonError } from "@/lib/http";
import {
  demoIntervalsMessages,
  demoIntervalsOverview,
} from "@/lib/messages/demo";
import {
  chatIdSchema,
  intervalsSeenSchema,
  intervalsSendSchema,
  toPublicIntervalsChat,
  toPublicIntervalsMessages,
  toPublicIntervalsSendResult,
} from "@/lib/messages/rules";
import {
  authorizeMessageRequest,
  messageErrorResponse,
  noStoreJson,
  readJsonBody,
  validationFailure,
} from "@/lib/messages/route-helpers";
import type { ChatThread } from "@/lib/messages/types";
import { intervalsGet, intervalsWrite, IntervalsRequestError } from "@/lib/intervals/server";

type RouteContext = {
  params: Promise<{ chatId: string }>;
};

/**
 * GET /api/messages/intervals/[chatId]
 * Returns one sanitized chat and its latest 60 messages, oldest first.
 */
export async function GET(request: NextRequest, context: RouteContext) {
  const auth = await authorizeMessageRequest(request);
  if (!auth.ok) return auth.response;

  const { chatId } = await context.params;
  const parsedId = chatIdSchema.safeParse(chatId);
  if (!parsedId.success) return validationFailure(parsedId.error);

  if (auth.demo) {
    const today = auth.session.demoDate ?? demoTodayKey();
    const overview = demoIntervalsOverview(today);
    const chat = overview.chats.find((item) => item.id === parsedId.data);
    const messages = demoIntervalsMessages(parsedId.data, today);
    if (!chat || !messages) {
      return jsonError(404, "not_found", "This chat was not found.");
    }
    const payload: ChatThread = { chat, messages };
    return noStoreJson(payload);
  }

  const { session } = auth;
  try {
    const [chatRaw, messagesRaw] = await Promise.all([
      intervalsGet(`/chats/${parsedId.data}`, session.apiKey),
      intervalsGet(`/chats/${parsedId.data}/messages`, session.apiKey, {
        query: { limit: "60" },
      }),
    ]);
    const chat = toPublicIntervalsChat(chatRaw, session.athleteId);
    if (!chat) throw new IntervalsRequestError("invalid_response");
    const messages = toPublicIntervalsMessages(
      messagesRaw,
      session.athleteId,
      parsedId.data,
    );
    if (!messages) throw new IntervalsRequestError("invalid_response");
    // intervals.icu lists messages newest first; show them like a conversation.
    const payload: ChatThread = { chat, messages: messages.reverse() };
    return noStoreJson(payload);
  } catch (error) {
    return messageErrorResponse(error);
  }
}

/** POST /api/messages/intervals/[chatId] sends a reply in an existing chat. */
export async function POST(request: NextRequest, context: RouteContext) {
  const auth = await authorizeMessageRequest(request, { write: true });
  if (!auth.ok) return auth.response;

  const { chatId } = await context.params;
  const parsedId = chatIdSchema.safeParse(chatId);
  if (!parsedId.success) return validationFailure(parsedId.error);

  const parsedBody = await readJsonBody(request);
  if (!parsedBody.ok) return parsedBody.response;
  const parsed = intervalsSendSchema.safeParse(parsedBody.body);
  if (!parsed.success) return validationFailure(parsed.error);

  const { session } = auth;
  try {
    const raw = await intervalsWrite(
      "POST",
      "/chats/send-message",
      session.apiKey,
      {
        signal: request.signal,
        body: {
          chat_id: Number(parsedId.data),
          content: parsed.data.content,
          type: "TEXT",
        },
      },
    );
    const result = toPublicIntervalsSendResult(raw, session.athleteId);
    const maybeId =
      raw && typeof raw === "object" && "id" in raw
        ? (raw as { id?: unknown }).id
        : null;
    if (!result.message && (maybeId === undefined || maybeId === null)) {
      throw new IntervalsRequestError("invalid_response");
    }
    return noStoreJson({
      ok: true,
      message: result.message
        ? { ...result.message, id: `${parsedId.data}:${result.message.id.split(":").pop()}` }
        : null,
    });
  } catch (error) {
    return messageErrorResponse(error);
  }
}

/** PUT /api/messages/intervals/[chatId] marks the latest message as seen. */
export async function PUT(request: NextRequest, context: RouteContext) {
  const auth = await authorizeMessageRequest(request, { write: true });
  if (!auth.ok) return auth.response;

  const { chatId } = await context.params;
  const parsedId = chatIdSchema.safeParse(chatId);
  if (!parsedId.success) return validationFailure(parsedId.error);

  const parsedBody = await readJsonBody(request);
  if (!parsedBody.ok) return parsedBody.response;
  const parsed = intervalsSeenSchema.safeParse(parsedBody.body);
  if (!parsed.success) return validationFailure(parsed.error);

  const { session } = auth;
  try {
    await intervalsWrite(
      "PUT",
      `/chats/${parsedId.data}/messages/${parsed.data.messageId}/seen`,
      session.apiKey,
      { signal: request.signal },
    );
    return noStoreJson({ ok: true });
  } catch (error) {
    return messageErrorResponse(error);
  }
}
