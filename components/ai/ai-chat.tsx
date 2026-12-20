"use client";

import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type FormEvent,
  type KeyboardEvent,
} from "react";
import Link from "next/link";
import {
  Activity,
  CalendarClock,
  CalendarPlus,
  Check,
  CircleAlert,
  FileSearch,
  Gauge,
  HeartPulse,
  ListChecks,
  LoaderCircle,
  Send,
  ShieldAlert,
  SlidersHorizontal,
  Sparkles,
  Square,
  SquarePen,
  Timer,
  TrendingUp,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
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

type AiToolCard = {
  icon: LucideIcon;
  label: string;
  detail: string;
  example: string;
  tone: string;
};

const AI_TOOLS: readonly AiToolCard[] = [
  {
    icon: TrendingUp,
    label: "Training check-in",
    detail: "Fitness, fatigue, form, and weekly totals.",
    example: "How has my training load looked this week?",
    tone: "var(--secondary)",
  },
  {
    icon: Activity,
    label: "Recent sessions",
    detail: "Find your latest sessions by sport or date.",
    example: "Show my last 5 runs",
    tone: "var(--sport-run)",
  },
  {
    icon: FileSearch,
    label: "Session deep dive",
    detail: "Distance, pace, heart rate, and load for one activity.",
    example: "Give me the details of my longest ride",
    tone: "var(--sport-swim)",
  },
  {
    icon: CalendarClock,
    label: "Plan ahead",
    detail: "Upcoming workouts and races from your calendar.",
    example: "What races or workouts are coming up?",
    tone: "var(--sport-ride)",
  },
  {
    icon: HeartPulse,
    label: "Wellness check",
    detail: "Sleep, HRV, resting heart rate, and readiness.",
    example: "How is my sleep and HRV this week?",
    tone: "var(--chart-hr)",
  },
  {
    icon: Gauge,
    label: "Zones and thresholds",
    detail: "FTP, LTHR, threshold pace, and training zones.",
    example: "Show my heart-rate and power zones",
    tone: "var(--zone-4)",
  },
  {
    icon: Timer,
    label: "Race predictor",
    detail: "5K to marathon times from a recent effort.",
    example: "Predict my marathon time from a 10K in 45:00",
    tone: "var(--sport-walk)",
  },
  {
    icon: ListChecks,
    label: "Even splits",
    detail: "Splits for any distance and finish time.",
    example: "Give me even 5K splits for 25:00",
    tone: "var(--zone-5)",
  },
];

const WORKOUT_TOOL: AiToolCard = {
  icon: Sparkles,
  label: "Build a workout",
  detail:
    "Prepare a structured session for Garmin Connect. You confirm before anything is saved.",
  example: "Create a 5 × 1 km interval run for Tuesday",
  tone: "var(--primary)",
};

const CALENDAR_TOOL: AiToolCard = {
  icon: CalendarPlus,
  label: "Add to calendar",
  detail:
    "Create, update, or delete intervals.icu calendar events. You confirm before anything changes.",
  example: "Add a tempo run to my calendar for tomorrow",
  tone: "var(--sport-ride)",
};

const SETTINGS_TOOL: AiToolCard = {
  icon: SlidersHorizontal,
  label: "Change settings",
  detail:
    "Switch theme, units, calendar display, and sidebar items. You confirm before anything changes.",
  example: "Switch to dark theme and hide Tools in the sidebar",
  tone: "var(--secondary)",
};

const MAX_HISTORY = 16;
const MAX_MESSAGE_CHARS = 4000;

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

function ToolIcon({
  icon: Icon,
  tone,
  className,
}: {
  icon: LucideIcon;
  tone: string;
  className?: string;
}) {
  return (
    <span
      aria-hidden="true"
      style={{ "--chip": tone } as CSSProperties}
      className={cn(
        "grid size-9 shrink-0 place-items-center rounded-xl bg-[color-mix(in_oklab,var(--chip)_16%,transparent)] text-[var(--chip)]",
        className,
      )}
    >
      <Icon className="size-[55%]" strokeWidth={2} />
    </span>
  );
}

function StatusDot({ on }: { on: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "size-2 shrink-0 rounded-full",
        on ? "bg-secondary" : "bg-outline-strong",
      )}
    />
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
      <div className="relative flex h-full min-h-0 items-center justify-center overflow-y-auto px-4 py-8 sm:px-6">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(60%_60%_at_50%_0%,color-mix(in_oklab,var(--primary)_16%,transparent),transparent_70%)]"
        />
        <section className="relative w-full max-w-lg rounded-2xl border border-outline bg-surface p-6 text-center shadow-panel sm:p-8">
          <span className="mx-auto grid size-14 place-items-center rounded-2xl bg-primary-container text-primary">
            <Sparkles aria-hidden="true" className="size-7" strokeWidth={1.9} />
          </span>
          <h1 className="display-title mt-4 text-[1.6rem] text-on-surface">
            AI coach
          </h1>
          <p className="mx-auto mt-1.5 max-w-sm text-sm leading-relaxed text-muted">
            Ask about your training, look up your zones, predict race times, or
            plan a workout.
          </p>
          <InlineAlert tone="info" className="mt-5 text-left">
            Add an AI key in Settings to use the assistant. Messages go to the
            AI provider you choose.
          </InlineAlert>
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

  const toolCards: readonly AiToolCard[] = [
    ...(providers.garminMcp ? [WORKOUT_TOOL] : []),
    ...(providers.intervals ? [CALENDAR_TOOL] : []),
    SETTINGS_TOOL,
    ...AI_TOOLS,
  ];
  const suggestions = toolCards.slice(0, 4);

  return (
    <div className="mx-auto flex h-full min-h-0 w-full max-w-[1600px] flex-col xl:flex-row">
      <div className="relative flex min-h-0 flex-1 flex-col">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-44 bg-[radial-gradient(70%_100%_at_20%_0%,color-mix(in_oklab,var(--primary)_13%,transparent),transparent_75%)]"
        />

        <header className="relative flex shrink-0 flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 pb-3 pt-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <span className="grid size-10 shrink-0 place-items-center rounded-2xl bg-[linear-gradient(135deg,var(--primary),var(--sport-walk))] text-[var(--surface)] shadow-panel">
              <Sparkles
                aria-hidden="true"
                className="size-5"
                strokeWidth={2}
              />
            </span>
            <div className="min-w-0">
              <h1 className="display-title text-[1.45rem] leading-tight text-on-surface">
                AI coach
              </h1>
              <p className="truncate text-xs text-muted">
                Your training data, ready to answer.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex h-8 items-center gap-1.5 rounded-full border border-outline bg-surface/80 px-2.5 text-[0.7rem] font-medium text-muted">
              <StatusDot on={providers.intervals} />
              Intervals.icu
            </span>
            <span className="inline-flex h-8 items-center gap-1.5 rounded-full border border-outline bg-surface/80 px-2.5 text-[0.7rem] font-medium text-muted">
              <StatusDot on={providers.garminMcp} />
              Garmin MCP
            </span>
            {entries.length > 0 ? (
              <Button
                variant="outline"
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
          </div>
        </header>

        <section
          aria-label="Chat"
          className="relative mx-3 mb-3 flex min-h-0 flex-1 flex-col overflow-hidden rounded-2xl border border-outline bg-surface shadow-panel sm:mx-6 sm:mb-5"
        >
          <div
            ref={messagesRef}
            aria-busy={isPending || undefined}
            className="min-h-0 flex-1 overflow-y-auto px-4 py-4 sm:px-6 sm:py-6"
          >
            {entries.length === 0 && !isPending ? (
              <div className="mx-auto flex min-h-full w-full max-w-3xl flex-col justify-center gap-5 py-2">
                <div>
                  <p className="display-title text-[1.35rem] text-on-surface sm:text-[1.55rem]">
                    What should we look at?
                  </p>
                  <p className="mt-1 max-w-xl text-sm leading-relaxed text-muted">
                    Pick a tool below or type your own question. The assistant
                    reads your training data, can manage calendar events and
                    app settings, and{" "}
                    {providers.garminMcp
                      ? "can prepare Garmin workouts for you to confirm."
                      : "can prepare Garmin workouts once Garmin MCP is connected in Settings."}
                  </p>
                </div>

                <ul className="grid gap-2.5 sm:grid-cols-2">
                  {toolCards.map((tool) => (
                    <li key={tool.label}>
                      <button
                        type="button"
                        onClick={() => handleSend(tool.example, false)}
                        disabled={isPending || !todayKey}
                        className="group flex h-full w-full items-start gap-3 rounded-xl border border-outline bg-surface px-3.5 py-3 text-left transition-[background-color,border-color,transform] duration-150 hover:-translate-y-0.5 hover:border-outline-strong hover:bg-surface-muted/60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-50"
                      >
                        <ToolIcon
                          icon={tool.icon}
                          tone={tool.tone}
                          className="transition-transform duration-200 group-hover:-rotate-6"
                        />
                        <span className="min-w-0">
                          <span className="block text-sm font-semibold text-on-surface">
                            {tool.label}
                          </span>
                          <span className="mt-0.5 block text-xs leading-relaxed text-muted">
                            {tool.detail}
                          </span>
                          <span className="mt-1.5 block text-xs font-medium text-primary">
                            “{tool.example}”
                          </span>
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>

                <p className="text-xs leading-relaxed text-muted">
                  Workouts from Garmin MCP, calendar events, and settings
                  changes wait for your confirmation. AI answers can be wrong
                  and are not medical advice.
                </p>
              </div>
            ) : (
              <ul className="mx-auto flex w-full max-w-3xl flex-col gap-5">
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
                        <span
                          aria-hidden="true"
                          className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-xl bg-[linear-gradient(135deg,var(--primary),var(--sport-walk))] text-[var(--surface)]"
                        >
                          <Sparkles className="size-4" strokeWidth={2} />
                        </span>
                        <div className="min-w-0 flex-1 rounded-2xl rounded-tl-md border border-outline bg-surface-muted/40 px-4 py-3">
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
                                    void confirmPending(
                                      entry.id,
                                      entry.pending!,
                                    )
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
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="border-t border-outline bg-surface px-3 pb-3 pt-2.5 sm:px-5 sm:pb-4">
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

            {entries.length > 0 && !isPending ? (
              <ul
                aria-label="Suggested prompts"
                className="mb-2.5 flex gap-1.5 overflow-x-auto pb-0.5"
              >
                {suggestions.map((tool) => (
                  <li key={tool.label} className="shrink-0">
                    <button
                      type="button"
                      onClick={() => handleSend(tool.example, false)}
                      disabled={!todayKey}
                      style={{ "--chip": tool.tone } as CSSProperties}
                      className="inline-flex items-center gap-1.5 rounded-full border border-outline bg-surface-muted/50 px-2.5 py-1 text-[0.72rem] font-medium text-on-surface transition-colors duration-150 hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-50"
                    >
                      <tool.icon
                        aria-hidden="true"
                        className="size-3.5 text-[var(--chip)]"
                        strokeWidth={2}
                      />
                      {tool.label}
                    </button>
                  </li>
                ))}
              </ul>
            ) : null}

            <form
              onSubmit={handleSubmit}
              noValidate
              className="rounded-2xl border border-outline bg-surface-muted/40 p-2 focus-within:border-primary/50"
            >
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
                  placeholder="Ask about training, calendar events, or settings..."
                  className={cn(
                    inputClassName(false),
                    "h-auto min-h-11 min-w-0 flex-1 resize-none border-transparent bg-transparent py-2.5 leading-relaxed focus:border-transparent",
                  )}
                />
                {isPending ? (
                  <Button
                    type="button"
                    variant="outline"
                    className="h-11 shrink-0 rounded-xl px-3.5"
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
                    className="h-11 shrink-0 rounded-xl px-3.5"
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
            </form>
            <p className="mt-1.5 px-1 text-[0.68rem] text-muted">
              Enter to send. Shift + Enter for a new line.
            </p>
          </div>
        </section>
      </div>

      <aside
        aria-label="AI tools and connections"
        className="hidden w-[19.5rem] shrink-0 flex-col gap-5 overflow-y-auto border-l border-outline bg-surface/60 p-5 xl:flex"
      >
        <div>
          <h2 className="text-[0.68rem] font-semibold uppercase tracking-[0.14em] text-muted">
            Tools in this chat
          </h2>
          <ul className="mt-3 flex flex-col gap-1">
            {toolCards.map((tool) => (
              <li key={tool.label}>
                <button
                  type="button"
                  onClick={() => handleSend(tool.example, false)}
                  disabled={isPending || !todayKey}
                  className="group flex w-full items-start gap-2.5 rounded-xl px-2 py-2 text-left transition-colors duration-150 hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-50"
                >
                  <ToolIcon
                    icon={tool.icon}
                    tone={tool.tone}
                    className="size-8 rounded-lg"
                  />
                  <span className="min-w-0">
                    <span className="block text-[0.8125rem] font-medium text-on-surface">
                      {tool.label}
                    </span>
                    <span className="mt-0.5 block text-[0.7rem] leading-relaxed text-muted">
                      {tool.detail}
                    </span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </div>

        <div className="rounded-xl border border-outline bg-surface p-3.5">
          <h2 className="text-[0.68rem] font-semibold uppercase tracking-[0.14em] text-muted">
            Connections
          </h2>
          <ul className="mt-2.5 flex flex-col gap-2 text-xs">
            <li className="flex items-center gap-2 text-on-surface">
              <StatusDot on={providers.intervals} />
              <span className="flex-1">intervals.icu</span>
              <span className="text-muted">
                {providers.intervals ? "Connected" : "Off"}
              </span>
            </li>
            <li className="flex items-center gap-2 text-on-surface">
              <StatusDot on={providers.garminMcp} />
              <span className="flex-1">Garmin MCP</span>
              <span className="text-muted">
                {providers.garminMcp ? "Connected" : "Off"}
              </span>
            </li>
            <li className="flex items-center gap-2 text-on-surface">
              <StatusDot on={providers.garmin} />
              <span className="flex-1">Garmin data</span>
              <span className="text-muted">
                {providers.garmin ? "Connected" : "Off"}
              </span>
            </li>
          </ul>
          {!providers.garminMcp ? (
            <p className="mt-3 text-[0.7rem] leading-relaxed text-muted">
              Workout planning needs Garmin MCP.{" "}
              <Link
                href="/settings"
                className="font-medium text-on-surface underline decoration-outline-strong underline-offset-2 hover:decoration-primary"
              >
                Connect in Settings
              </Link>
            </p>
          ) : null}
          {!providers.intervals ? (
            <p className="mt-2 text-[0.7rem] leading-relaxed text-muted">
              Calendar events need intervals.icu.{" "}
              <Link
                href="/settings"
                className="font-medium text-on-surface underline decoration-outline-strong underline-offset-2 hover:decoration-primary"
              >
                Connect in Settings
              </Link>
            </p>
          ) : null}
        </div>

        <p className="text-[0.7rem] leading-relaxed text-muted">
          The assistant only reads data through mytempo.me and waits for your
          confirmation before any workout, calendar, or settings change. It
          can be wrong and is not medical advice.
        </p>
      </aside>
    </div>
  );
}
