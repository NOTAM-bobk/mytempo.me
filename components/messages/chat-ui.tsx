"use client";

import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import {
  Activity as ActivityIcon,
  ArrowLeft,
  LoaderCircle,
  Plus,
  RefreshCw,
  Search,
  Send,
  UsersRound,
  X,
} from "lucide-react";
import {
  useTopBarLeadingSlot,
  useTopBarSlot,
} from "@/components/app/top-bar-slot";
import { Button } from "@/components/ui/button";
import { InlineAlert } from "@/components/ui/inline-alert";
import { inputClassName } from "@/components/ui/secret-input";
import type { ChatKind, ChatMessage, MessageSource } from "@/lib/messages/types";
import { cn, getInitials } from "@/lib/utils";

export const MESSAGE_MAX_CHARS = 2000;

export type DisplayMessage = ChatMessage & { pending?: boolean };

const AVATAR_TONES = [
  "bg-secondary-container text-on-secondary-container",
  "bg-primary-container text-on-primary-container",
  "bg-surface-container text-on-surface",
  "bg-tertiary-container text-on-tertiary-container",
] as const;

const AVATAR_SIZES = {
  sm: "size-7 text-[0.65rem]",
  md: "size-10 text-xs",
  lg: "size-11 text-sm",
} as const;

function hashText(value: string): number {
  let hash = 0;
  for (let index = 0; index < value.length; index += 1) {
    hash = (hash * 31 + value.charCodeAt(index)) >>> 0;
  }
  return hash;
}

export function ChatAvatar({
  name,
  kind = "private",
  size = "md",
  className,
}: {
  name: string;
  kind?: ChatKind;
  size?: keyof typeof AVATAR_SIZES;
  className?: string;
}) {
  const tone = AVATAR_TONES[hashText(name) % AVATAR_TONES.length];
  const Icon =
    kind === "group"
      ? UsersRound
      : kind === "activity"
        ? ActivityIcon
        : null;

  return (
    <span
      aria-hidden="true"
      className={cn(
        "grid shrink-0 select-none place-items-center font-semibold ring-1 ring-outline/70",
        kind === "private" ? "rounded-full" : "rounded-xl",
        AVATAR_SIZES[size],
        tone,
        className,
      )}
    >
      {Icon ? (
        <Icon className="size-[52%]" strokeWidth={1.9} />
      ) : (
        getInitials(name || "Athlete")
      )}
    </span>
  );
}

function toDate(iso: string | null | undefined): Date | null {
  if (!iso) return null;
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? null : date;
}

function localDayKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function todayKey(): string {
  return localDayKey(new Date());
}

function yesterdayKey(): string {
  const date = new Date();
  date.setDate(date.getDate() - 1);
  return localDayKey(date);
}

/** Short timestamp for conversation rows: time today, "Yesterday", or date. */
export function formatConversationTime(iso: string | null): string {
  const date = toDate(iso);
  if (!date) return "";
  const now = new Date();
  const day = localDayKey(date);
  if (day === todayKey()) {
    return new Intl.DateTimeFormat(undefined, {
      hour: "numeric",
      minute: "2-digit",
    }).format(date);
  }
  if (day === yesterdayKey()) return "Yesterday";
  return new Intl.DateTimeFormat(undefined, {
    month: "short",
    day: "numeric",
    ...(date.getFullYear() === now.getFullYear() ? {} : { year: "numeric" }),
  }).format(date);
}

/** Time under a bubble. Older messages include the date. */
export function formatBubbleTime(iso: string): string {
  const date = toDate(iso);
  if (!date) return "";
  const now = new Date();
  const time = new Intl.DateTimeFormat(undefined, {
    hour: "numeric",
    minute: "2-digit",
  }).format(date);
  if (localDayKey(date) === todayKey()) return time;
  const day = new Intl.DateTimeFormat(undefined, {
    month: "short",
    day: "numeric",
    ...(date.getFullYear() === now.getFullYear() ? {} : { year: "numeric" }),
  }).format(date);
  return `${day}, ${time}`;
}

function formatDayLabel(day: string): string {
  if (day === "unknown") return "Earlier";
  if (day === todayKey()) return "Today";
  if (day === yesterdayKey()) return "Yesterday";
  const [year, month, date] = day.split("-").map(Number);
  if (!year || !month || !date) return day;
  const parsed = new Date(year, month - 1, date);
  return new Intl.DateTimeFormat(undefined, {
    weekday: "short",
    month: "short",
    day: "numeric",
    ...(parsed.getFullYear() === new Date().getFullYear() ? {} : { year: "numeric" }),
  }).format(parsed);
}

const SOURCE_OPTIONS: readonly {
  value: MessageSource;
  label: string;
  fullLabel: string;
}[] = [
  { value: "mytempo", label: "Zone2", fullLabel: "Zone2 Group" },
  { value: "intervals", label: "intervals", fullLabel: "intervals.icu" },
];

/**
 * Messages controls that sit in the app top bar: back button, chat name, the
 * Zone2/intervals switcher, New chat, and Refresh. Rendered through portals
 * into the AppShell top bar slots so the inbox card gets the full page height.
 */
export function MessagesTopBar({
  onBack,
  backLabel,
  title,
  subtitle,
  source,
  onSwitch,
  refreshing,
  onRefresh,
  onNewChat,
  newChatLabel,
  newChatDisabled = false,
  newChatTitle,
  showIntervalsSwitch = true,
  hideBack = false,
}: {
  onBack: () => void;
  backLabel: string;
  title: string;
  subtitle?: string;
  source: MessageSource;
  onSwitch: (source: MessageSource) => void;
  refreshing: boolean;
  onRefresh: () => void;
  onNewChat: () => void;
  newChatLabel: string;
  newChatDisabled?: boolean;
  newChatTitle?: string;
  /** Hide the intervals.icu tab when that account is not connected. */
  showIntervalsSwitch?: boolean;
  /** Hide the back button when there is no screen to go back to. */
  hideBack?: boolean;
}) {
  const leadingSlot = useTopBarLeadingSlot();
  const actionsSlot = useTopBarSlot();
  const switchOptions = SOURCE_OPTIONS.filter(
    (option) => option.value === source || showIntervalsSwitch,
  );

  return (
    <>
      {leadingSlot
        ? createPortal(
            <div className="flex min-w-0 flex-1 items-center gap-1 sm:gap-2">
              {hideBack ? null : (
                <button
                  type="button"
                  onClick={onBack}
                  aria-label={backLabel}
                  title={backLabel}
                  className="grid size-8 shrink-0 place-items-center rounded-lg text-muted transition-colors duration-150 hover:bg-surface-muted hover:text-on-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary sm:size-9"
                >
                  <ArrowLeft
                    aria-hidden="true"
                    className="size-4"
                    strokeWidth={1.9}
                  />
                </button>
              )}
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold leading-tight text-on-surface">
                  {title}
                </p>
                {subtitle ? (
                  <p className="hidden truncate text-[0.68rem] leading-tight text-muted sm:block">
                    {subtitle}
                  </p>
                ) : null}
              </div>
            </div>,
            leadingSlot,
          )
        : null}
      {actionsSlot
        ? createPortal(
            <div className="flex min-w-0 items-center gap-1 sm:gap-1.5">
              {switchOptions.length > 1 ? (
              <div
                role="group"
                aria-label="Message source"
                className="flex shrink-0 rounded-lg border border-outline bg-surface-muted p-0.5"
              >
                {switchOptions.map((option) => {
                  const active = option.value === source;
                  return (
                    <button
                      key={option.value}
                      type="button"
                      onClick={() => {
                        if (!active) onSwitch(option.value);
                      }}
                      aria-pressed={active}
                      aria-label={option.fullLabel}
                      title={option.fullLabel}
                      className={cn(
                        "h-7 rounded-md px-1.5 text-[0.68rem] font-medium leading-none transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary sm:h-8 sm:px-2.5 sm:text-xs",
                        active
                          ? "bg-surface text-on-surface shadow-panel"
                          : "text-muted hover:text-on-surface",
                      )}
                    >
                      {option.label}
                    </button>
                  );
                })}
              </div>
              ) : null}
              <button
                type="button"
                onClick={onNewChat}
                disabled={newChatDisabled}
                aria-label={newChatLabel}
                title={newChatTitle ?? newChatLabel}
                className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg border border-outline bg-surface px-2 text-xs font-medium text-on-surface transition-colors duration-150 hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:pointer-events-none disabled:opacity-50 sm:h-9 sm:px-2.5"
              >
                <Plus aria-hidden="true" className="size-4" strokeWidth={2} />
                <span className="hidden lg:inline">{newChatLabel}</span>
              </button>
              <button
                type="button"
                onClick={onRefresh}
                disabled={refreshing}
                aria-label="Refresh messages"
                title="Refresh messages"
                className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg border border-outline bg-surface px-2 text-xs font-medium text-on-surface transition-colors duration-150 hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-60 sm:h-9 sm:px-2.5"
              >
                <RefreshCw
                  aria-hidden="true"
                  className={cn(
                    "size-3.5",
                    refreshing && "animate-spin motion-reduce:animate-none",
                  )}
                  strokeWidth={1.8}
                />
                <span className="hidden lg:inline">Refresh</span>
              </button>
            </div>,
            actionsSlot,
          )
        : null}
    </>
  );
}

export function ConversationSearch({
  value,
  onChange,
  placeholder,
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
}) {
  return (
    <label className="relative flex min-w-0 flex-1 items-center">
      <span className="sr-only">{placeholder}</span>
      <Search
        aria-hidden="true"
        className="pointer-events-none absolute left-3 size-4 text-muted"
      />
      <input
        type="search"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        autoComplete="off"
        className="h-9 w-full rounded-lg border border-outline bg-surface-muted/60 pl-9 pr-8 text-sm text-on-surface outline-none transition-colors placeholder:text-muted/75 focus:border-primary focus:bg-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
      />
      {value ? (
        <button
          type="button"
          onClick={() => onChange("")}
          aria-label="Clear search"
          className="absolute right-1.5 grid size-6 place-items-center rounded-md text-muted transition-colors hover:bg-surface-muted hover:text-on-surface"
        >
          <X aria-hidden="true" className="size-3.5" strokeWidth={1.9} />
        </button>
      ) : null}
    </label>
  );
}

/**
 * Scrollable conversation area. Groups messages by local day and keeps the
 * view pinned to the newest message unless the reader scrolled up.
 */
export function MessageThread({
  threadKey,
  messages,
  loading,
  error,
  onRetry,
  empty,
  isGroup,
  scrollToBottomSignal = 0,
}: {
  threadKey: string;
  messages: readonly DisplayMessage[];
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  empty: ReactNode;
  isGroup: boolean;
  scrollToBottomSignal?: number;
}) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const stickToBottomRef = useRef(true);
  const lastId = messages[messages.length - 1]?.id ?? "";

  useEffect(() => {
    stickToBottomRef.current = true;
    const region = scrollRef.current;
    if (region) region.scrollTop = region.scrollHeight;
  }, [threadKey]);

  useEffect(() => {
    const region = scrollRef.current;
    if (region && stickToBottomRef.current) {
      region.scrollTop = region.scrollHeight;
    }
  }, [lastId, messages.length, loading, scrollToBottomSignal]);

  const dayGroups = useMemo(() => {
    const groups: Array<{
      day: string;
      items: DisplayMessage[];
    }> = [];
    for (const message of messages) {
      const parsed = toDate(message.createdAt);
      const day = parsed ? localDayKey(parsed) : "unknown";
      const current = groups[groups.length - 1];
      if (current && current.day === day) current.items.push(message);
      else groups.push({ day, items: [message] });
    }
    return groups;
  }, [messages]);

  function handleScroll() {
    const region = scrollRef.current;
    if (!region) return;
    const distance =
      region.scrollHeight - region.scrollTop - region.clientHeight;
    stickToBottomRef.current = distance < 140;
  }

  return (
    <div
      ref={scrollRef}
      onScroll={handleScroll}
      aria-busy={loading || undefined}
      aria-label="Messages"
      className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 py-4 sm:px-5 sm:py-5"
    >
      {loading && messages.length === 0 ? (
        <div
          aria-label="Loading messages"
          className="mx-auto flex w-full max-w-2xl flex-col gap-4"
        >
          <div className="skeleton h-9 w-44 self-start rounded-2xl" />
          <div className="skeleton h-14 w-3/5 self-end rounded-2xl" />
          <div className="skeleton h-9 w-52 self-start rounded-2xl" />
          <div className="skeleton h-20 w-2/3 self-start rounded-2xl" />
        </div>
      ) : error && messages.length === 0 ? (
        <div className="mx-auto flex min-h-full w-full max-w-md flex-col items-center justify-center gap-3 py-8 text-center">
          <InlineAlert tone="error" className="w-full text-left">
            {error}
          </InlineAlert>
          <Button variant="outline" size="sm" onClick={onRetry}>
            <RefreshCw
              aria-hidden="true"
              className="size-3.5"
              strokeWidth={1.8}
            />
            Try again
          </Button>
        </div>
      ) : messages.length === 0 ? (
        <div className="flex min-h-full items-center justify-center py-6">
          {empty}
        </div>
      ) : (
        <div className="mx-auto flex w-full max-w-2xl flex-col gap-5">
          {dayGroups.map((group) => (
            <section key={group.day} aria-label={formatDayLabel(group.day)}>
              <div className="mb-3.5 flex items-center gap-3" aria-hidden="true">
                <span className="h-px flex-1 bg-outline" />
                <span className="rounded-full border border-outline bg-surface-muted/70 px-2.5 py-0.5 text-[0.65rem] font-medium text-muted">
                  {formatDayLabel(group.day)}
                </span>
                <span className="h-px flex-1 bg-outline" />
              </div>
              <ul className="flex flex-col gap-2.5">
                {group.items.map((message) => {
                  const mine = message.mine;
                  const pending = message.pending === true;
                  return (
                    <li
                      key={message.id}
                      className={cn(
                        "flex items-end gap-2",
                        mine ? "justify-end" : "justify-start",
                      )}
                    >
                      {!mine ? (
                        <ChatAvatar
                          name={message.senderName}
                          size="sm"
                          className="mb-4"
                        />
                      ) : null}
                      <div
                        className={cn(
                          "flex min-w-0 max-w-[85%] flex-col sm:max-w-[76%]",
                          mine ? "items-end" : "items-start",
                        )}
                      >
                        {!mine && isGroup ? (
                          <p className="mb-1 px-1 text-[0.7rem] font-medium text-muted">
                            {message.senderName}
                          </p>
                        ) : null}
                        <div
                          className={cn(
                            "rounded-2xl px-3.5 py-2 text-sm leading-relaxed shadow-panel",
                            mine
                              ? "rounded-br-md bg-primary text-on-primary"
                              : "rounded-bl-md border border-outline bg-surface text-on-surface",
                            pending && "opacity-70",
                          )}
                        >
                          <p className="whitespace-pre-wrap [overflow-wrap:anywhere]">
                            {message.content}
                          </p>
                        </div>
                        <p className="mt-1 px-1 text-[0.63rem] leading-none text-muted">
                          {pending
                            ? "Sending..."
                            : formatBubbleTime(message.createdAt)}
                        </p>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}

/** Message composer used by both inboxes. Enter sends, Shift + Enter adds a line. */
export function Composer({
  disabled = false,
  disabledNote,
  placeholder,
  onSend,
  error,
  onClearError,
}: {
  disabled?: boolean;
  disabledNote?: ReactNode;
  placeholder: string;
  onSend: (content: string) => Promise<boolean>;
  error?: string | null;
  onClearError?: () => void;
}) {
  const [value, setValue] = useState("");
  const [sending, setSending] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const helperId = useId();

  function resize() {
    const element = textareaRef.current;
    if (!element) return;
    element.style.height = "auto";
    element.style.height = `${Math.min(element.scrollHeight, 144)}px`;
  }

  async function submit() {
    const content = value.trim();
    if (!content || sending || disabled) return;
    if (content.length > MESSAGE_MAX_CHARS) return;
    setSending(true);
    const ok = await onSend(content);
    setSending(false);
    if (ok) {
      setValue("");
      if (textareaRef.current) {
        textareaRef.current.style.height = "auto";
        textareaRef.current.focus({ preventScroll: true });
      }
    } else {
      textareaRef.current?.focus({ preventScroll: true });
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void submit();
  }

  function handleKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key !== "Enter" || event.shiftKey) return;
    if (event.nativeEvent.isComposing) return;
    event.preventDefault();
    void submit();
  }

  function handleChange(next: string) {
    setValue(next);
    onClearError?.();
    resize();
  }

  return (
    <div className="shrink-0 border-t border-outline bg-surface px-3 pb-3 pt-2.5 sm:px-5 sm:pb-4">
      {error ? (
        <InlineAlert tone="error" className="mb-2.5">
          {error}
        </InlineAlert>
      ) : null}
      {disabledNote ? (
        <InlineAlert tone="info" className="mb-2.5 text-xs">
          {disabledNote}
        </InlineAlert>
      ) : null}
      <form
        onSubmit={handleSubmit}
        noValidate
        className={cn(
          "rounded-2xl border border-outline bg-surface-muted/40 p-2 transition-colors focus-within:border-primary/50",
          disabled && "opacity-70",
        )}
      >
        <label htmlFor="message-composer" className="sr-only">
          Message
        </label>
        <div className="flex items-end gap-2">
          <textarea
            ref={textareaRef}
            id="message-composer"
            name="message"
            rows={1}
            value={value}
            onChange={(event) => handleChange(event.target.value)}
            onKeyDown={handleKeyDown}
            maxLength={MESSAGE_MAX_CHARS}
            disabled={disabled || sending}
            placeholder={disabled ? "Messaging is off in this view" : placeholder}
            aria-describedby={helperId}
            className={cn(
              inputClassName(false),
              "h-auto min-h-11 min-w-0 flex-1 resize-none border-transparent bg-transparent py-2.5 leading-relaxed focus:border-transparent focus:ring-0",
            )}
          />
          <Button
            type="submit"
            className="h-11 shrink-0 rounded-xl px-3.5"
            disabled={disabled || sending || value.trim().length === 0}
            aria-label="Send message"
          >
            {sending ? (
              <LoaderCircle
                aria-hidden="true"
                className="size-4 animate-spin motion-reduce:animate-none"
                strokeWidth={1.9}
              />
            ) : (
              <Send aria-hidden="true" className="size-4" strokeWidth={1.9} />
            )}
            <span className="hidden sm:inline">Send</span>
          </Button>
        </div>
      </form>
      <div
        id={helperId}
        className="mt-1.5 flex items-center justify-between gap-3 px-1 text-[0.68rem] text-muted"
      >
        <span>Enter to send. Shift + Enter for a new line.</span>
        {value.length > MESSAGE_MAX_CHARS - 200 ? (
          <span aria-live="polite">
            {value.length}/{MESSAGE_MAX_CHARS}
          </span>
        ) : null}
      </div>
    </div>
  );
}

/** Empty right-hand panel shown before a conversation is selected. */
export function NoConversationPanel({
  title,
  body,
  action,
  mascot,
}: {
  title: string;
  body: string;
  action?: ReactNode;
  mascot: ReactNode;
}) {
  return (
    <div className="flex min-h-0 flex-1 flex-col items-center justify-center px-6 py-10 text-center">
      {mascot}
      <h2 className="display-title mt-4 text-xl text-on-surface">{title}</h2>
      <p className="mt-1.5 max-w-sm text-sm leading-relaxed text-muted">
        {body}
      </p>
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}
