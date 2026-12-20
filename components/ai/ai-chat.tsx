"use client";

import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import Link from "next/link";
import {
  Check,
  CircleAlert,
  LoaderCircle,
  Send,
  ShieldAlert,
  Square,
  SquarePen,
} from "lucide-react";
import { usePreferences } from "@/components/providers/preferences-provider";
import { Button, buttonClassName } from "@/components/ui/button";
import { InlineAlert } from "@/components/ui/inline-alert";
import { inputClassName } from "@/components/ui/secret-input";
import { useTodayKey } from "@/hooks/use-today-key";
import { useUnitSystem } from "@/hooks/use-unit-system";
import { ApiClientError, apiJson } from "@/lib/api-client";
import type {
  ChatAction,
  ChatResult,
  ChatStreamEvent,
  PendingAction,
} from "@/lib/ai/chat-events";
import { readNdjsonStream } from "@/lib/ai/ndjson";
import type { ProviderStatus } from "@/lib/providers";
import { cn } from "@/lib/utils";

type ChatEntry = {
  id: string;
  role: "user" | "assistant";
  content: string;
  actions?: ChatAction[];
  pending?: PendingAction[];
  pendingCancelled?: boolean;
  streaming?: boolean;
  stopped?: boolean;
};

type ChatHistoryMessage = { role: "user" | "assistant"; content: string };

type FailedRequest = { history: ChatHistoryMessage[]; entryId: string };

type ConfirmationError = { entryId: string; message: string };

const MAX_HISTORY = 16;
const MAX_MESSAGE_CHARS = 4000;

const WORKOUT_AND_CALENDAR_SUGGESTIONS = [
  "Create a 5 × 1 km interval run for Tuesday",
  "Add a tempo run to my calendar for tomorrow",
  "Switch to dark theme and hide Tools in the sidebar",
] as const;

const WORKOUT_ONLY_SUGGESTIONS = [
  "Create a 5 × 1 km interval run for Tuesday",
  "Switch to dark theme and hide Tools in the sidebar",
  "How has my training load looked this week?",
] as const;

const CALENDAR_ONLY_SUGGESTIONS = [
  "Add a tempo run to my calendar for tomorrow",
  "What events do I have this week?",
  "Switch to dark theme and hide Tools in the sidebar",
] as const;

const SETTINGS_SUGGESTIONS = [
  "What can you do?",
  "Switch to dark theme and hide Tools in the sidebar",
  "How has my training load looked this week?",
] as const;

function apiErrorFromPayload(status: number, payload: unknown): ApiClientError {
  const error = (
    payload as {
      error?: { code?: unknown; message?: unknown };
    } | null
  )?.error;
  return new ApiClientError(
    status,
    typeof error?.code === "string" ? error.code : "unknown",
    typeof error?.message === "string"
      ? error.message
      : "The assistant could not answer. Try again.",
  );
}

export function AiChat({ providers }: { providers: ProviderStatus }) {
  const todayKey = useTodayKey();
  const { preferences, setPreference } = usePreferences();
  const unitSystem = useUnitSystem();

  const [entries, setEntries] = useState<ChatEntry[]>([]);
  const [input, setInput] = useState("");
  const [isPending, setIsPending] = useState(false);
  const [statusLabel, setStatusLabel] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [failedRequest, setFailedRequest] = useState<FailedRequest | null>(
    null,
  );
  const [confirmingEntryId, setConfirmingEntryId] = useState<string | null>(
    null,
  );
  const [confirmationError, setConfirmationError] =
    useState<ConfirmationError | null>(null);

  const idRef = useRef(0);
  const abortRef = useRef<AbortController | null>(null);
  const messagesRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const wasPendingRef = useRef(false);

  // Keep the newest message in view without scrolling the page itself.
  useEffect(() => {
    const region = messagesRef.current;
    if (!region) return;
    const reduceMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    region.scrollTo({
      top: region.scrollHeight,
      behavior: reduceMotion ? "auto" : "smooth",
    });
  }, [entries, isPending, error]);

  // Return focus to the composer when an answer arrives, but never steal
  // focus on first load (mobile keyboards would open right away).
  useEffect(() => {
    if (wasPendingRef.current && !isPending && providers.ai) {
      textareaRef.current?.focus({ preventScroll: true });
    }
    wasPendingRef.current = isPending;
  }, [isPending, providers.ai]);

  // Abort an in-flight answer when the chat unmounts.
  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  function nextId(): string {
    idRef.current += 1;
    return `chat-entry-${idRef.current}`;
  }

  function updateEntry(
    id: string,
    update: (entry: ChatEntry) => ChatEntry,
  ): void {
    setEntries((current) =>
      current.map((entry) => (entry.id === id ? update(entry) : entry)),
    );
  }

  async function requestReply(
    history: ChatHistoryMessage[],
    replaceEntryId?: string,
  ) {
    if (!todayKey || isPending) return;
    const controller = new AbortController();
    abortRef.current = controller;
    const assistantId = nextId();

    setIsPending(true);
    setStatusLabel("Reading your recent training");
    setError(null);
    setFailedRequest(null);
    setConfirmationError(null);
    setEntries((current) => {
      const base = replaceEntryId
        ? current.filter((entry) => entry.id !== replaceEntryId)
        : current;
      return [
        ...base,
        { id: assistantId, role: "assistant", content: "", streaming: true },
      ];
    });

    try {
      const response = await fetch("/api/ai/chat", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/x-ndjson",
        },
        credentials: "same-origin",
        cache: "no-store",
        signal: controller.signal,
        body: JSON.stringify({
          messages: history.map((message) => ({
            role: message.role,
            content: message.content.slice(0, MAX_MESSAGE_CHARS),
          })),
          today: todayKey,
          weekStartsOn: preferences.firstDayOfWeek,
          units: unitSystem,
          preferences,
        }),
      });

      if (!response.ok) {
        let payload: unknown = null;
        try {
          payload = await response.json();
        } catch {
          payload = null;
        }
        throw apiErrorFromPayload(response.status, payload);
      }
      if (!response.body) {
        throw new ApiClientError(
          response.status,
          "invalid_response",
          "The assistant sent an answer mytempo.me could not read. Try again.",
        );
      }

      let streamFailed: unknown = null;
      await readNdjsonStream<ChatStreamEvent>(response.body, (event) => {
        if (event.type === "status") {
          setStatusLabel(event.label);
          return;
        }
        if (event.type === "delta") {
          updateEntry(assistantId, (entry) => ({
            ...entry,
            content: entry.content + event.text,
          }));
          return;
        }
        if (event.type === "done") {
          const result: ChatResult = event.result;
          updateEntry(assistantId, (entry) => ({
            ...entry,
            content:
              entry.content.trim().length > 0 ? entry.content : result.reply,
            actions: result.actions,
            pending: result.pending.length > 0 ? result.pending : undefined,
            streaming: false,
          }));
          return;
        }
        if (event.type === "error") {
          streamFailed = new ApiClientError(
            event.error.status,
            event.error.code,
            event.error.message,
          );
        }
      });
      if (streamFailed) throw streamFailed;
    } catch (caught) {
      if (controller.signal.aborted) {
        setEntries((current) =>
          current.flatMap((entry) => {
            if (entry.id !== assistantId) return [entry];
            if (entry.content.trim().length === 0) return [];
            return [{ ...entry, streaming: false, stopped: true }];
          }),
        );
        setError(null);
      } else {
        const message =
          caught instanceof ApiClientError
            ? caught.message
            : "The assistant could not answer. Try again.";
        setError(message);
        setFailedRequest({ history, entryId: assistantId });
        setEntries((current) =>
          current.flatMap((entry) => {
            if (entry.id !== assistantId) return [entry];
            if (entry.content.trim().length === 0) return [];
            return [{ ...entry, streaming: false }];
          }),
        );
      }
    } finally {
      abortRef.current = null;
      setIsPending(false);
      setStatusLabel("");
      wasPendingRef.current = true;
    }
  }

  function handleSend(raw: string, clearInput: boolean) {
    const content = raw.trim().slice(0, MAX_MESSAGE_CHARS);
    if (!content || isPending || !todayKey) return;
    const fullHistory: ChatHistoryMessage[] = [
      ...entries
        .filter((entry) => entry.content.trim().length > 0)
        .map((entry) => ({
          role: entry.role,
          content: entry.content.slice(0, MAX_MESSAGE_CHARS),
        })),
      { role: "user", content },
    ];
    const history = fullHistory.slice(-MAX_HISTORY);
    const userEntry: ChatEntry = {
      id: nextId(),
      role: "user",
      content,
    };
    setEntries((current) => [...current, userEntry]);
    if (clearInput) setInput("");
    void requestReply(history);
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    handleSend(input, true);
  }

  function handleKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key !== "Enter" || event.shiftKey) return;
    if (event.nativeEvent.isComposing) return;
    event.preventDefault();
    if (input.trim().length > 0 && !isPending && todayKey) {
      handleSend(input, true);
    }
  }

  function stopGenerating() {
    abortRef.current?.abort();
  }

  function startNewChat() {
    if (isPending) return;
    setEntries([]);
    setInput("");
    setError(null);
    setFailedRequest(null);
    setConfirmationError(null);
    setConfirmingEntryId(null);
    textareaRef.current?.focus({ preventScroll: true });
  }

  async function confirmPending(
    entryId: string,
    pending: PendingAction[],
  ) {
    if (confirmingEntryId) return;
    setConfirmingEntryId(entryId);
    setConfirmationError(null);
    try {
      const data = await apiJson<{ ok: true; actions: ChatAction[] }>(
        "/api/ai/confirm",
        {
          method: "POST",
          body: JSON.stringify({
            actions: pending.map((action) => ({
              tool: action.tool,
              arguments: action.arguments,
            })),
          }),
        },
      );
      // Settings changes are stored in this browser; apply confirmed patches
      // right away so the app updates without a reload.
      for (const action of data.actions) {
        if (action.ok && action.preferences) {
          setPreference(action.preferences);
        }
      }
      updateEntry(entryId, (entry) => ({
        ...entry,
        pending: undefined,
        pendingCancelled: false,
        actions: [...(entry.actions ?? []), ...data.actions],
      }));
    } catch (caught) {
      setConfirmationError({
        entryId,
        message:
          caught instanceof ApiClientError
            ? caught.message
            : "Could not complete the change. Try again.",
      });
    } finally {
      setConfirmingEntryId(null);
    }
  }

  function discardPending(entryId: string) {
    if (confirmingEntryId) return;
    updateEntry(entryId, (entry) => ({
      ...entry,
      pending: undefined,
      pendingCancelled: true,
    }));
    setConfirmationError((current) =>
      current?.entryId === entryId ? null : current,
    );
  }

  if (!providers.ai) {
    return (
      <div className="space-y-5 sm:space-y-6">
        <section className="rounded-xl border border-outline bg-surface p-5 shadow-panel sm:p-6">
          <InlineAlert tone="info">
            Add an AI key in Settings to use the assistant. Messages go to the
            AI provider you choose.
          </InlineAlert>
          <Link
            href="/settings"
            className={buttonClassName({ className: "mt-4" })}
          >
            Open Settings
          </Link>
        </section>
      </div>
    );
  }

  const suggestions = providers.garminMcp
    ? providers.intervals
      ? WORKOUT_AND_CALENDAR_SUGGESTIONS
      : WORKOUT_ONLY_SUGGESTIONS
    : providers.intervals
      ? CALENDAR_ONLY_SUGGESTIONS
      : SETTINGS_SUGGESTIONS;

  return (
    <div className="space-y-5 sm:space-y-6">
      {entries.length > 0 ? (
        <div className="flex justify-end">
          <Button
            variant="ghost"
            size="sm"
            onClick={startNewChat}
            disabled={isPending}
          >
            <SquarePen
              aria-hidden="true"
              className="size-3.5"
              strokeWidth={1.75}
            />
            New chat
          </Button>
        </div>
      ) : null}

      {!providers.garminMcp || !providers.intervals ? (
        <InlineAlert tone="info">
          <span>
            {!providers.garminMcp && !providers.intervals
              ? "Garmin MCP and intervals.icu are not connected. The assistant can answer questions and change app settings, but cannot prepare workouts or calendar events."
              : !providers.garminMcp
                ? "Garmin MCP is not connected. The assistant can answer questions, manage calendar events, and change app settings, but cannot prepare Garmin workouts."
                : "intervals.icu is not connected. The assistant can answer questions, prepare Garmin workouts, and change app settings, but cannot read or change calendar events."}{" "}
            <Link
              href="/settings"
              className="font-medium text-on-surface underline decoration-outline-strong underline-offset-2 hover:decoration-primary"
            >
              Connect in Settings
            </Link>
          </span>
        </InlineAlert>
      ) : null}

      <section
        aria-label="Chat"
        className="flex h-[clamp(22rem,62dvh,44rem)] flex-col overflow-hidden rounded-xl border border-outline bg-surface shadow-panel"
      >
        <div
          ref={messagesRef}
          aria-busy={isPending || undefined}
          className="min-h-0 flex-1 overflow-y-auto px-4 py-4 sm:px-5 sm:py-5"
        >
          {entries.length === 0 && !isPending ? (
            <div className="flex h-full flex-col items-center justify-center gap-4 py-4 text-center">
              <div className="max-w-md">
                <p className="text-sm font-medium text-on-surface">
                  Ask about your training, or ask for a change.
                </p>
                <p className="mt-1 text-xs leading-relaxed text-muted">
                  {providers.garminMcp || providers.intervals
                    ? "Workouts, calendar events, and settings you ask for are prepared here. Nothing changes until you confirm."
                    : "Settings you ask for are prepared here. Nothing changes until you confirm."}
                </p>
              </div>
              <ul className="flex w-full max-w-md flex-col gap-2">
                {suggestions.map((suggestion) => (
                  <li key={suggestion}>
                    <button
                      type="button"
                      onClick={() => handleSend(suggestion, false)}
                      disabled={isPending || !todayKey}
                      className="w-full rounded-lg border border-outline bg-surface px-3 py-2.5 text-left text-sm leading-snug text-on-surface transition-colors duration-150 hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-50"
                    >
                      {suggestion}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            <ul className="flex flex-col gap-4">
              {entries.map((entry) => (
                <li
                  key={entry.id}
                  className={cn(
                    "flex flex-col",
                    entry.role === "user" ? "items-end" : "items-start",
                  )}
                >
                  {entry.role === "user" ? (
                    <p className="max-w-[88%] whitespace-pre-wrap break-words rounded-xl bg-surface-muted px-3.5 py-2.5 text-sm leading-relaxed text-on-surface">
                      {entry.content}
                    </p>
                  ) : (
                    <div className="w-full min-w-0">
                      {entry.content ? (
                        <p className="whitespace-pre-wrap break-words text-sm leading-relaxed text-on-surface">
                          {entry.content}
                          {entry.streaming ? (
                            <span
                              aria-hidden="true"
                              className="ml-0.5 inline-block h-4 w-1.5 animate-pulse rounded-sm bg-primary align-middle motion-reduce:animate-none"
                            />
                          ) : null}
                        </p>
                      ) : null}
                      {entry.streaming && isPending ? (
                        <p
                          role="status"
                          className="mt-1 flex items-center gap-1.5 text-xs text-muted"
                        >
                          <LoaderCircle
                            aria-hidden="true"
                            className="size-3.5 animate-spin motion-reduce:animate-none"
                            strokeWidth={1.75}
                          />
                          {statusLabel || "Thinking..."}
                        </p>
                      ) : null}
                      {entry.stopped ? (
                        <p className="mt-1 text-xs text-muted">Stopped.</p>
                      ) : null}

                      {entry.actions && entry.actions.length > 0 ? (
                        <ul
                          aria-label="Actions taken"
                          className="mt-2.5 flex flex-col gap-1.5"
                        >
                          {entry.actions.map((action, index) => (
                            <li
                              key={`${entry.id}-action-${index}`}
                              className="rounded-lg border border-outline bg-surface-muted/40 px-2.5 py-2 text-xs"
                            >
                              <div className="flex items-start gap-2">
                                {action.ok ? (
                                  <Check
                                    aria-hidden="true"
                                    className="mt-0.5 size-3.5 shrink-0 text-secondary"
                                    strokeWidth={2}
                                  />
                                ) : (
                                  <CircleAlert
                                    aria-hidden="true"
                                    className="mt-0.5 size-3.5 shrink-0 text-error"
                                    strokeWidth={1.9}
                                  />
                                )}
                                <div className="min-w-0">
                                  <p
                                    className={cn(
                                      "font-medium",
                                      action.ok
                                        ? "text-on-surface"
                                        : "text-error",
                                    )}
                                  >
                                    {action.label}
                                  </p>
                                  {action.detail ? (
                                    <p className="mt-0.5 break-words leading-relaxed text-muted">
                                      {action.detail}
                                    </p>
                                  ) : null}
                                </div>
                              </div>
                            </li>
                          ))}
                        </ul>
                      ) : null}

                      {entry.pending && entry.pending.length > 0 ? (
                        <div className="mt-3 rounded-xl border border-primary/35 bg-primary-container/25 p-3.5">
                          <p className="flex items-center gap-2 text-xs font-semibold text-on-surface">
                            <ShieldAlert
                              aria-hidden="true"
                              className="size-4 shrink-0 text-primary"
                              strokeWidth={1.9}
                            />
                            Needs your confirmation
                          </p>
                          <ul className="mt-2 flex flex-col gap-1">
                            {entry.pending.map((action) => (
                              <li
                                key={action.id}
                                className="text-sm font-medium text-on-surface"
                              >
                                {action.label}
                              </li>
                            ))}
                          </ul>
                          <p className="mt-1.5 text-xs leading-relaxed text-muted">
                            Nothing changes until you confirm.
                          </p>
                          {confirmationError?.entryId === entry.id ? (
                            <p
                              role="alert"
                              className="mt-2 text-xs font-medium text-error"
                            >
                              {confirmationError.message}
                            </p>
                          ) : null}
                          <div className="mt-3 flex flex-wrap gap-2">
                            <Button
                              type="button"
                              size="sm"
                              onClick={() =>
                                void confirmPending(entry.id, entry.pending!)
                              }
                              disabled={confirmingEntryId !== null}
                            >
                              {confirmingEntryId === entry.id ? (
                                <LoaderCircle
                                  aria-hidden="true"
                                  className="size-3.5 animate-spin motion-reduce:animate-none"
                                  strokeWidth={1.75}
                                />
                              ) : (
                                <Check
                                  aria-hidden="true"
                                  className="size-3.5"
                                  strokeWidth={2}
                                />
                              )}
                              {confirmingEntryId === entry.id
                                ? "Applying..."
                                : "Confirm"}
                            </Button>
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={() => discardPending(entry.id)}
                              disabled={confirmingEntryId !== null}
                            >
                              Discard
                            </Button>
                          </div>
                        </div>
                      ) : null}
                      {entry.pendingCancelled ? (
                        <p className="mt-2 text-xs text-muted">
                          Change discarded. Nothing was saved.
                        </p>
                      ) : null}
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="border-t border-outline bg-surface px-4 py-3 sm:px-5">
          {error ? (
            <InlineAlert tone="error" className="mb-3">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                <span>{error}</span>
                {failedRequest ? (
                  <button
                    type="button"
                    onClick={() =>
                      void requestReply(
                        failedRequest.history,
                        failedRequest.entryId,
                      )
                    }
                    disabled={isPending || !todayKey}
                    className="rounded-md text-xs font-medium text-on-surface underline decoration-outline-strong underline-offset-2 transition-colors hover:decoration-primary disabled:opacity-50"
                  >
                    Try again
                  </button>
                ) : null}
              </div>
            </InlineAlert>
          ) : null}
          <form onSubmit={handleSubmit} noValidate>
            <label htmlFor="ai-message" className="sr-only">
              Message
            </label>
            <div className="flex items-end gap-2">
              <textarea
                ref={textareaRef}
                id="ai-message"
                name="message"
                rows={2}
                value={input}
                onChange={(event) => setInput(event.target.value)}
                onKeyDown={handleKeyDown}
                maxLength={MAX_MESSAGE_CHARS}
                disabled={isPending}
                placeholder="Ask about training, workouts, calendar events, or settings..."
                className={cn(
                  inputClassName(false),
                  "h-auto min-h-11 min-w-0 flex-1 resize-none py-2.5 leading-relaxed",
                )}
              />
              {isPending ? (
                <Button
                  type="button"
                  variant="outline"
                  className="h-11 shrink-0 px-3.5"
                  onClick={stopGenerating}
                  aria-label="Stop generating"
                >
                  <Square
                    aria-hidden="true"
                    className="size-3.5 fill-current"
                    strokeWidth={1.9}
                  />
                  <span className="hidden sm:inline">Stop</span>
                </Button>
              ) : (
                <Button
                  type="submit"
                  className="h-11 shrink-0 px-3.5"
                  disabled={!todayKey || input.trim().length === 0}
                  aria-label="Send message"
                >
                  <Send
                    aria-hidden="true"
                    className="size-4"
                    strokeWidth={1.9}
                  />
                  <span className="hidden sm:inline">Send</span>
                </Button>
              )}
            </div>
            <p className="mt-1.5 text-[0.68rem] text-muted">
              Enter to send. Shift + Enter for a new line.
            </p>
          </form>
        </div>
      </section>
    </div>
  );
}
