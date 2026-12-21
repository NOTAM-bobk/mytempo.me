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
  ArrowUp,
  Check,
  CircleAlert,
  Copy,
  LoaderCircle,
  RefreshCw,
  ShieldAlert,
  Square,
  SquarePen,
} from "lucide-react";
import { Markdown } from "@/components/ai/markdown";
import { MascotPosePicker } from "@/components/ai/mascot-pose-picker";
import { usePreferences } from "@/components/providers/preferences-provider";
import { Button, buttonClassName } from "@/components/ui/button";
import { InlineAlert } from "@/components/ui/inline-alert";
import { Mascot, MascotBadge } from "@/components/ui/mascot";
import { useBrainNodes } from "@/hooks/use-athlete-brain";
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
import { toBrainChatEntry } from "@/lib/brain";
import { DEFAULT_CHAT_MASCOT_POSE } from "@/lib/mascot";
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

type RateLimitState = { until: number; message: string };

const QUICK_PROMPTS = [
  "How has my training load looked this week?",
  "Am I at risk of overtraining?",
  "Analyze my last run",
  "Show my last 5 runs",
  "What races or workouts are coming up?",
  "How is my sleep and HRV this week?",
  "What are my personal bests?",
  "Add a tempo run to my calendar tomorrow",
] as const;

const FOLLOW_UP_TOPICS: ReadonlyArray<{
  pattern: RegExp;
  prompts: readonly string[];
}> = [
  {
    pattern: /sleep|hrv|resting heart|bedtime|recovery|sore/i,
    prompts: [
      "How can I improve my sleep for recovery?",
      "Should I train easy today?",
    ],
  },
  {
    pattern: /load|acwr|overtrain|fatigue|tsb|monotony|strain|ramp/i,
    prompts: [
      "Should I take an easy day?",
      "Plan my next week of training",
    ],
  },
  {
    pattern: /race|5k|10k|marathon|half|pace|personal best|split/i,
    prompts: [
      "What pace should I target for my next race?",
      "Predict my race times from a recent run",
    ],
  },
  {
    pattern: /calendar|workout|planned|week|session|run/i,
    prompts: [
      "Add an easy run to my calendar tomorrow",
      "How has my training load looked this week?",
    ],
  },
];

const DEFAULT_FOLLOW_UPS = [
  "Analyze my training load",
  "How is my sleep and HRV this week?",
  "What should I focus on next week?",
] as const;

const CHAT_STORAGE_KEY = "mytempo-ai-chat-v1";
const MAX_STORED_ENTRIES = 40;
const MAX_HISTORY = 16;
const MAX_MESSAGE_CHARS = 4000;
const MAX_COMPOSER_HEIGHT = 160;

/** Suggest up to three useful follow-ups from the latest reply. */
function buildFollowUps(entries: readonly ChatEntry[]): string[] {
  const lastAssistant = [...entries]
    .reverse()
    .find((entry) => entry.role === "assistant");
  if (!lastAssistant) return [];
  const recentUser = new Set(
    entries
      .filter((entry) => entry.role === "user")
      .slice(-6)
      .map((entry) => entry.content.trim().toLowerCase()),
  );
  const topicPrompts = FOLLOW_UP_TOPICS.find((topic) =>
    topic.pattern.test(lastAssistant.content),
  )?.prompts;
  const pool = [...(topicPrompts ?? []), ...DEFAULT_FOLLOW_UPS];
  const picked: string[] = [];
  for (const prompt of pool) {
    if (recentUser.has(prompt.toLowerCase())) continue;
    if (picked.includes(prompt)) continue;
    picked.push(prompt);
    if (picked.length >= 3) break;
  }
  return picked;
}

function apiErrorFromPayload(
  status: number,
  payload: unknown,
  retryAfterSeconds?: number,
): ApiClientError {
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
    undefined,
    retryAfterSeconds,
  );
}

function readRetryAfter(response: Response): number | undefined {
  const header = response.headers.get("retry-after")?.trim();
  if (!header || !/^\d+$/.test(header)) return undefined;
  const seconds = Number(header);
  return Number.isFinite(seconds) && seconds > 0 ? seconds : undefined;
}

function deadlineIn(seconds: number): number {
  return Date.now() + seconds * 1000;
}

function formatRetryWait(seconds: number): string {
  if (seconds >= 3600) return `${Math.ceil(seconds / 3600)} h`;
  if (seconds >= 60) return `${Math.ceil(seconds / 60)} min`;
  return `${seconds} s`;
}

function resizeComposer(element: HTMLTextAreaElement | null): void {
  if (!element) return;
  element.style.height = "auto";
  element.style.height = `${Math.min(element.scrollHeight, MAX_COMPOSER_HEIGHT)}px`;
}

export function AiChat({ providers }: { providers: ProviderStatus }) {
  const todayKey = useTodayKey();
  const { preferences, setPreference } = usePreferences();
  const unitSystem = useUnitSystem();
  const brain = useBrainNodes(providers.intervals);
  const chatPose = preferences.chatMascotPose ?? DEFAULT_CHAT_MASCOT_POSE;

  const [entries, setEntries] = useState<ChatEntry[]>([]);
  const [input, setInput] = useState("");
  const [isPending, setIsPending] = useState(false);
  const [statusLabel, setStatusLabel] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [failedRequest, setFailedRequest] = useState<FailedRequest | null>(
    null,
  );
  const [rateLimit, setRateLimit] = useState<RateLimitState | null>(null);
  const [rateLimitSeconds, setRateLimitSeconds] = useState(0);
  const [confirmingEntryId, setConfirmingEntryId] = useState<string | null>(
    null,
  );
  const [confirmationError, setConfirmationError] =
    useState<ConfirmationError | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const idRef = useRef(0);
  const abortRef = useRef<AbortController | null>(null);
  const messagesRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const wasPendingRef = useRef(false);
  const savedOnceRef = useRef(false);

  const isLocked = isPending || rateLimit !== null;

  // Keep the newest message in view without scrolling the page itself.
  // On the empty welcome screen, stay at the top so the first row of prompt
  // suggestions is never clipped.
  useEffect(() => {
    const region = messagesRef.current;
    if (!region) return;
    if (entries.length === 0 && !isPending && !error) {
      region.scrollTop = 0;
      return;
    }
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
    if (wasPendingRef.current && !isPending && providers.ai && !rateLimit) {
      textareaRef.current?.focus({ preventScroll: true });
    }
    wasPendingRef.current = isPending;
  }, [isPending, providers.ai, rateLimit]);

  // Grow the composer with its text, up to a limit.
  useEffect(() => {
    resizeComposer(textareaRef.current);
  }, [input]);

  // Count down the rate-limit wait, then unlock the composer.
  useEffect(() => {
    if (!rateLimit) return;
    const update = () => {
      const remaining = Math.ceil((rateLimit.until - Date.now()) / 1000);
      if (remaining <= 0) {
        setRateLimit(null);
        setRateLimitSeconds(0);
      } else {
        setRateLimitSeconds(remaining);
      }
    };
    update();
    const timer = window.setInterval(update, 500);
    return () => window.clearInterval(timer);
  }, [rateLimit]);

  // Abort an in-flight answer when the chat unmounts.
  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  // Restore the saved conversation so a reload keeps the chat.
  useEffect(() => {
    let cancelled = false;
    const restored: ChatEntry[] = [];
    try {
      const raw = window.localStorage.getItem(CHAT_STORAGE_KEY);
      if (raw) {
        const parsed: unknown = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          for (const item of parsed) {
            if (!item || typeof item !== "object") continue;
            const record = item as Record<string, unknown>;
            if (record.role !== "user" && record.role !== "assistant") {
              continue;
            }
            if (typeof record.content !== "string" || !record.content.trim()) {
              continue;
            }
            idRef.current += 1;
            restored.push({
              id: `chat-entry-${idRef.current}`,
              role: record.role,
              content: record.content.slice(0, 12_000),
              ...(Array.isArray(record.actions)
                ? { actions: record.actions as ChatAction[] }
                : {}),
            });
          }
        }
      }
    } catch {
      // Private mode or full storage: keep the chat in memory only.
    }
    if (restored.length > 0) {
      const slice = restored.slice(-MAX_STORED_ENTRIES);
      queueMicrotask(() => {
        if (!cancelled) setEntries(slice);
      });
    }
    return () => {
      cancelled = true;
    };
  }, []);

  // Save the conversation on every change after the first render.
  useEffect(() => {
    if (!savedOnceRef.current) {
      savedOnceRef.current = true;
      return;
    }
    try {
      const stored = entries
        .filter((entry) => entry.content.trim().length > 0)
        .slice(-MAX_STORED_ENTRIES)
        .map((entry) => ({
          role: entry.role,
          content: entry.content,
          ...(entry.actions && entry.actions.length > 0
            ? { actions: entry.actions }
            : {}),
        }));
      if (stored.length === 0) {
        window.localStorage.removeItem(CHAT_STORAGE_KEY);
      } else {
        window.localStorage.setItem(CHAT_STORAGE_KEY, JSON.stringify(stored));
      }
    } catch {
      // Storage may be unavailable; the chat still works in memory.
    }
  }, [entries]);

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

  function removeEmptyEntry(id: string): void {
    setEntries((current) =>
      current.flatMap((entry) => {
        if (entry.id !== id) return [entry];
        if (entry.content.trim().length === 0) return [];
        return [{ ...entry, streaming: false }];
      }),
    );
  }

  async function requestReply(
    history: ChatHistoryMessage[],
    replaceEntryId?: string,
    restoreOnRateLimit?: { userEntryId: string; content: string },
  ) {
    if (!todayKey || isPending || rateLimit) return;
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
          brain: brain.nodes.slice(0, 60).map(toBrainChatEntry),
        }),
      });

      if (!response.ok) {
        let payload: unknown = null;
        try {
          payload = await response.json();
        } catch {
          payload = null;
        }
        throw apiErrorFromPayload(
          response.status,
          payload,
          readRetryAfter(response),
        );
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
            undefined,
            event.error.retryAfterSeconds,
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
      } else if (caught instanceof ApiClientError && caught.status === 429) {
        const wait = Math.max(1, caught.retryAfterSeconds ?? 60);
        setRateLimit({
          until: deadlineIn(wait),
          message: caught.message,
        });
        setRateLimitSeconds(wait);
        setError(null);
        setFailedRequest(null);
        removeEmptyEntry(assistantId);
        // A rate-limited message did not go through. Take it out of the
        // thread and put it back in the composer, ready to send later.
        if (restoreOnRateLimit) {
          const { userEntryId, content } = restoreOnRateLimit;
          setEntries((current) =>
            current.filter((entry) => entry.id !== userEntryId),
          );
          setInput((current) =>
            current.trim().length === 0 ? content : current,
          );
        }
      } else {
        const message =
          caught instanceof ApiClientError
            ? caught.message
            : "The assistant could not answer. Try again.";
        setError(message);
        setFailedRequest({ history, entryId: assistantId });
        removeEmptyEntry(assistantId);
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
    if (!content || isPending || !todayKey || rateLimit) return;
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
    void requestReply(history, undefined, {
      userEntryId: userEntry.id,
      content,
    });
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    handleSend(input, true);
  }

  function handleKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key !== "Enter" || event.shiftKey) return;
    if (event.nativeEvent.isComposing) return;
    event.preventDefault();
    if (input.trim().length > 0 && !isPending && !rateLimit && todayKey) {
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
    setCopiedId(null);
    textareaRef.current?.focus({ preventScroll: true });
  }

  async function copyEntry(id: string, content: string) {
    try {
      await navigator.clipboard.writeText(content);
      setCopiedId(id);
      window.setTimeout(() => {
        setCopiedId((current) => (current === id ? null : current));
      }, 1600);
    } catch {
      // Clipboard access can be blocked by the browser.
    }
  }

  function regenerate(entryId: string) {
    if (isPending || !todayKey || rateLimit) return;
    const index = entries.findIndex((entry) => entry.id === entryId);
    if (index < 0) return;
    const history: ChatHistoryMessage[] = entries
      .slice(0, index)
      .filter((entry) => entry.content.trim().length > 0)
      .map((entry) => ({
        role: entry.role,
        content: entry.content.slice(0, MAX_MESSAGE_CHARS),
      }))
      .slice(-MAX_HISTORY);
    if (history.length === 0) return;
    void requestReply(history, entryId);
  }

  async function confirmPending(entryId: string, pending: PendingAction[]) {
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
      // Settings changes and Athlete Brain notes are stored in this browser;
      // apply confirmed results right away so the app updates without a reload.
      const appliedActions: ChatAction[] = [];
      for (const action of data.actions) {
        if (!action.ok) {
          appliedActions.push(action);
          continue;
        }
        if (action.preferences) {
          setPreference(action.preferences);
        }
        if (action.brain) {
          brain.addEntry({ ...action.brain, source: "ai" });
        }
        const edit = action.brainEdit;
        if (edit) {
          const exists = brain.state.entries.some(
            (entry) => entry.id === edit.id,
          );
          if (!exists) {
            appliedActions.push({
              ...action,
              ok: false,
              detail:
                "That note is no longer in your Athlete Brain. It may have been removed.",
            });
            continue;
          }
          brain.updateEntry(edit.id, {
            title: edit.title,
            detail: edit.detail,
            ...(edit.category ? { category: edit.category } : {}),
          });
        }
        appliedActions.push(action);
      }
      updateEntry(entryId, (entry) => ({
        ...entry,
        pending: undefined,
        pendingCancelled: false,
        actions: [...(entry.actions ?? []), ...appliedActions],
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
      <div className="relative flex h-full min-h-0 items-center justify-center px-4 py-8">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(60%_60%_at_50%_0%,color-mix(in_oklab,var(--primary)_14%,transparent),transparent_70%)]"
        />
        <section className="relative flex w-full max-w-sm flex-col items-center text-center">
          <MascotBadge pose="think" size={80} />
          <h1 className="display-title mt-4 text-[1.6rem] text-on-surface">
            Set up AI
          </h1>
          <p className="mt-1.5 text-sm leading-relaxed text-muted">
            Add an AI key in Settings to start chatting.
          </p>
          <Link
            href="/settings"
            className={buttonClassName({ className: "mt-5" })}
          >
            Open Settings
          </Link>
        </section>
      </div>
    );
  }

  const lastEntry = entries[entries.length - 1];
  const canRegenerateId =
    lastEntry &&
    lastEntry.role === "assistant" &&
    !lastEntry.streaming &&
    !lastEntry.pending &&
    entries.length > 1
      ? lastEntry.id
      : null;
  const followUps =
    lastEntry &&
    lastEntry.role === "assistant" &&
    !lastEntry.streaming &&
    !lastEntry.pending &&
    !isPending
      ? buildFollowUps(entries)
      : [];

  return (
    <div className="relative flex h-full min-h-0 flex-col bg-background">
      <header className="flex shrink-0 items-center justify-between gap-2 px-3 py-2.5 sm:px-6 sm:py-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <Mascot
            pose={chatPose}
            size={32}
            className="rounded-xl shadow-panel ring-1 ring-outline"
          />
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <MascotPosePicker
            value={chatPose}
            onChange={(pose) => setPreference({ chatMascotPose: pose })}
          />
          {entries.length > 0 || isPending ? (
            <Button
              variant="ghost"
              size="sm"
              onClick={startNewChat}
              disabled={isPending}
              aria-label="New chat"
              className="h-9 rounded-full px-3"
            >
              <SquarePen
                aria-hidden="true"
                className="size-4"
                strokeWidth={1.9}
              />
              <span className="hidden sm:inline">New chat</span>
            </Button>
          ) : null}
        </div>
      </header>

      <div
        ref={messagesRef}
        aria-busy={isPending || undefined}
        className="min-h-0 flex-1 overflow-y-auto overscroll-contain"
      >
        <div className="mx-auto flex min-h-full w-full max-w-3xl flex-col px-4 sm:px-6">
          {entries.length === 0 && !isPending ? (
            <div className="flex flex-1 flex-col items-center justify-center py-10 text-center">
              <MascotBadge pose={chatPose} size={108} />
              <h2 className="display-title mt-5 text-[1.65rem] leading-tight text-on-surface sm:text-[1.95rem]">
                What should we look at?
              </h2>
              <p className="mt-2 max-w-md text-sm leading-relaxed text-muted">
                Ask about your training, recovery, races, or calendar. I can
                analyze your data, give coaching advice, and prepare changes
                for you to confirm.
              </p>
              <div className="mt-6 flex max-w-2xl flex-wrap justify-center gap-2">
                {QUICK_PROMPTS.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    onClick={() => handleSend(prompt, false)}
                    disabled={isLocked || !todayKey}
                    className="rounded-full border border-outline bg-surface px-3.5 py-2 text-[0.8125rem] font-medium text-on-surface shadow-panel transition-[background-color,border-color,transform] duration-150 hover:-translate-y-0.5 hover:border-outline-strong hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-50 motion-reduce:hover:translate-y-0"
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <ul className="flex flex-col gap-5 py-3 sm:py-5">
              {entries.map((entry) => (
                <li
                  key={entry.id}
                  className={cn(
                    "flex flex-col",
                    entry.role === "user" ? "items-end" : "items-start",
                  )}
                >
                  {entry.role === "user" ? (
                    <p className="max-w-[88%] whitespace-pre-wrap break-words rounded-2xl rounded-br-md bg-primary px-4 py-2.5 text-sm leading-relaxed text-on-primary shadow-panel">
                      {entry.content}
                    </p>
                  ) : (
                    <div className="flex w-full min-w-0 items-start gap-3">
                      <Mascot
                        pose={chatPose}
                        size={30}
                        className="mt-0.5 rounded-xl shadow-panel ring-1 ring-outline"
                      />
                      <div className="min-w-0 flex-1 rounded-2xl rounded-tl-md border border-outline bg-surface-muted/40 px-4 py-3">
                        {entry.content ? (
                          <>
                            <Markdown content={entry.content} />
                            {entry.streaming ? (
                              <span
                                aria-hidden="true"
                                className="ml-0.5 inline-block h-4 w-1.5 animate-pulse rounded-sm bg-primary align-middle motion-reduce:animate-none"
                              />
                            ) : null}
                          </>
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
                                className="rounded-lg border border-outline bg-surface px-2.5 py-2 text-xs"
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

                        {!entry.streaming && entry.content ? (
                          <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => void copyEntry(entry.id, entry.content)}
                              aria-label="Copy answer"
                              className="inline-flex items-center gap-1 rounded-full px-2 py-1 text-xs font-medium text-muted transition-colors hover:bg-surface-muted hover:text-on-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                            >
                              {copiedId === entry.id ? (
                                <Check
                                  aria-hidden="true"
                                  className="size-3.5 text-secondary"
                                  strokeWidth={2}
                                />
                              ) : (
                                <Copy
                                  aria-hidden="true"
                                  className="size-3.5"
                                  strokeWidth={1.75}
                                />
                              )}
                              {copiedId === entry.id ? "Copied" : "Copy"}
                            </button>
                            {canRegenerateId === entry.id ? (
                              <button
                                type="button"
                                onClick={() => regenerate(entry.id)}
                                disabled={isLocked || !todayKey}
                                aria-label="Regenerate answer"
                                className="inline-flex items-center gap-1 rounded-full px-2 py-1 text-xs font-medium text-muted transition-colors hover:bg-surface-muted hover:text-on-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-50"
                              >
                                <RefreshCw
                                  aria-hidden="true"
                                  className="size-3.5"
                                  strokeWidth={1.75}
                                />
                                Regenerate
                              </button>
                            ) : null}
                          </div>
                        ) : null}

                        {canRegenerateId === entry.id && followUps.length > 0 ? (
                          <div className="mt-2 flex flex-wrap gap-1.5">
                            {followUps.map((prompt) => (
                              <button
                                key={prompt}
                                type="button"
                                onClick={() => handleSend(prompt, false)}
                                disabled={isLocked || !todayKey}
                                className="rounded-full border border-outline bg-surface px-2.5 py-1.5 text-xs font-medium text-on-surface transition-[background-color,border-color] duration-150 hover:border-outline-strong hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-50"
                              >
                                {prompt}
                              </button>
                            ))}
                          </div>
                        ) : null}
                      </div>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      <div className="shrink-0 bg-background px-3 pb-3 pt-1 sm:px-6 sm:pb-5">
        <div className="mx-auto w-full max-w-3xl">
          {rateLimit ? (
            <InlineAlert tone="info" role="status" className="mb-2.5">
              {rateLimit.message} Try again in {formatRetryWait(rateLimitSeconds)}.
            </InlineAlert>
          ) : null}
          {error ? (
            <InlineAlert tone="error" role="alert" className="mb-2.5">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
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
                    disabled={isLocked || !todayKey}
                    className="rounded-md text-xs font-medium text-on-surface underline decoration-outline-strong underline-offset-2 transition-colors hover:decoration-primary disabled:opacity-50"
                  >
                    Try again
                  </button>
                ) : null}
              </div>
            </InlineAlert>
          ) : null}

          <form
            onSubmit={handleSubmit}
            noValidate
            className="flex items-end gap-2 rounded-[1.6rem] border border-outline bg-surface p-1.5 pl-4 shadow-panel transition-colors duration-150 focus-within:border-primary/60"
          >
            <label htmlFor="ai-message" className="sr-only">
              Message
            </label>
            <textarea
              ref={textareaRef}
              id="ai-message"
              name="message"
              rows={1}
              value={input}
              onChange={(event) => setInput(event.target.value)}
              onKeyDown={handleKeyDown}
              maxLength={MAX_MESSAGE_CHARS}
              disabled={isLocked}
              placeholder={
                rateLimit
                  ? `Try again in ${formatRetryWait(rateLimitSeconds)}...`
                  : "Ask about your training..."
              }
              className="max-h-40 min-h-11 min-w-0 flex-1 resize-none bg-transparent py-2.5 text-sm leading-relaxed text-on-surface outline-none placeholder:text-muted disabled:cursor-not-allowed disabled:opacity-60"
            />
            {isPending ? (
              <button
                type="button"
                onClick={stopGenerating}
                aria-label="Stop generating"
                className="grid size-11 shrink-0 place-items-center rounded-full border border-outline bg-surface text-on-surface transition-colors duration-150 hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              >
                <Square
                  aria-hidden="true"
                  className="size-3.5 fill-current"
                  strokeWidth={1.9}
                />
              </button>
            ) : (
              <button
                type="submit"
                aria-label="Send message"
                disabled={isLocked || !todayKey || input.trim().length === 0}
                className="grid size-11 shrink-0 place-items-center rounded-full bg-primary text-on-primary transition-opacity duration-150 hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:cursor-not-allowed disabled:opacity-35"
              >
                <ArrowUp
                  aria-hidden="true"
                  className="size-4.5"
                  strokeWidth={2.25}
                />
              </button>
            )}
          </form>
        </div>
      </div>
    </div>
  );
}

