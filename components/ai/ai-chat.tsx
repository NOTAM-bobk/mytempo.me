"use client";

import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
} from "react";
import Link from "next/link";
import {
  Check,
  CircleAlert,
  LoaderCircle,
  Send,
  SquarePen,
} from "lucide-react";
import { PageHeading } from "@/components/app/page-heading";
import { usePreferences } from "@/components/providers/preferences-provider";
import { Button, buttonClassName } from "@/components/ui/button";
import { InlineAlert } from "@/components/ui/inline-alert";
import { inputClassName } from "@/components/ui/secret-input";
import { useTodayKey } from "@/hooks/use-today-key";
import { useUnitSystem } from "@/hooks/use-unit-system";
import { ApiClientError, apiJson } from "@/lib/api-client";
import type { ProviderStatus } from "@/lib/providers";
import { cn } from "@/lib/utils";

type ChatAction = {
  tool: string;
  label: string;
  ok: boolean;
  detail: string;
};

type ChatResponse = {
  reply: string;
  actions: ChatAction[];
};

type ChatEntry = {
  id: string;
  role: "user" | "assistant";
  content: string;
  actions?: ChatAction[];
};

type ChatHistoryMessage = { role: "user" | "assistant"; content: string };

type FailedRequest = { history: ChatHistoryMessage[] };

const MAX_HISTORY = 16;
const MAX_MESSAGE_CHARS = 4000;

const WORKOUT_SUGGESTIONS = [
  "Create a 5 × 1 km interval run for Tuesday",
  "Plan an easy 40 minute ride this week",
  "How has my training load looked this week?",
] as const;

const QUESTION_SUGGESTIONS = [
  "How has my training load looked this week?",
  "What did my last few sessions look like?",
  "What should I focus on in my next session?",
] as const;

export function AiChat({ providers }: { providers: ProviderStatus }) {
  const todayKey = useTodayKey();
  const { preferences } = usePreferences();
  const unitSystem = useUnitSystem();

  const [entries, setEntries] = useState<ChatEntry[]>([]);
  const [input, setInput] = useState("");
  const [isPending, setIsPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [failedRequest, setFailedRequest] = useState<FailedRequest | null>(
    null,
  );

  const idRef = useRef(0);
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

  function nextId(): string {
    idRef.current += 1;
    return `chat-entry-${idRef.current}`;
  }

  async function requestReply(history: ChatHistoryMessage[]) {
    if (!todayKey || isPending) return;
    setIsPending(true);
    setError(null);
    setFailedRequest(null);
    try {
      const data = await apiJson<ChatResponse>("/api/ai/chat", {
        method: "POST",
        body: JSON.stringify({
          messages: history.map((message) => ({
            role: message.role,
            content: message.content.slice(0, MAX_MESSAGE_CHARS),
          })),
          today: todayKey,
          weekStartsOn: preferences.firstDayOfWeek,
          units: unitSystem,
        }),
      });
      setEntries((current) => [
        ...current,
        {
          id: nextId(),
          role: "assistant",
          content: data.reply,
          actions: data.actions,
        },
      ]);
    } catch (caught) {
      setError(
        caught instanceof ApiClientError
          ? caught.message
          : "The assistant could not answer. Try again.",
      );
      setFailedRequest({ history });
    } finally {
      setIsPending(false);
    }
  }

  function handleSend(raw: string, clearInput: boolean) {
    const content = raw.trim().slice(0, MAX_MESSAGE_CHARS);
    if (!content || isPending || !todayKey) return;
    const fullHistory: ChatHistoryMessage[] = [
      ...entries.map((entry) => ({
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

  function startNewChat() {
    if (isPending) return;
    setEntries([]);
    setInput("");
    setError(null);
    setFailedRequest(null);
    textareaRef.current?.focus({ preventScroll: true });
  }

  if (!providers.ai) {
    return (
      <div className="space-y-5 sm:space-y-6">
        <PageHeading
          title="AI"
          description="Ask about your training or ask for a new workout."
        />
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
    ? WORKOUT_SUGGESTIONS
    : QUESTION_SUGGESTIONS;

  return (
    <div className="space-y-5 sm:space-y-6">
      <PageHeading
        title="AI"
        description="Ask about your training or ask for a new workout."
      >
        {entries.length > 0 ? (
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
        ) : null}
      </PageHeading>

      {!providers.garminMcp ? (
        <InlineAlert tone="info">
          <span>
            Garmin MCP is not connected. The assistant can answer questions but
            cannot create workouts.{" "}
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
                  Ask about your training, or ask for a workout.
                </p>
                <p className="mt-1 text-xs leading-relaxed text-muted">
                  {providers.garminMcp
                    ? "Workouts you ask for are created in Garmin Connect through Garmin MCP."
                    : "Connect Garmin MCP in Settings to create workouts."}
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
                      <p className="whitespace-pre-wrap break-words text-sm leading-relaxed text-on-surface">
                        {entry.content}
                      </p>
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
                                  {!action.ok && action.detail ? (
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
                    </div>
                  )}
                </li>
              ))}
              {isPending ? (
                <li
                  role="status"
                  className="flex items-center gap-2 text-sm text-muted"
                >
                  <LoaderCircle
                    aria-hidden="true"
                    className="size-4 animate-spin motion-reduce:animate-none"
                    strokeWidth={1.75}
                  />
                  Thinking...
                </li>
              ) : null}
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
                    onClick={() => void requestReply(failedRequest.history)}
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
                placeholder="Ask for a workout or about your training..."
                className={cn(
                  inputClassName(false),
                  "h-auto min-h-11 min-w-0 flex-1 resize-none py-2.5 leading-relaxed",
                )}
              />
              <Button
                type="submit"
                className="h-11 shrink-0 px-3.5"
                disabled={
                  isPending || !todayKey || input.trim().length === 0
                }
                aria-label="Send message"
              >
                {isPending ? (
                  <LoaderCircle
                    aria-hidden="true"
                    className="size-4 animate-spin motion-reduce:animate-none"
                    strokeWidth={1.75}
                  />
                ) : (
                  <Send
                    aria-hidden="true"
                    className="size-4"
                    strokeWidth={1.9}
                  />
                )}
                <span className="hidden sm:inline">Send</span>
              </Button>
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
