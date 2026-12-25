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
import { Button } from "@/components/ui/button";
import { InlineAlert } from "@/components/ui/inline-alert";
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

/** Messages from the same sender within this window group into one bubble run. */
const RUN_WINDOW_MS = 5 * 60 * 1000;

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
  { value: "intervals", label: "intervals.icu", fullLabel: "intervals.icu chats" },
];

/**
 * Header above the inbox: the Chats heading with its count tag, the open
 * conversation's title, the back button, the Zone2 / intervals.icu switch,
 * refresh, and the New chat button. It sits at the top of the messages page
 * so the inbox below keeps the rest of the page height. On phones the bar
 * keeps only the back button, the heading and count, and the actions; the
 * open chat shows its full title in the pane header below.
 */
export function MessagesTopBar({
  onBack,
  backLabel,
  title,
  chatCount = null,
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
  /** Open conversation, shown beside the heading on wider screens. */
  title?: string | null;
  /** Conversation count for the tag beside the heading. Null or 0 hides it. */
  chatCount?: number | null;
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
  const switchOptions = SOURCE_OPTIONS.filter(
    (option) => option.value === source || showIntervalsSwitch,
  );

  return (
    <header className="flex shrink-0 items-center gap-1 border-b border-outline bg-surface px-2.5 pb-2.5 pt-2.5 sm:gap-2.5 sm:px-5 sm:pb-3 sm:pt-3.5">
      {hideBack ? null : (
        <button
          type="button"
          onClick={onBack}
          aria-label={backLabel}
          title={backLabel}
          className="grid size-8 shrink-0 place-items-center rounded-full text-muted transition-colors duration-150 hover:bg-surface-muted hover:text-on-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring sm:size-9"
        >
          <ArrowLeft aria-hidden="true" className="size-[1.1rem]" strokeWidth={1.9} />
        </button>
      )}

      <div className="flex min-w-0 flex-1 items-center gap-1.5 sm:gap-2">
        <h1 className="display-title shrink-0 text-[1.25rem] leading-none text-on-surface sm:text-[1.5rem]">
          Chats
        </h1>
        {typeof chatCount === "number" && chatCount > 0 ? (
          <span className="tnum inline-flex h-[1.15rem] min-w-[1.15rem] shrink-0 items-center justify-center rounded-full bg-surface-container px-1.5 text-[0.66rem] font-semibold leading-none text-muted">
            <span aria-hidden="true">{chatCount}</span>
            <span className="sr-only">
              {chatCount === 1 ? "1 chat" : `${chatCount} chats`}
            </span>
          </span>
        ) : null}
        {title ? (
          <>
            <span
              aria-hidden="true"
              className="mx-0.5 hidden h-4 w-px shrink-0 bg-outline sm:block"
            />
            <p className="hidden min-w-0 flex-1 truncate text-sm font-medium text-muted sm:block">
              {title}
            </p>
          </>
        ) : null}
      </div>

      <div className="flex shrink-0 items-center gap-1 sm:gap-1.5">
        {switchOptions.length > 1 ? (
          <div
            role="group"
            aria-label="Chat source"
            className="flex shrink-0 items-center gap-0.5 rounded-full border border-outline bg-surface-muted/60 p-0.5"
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
                    "h-7 rounded-full px-1.5 text-[0.68rem] font-medium leading-none transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring sm:h-8 sm:px-3 sm:text-xs",
                    active
                      ? "bg-surface text-on-surface shadow-sm"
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
          onClick={onRefresh}
          disabled={refreshing}
          aria-label="Refresh messages"
          title="Refresh messages"
          className="grid size-8 shrink-0 place-items-center rounded-full border border-outline bg-surface text-muted transition-colors duration-150 hover:bg-surface-muted hover:text-on-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:opacity-60 sm:size-9"
        >
          <RefreshCw
            aria-hidden="true"
            className={cn(
              "size-3.5 sm:size-4",
              refreshing && "animate-spin motion-reduce:animate-none",
            )}
            strokeWidth={1.8}
          />
        </button>

        <button
          type="button"
          onClick={onNewChat}
          disabled={newChatDisabled}
          aria-label={newChatLabel}
          title={newChatTitle ?? newChatLabel}
          className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full bg-primary px-2.5 text-xs font-semibold text-on-primary transition-colors duration-150 hover:bg-primary-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:pointer-events-none disabled:opacity-50 sm:h-9 sm:px-3.5"
        >
          <Plus aria-hidden="true" className="size-4" strokeWidth={2.2} />
          <span className="hidden sm:inline">{newChatLabel}</span>
        </button>
      </div>
    </header>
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
        className="h-9 w-full rounded-xl border border-outline bg-surface-muted/50 pl-9 pr-8 text-sm text-on-surface outline-none transition-colors placeholder:text-muted/75 hover:bg-surface-muted/70 focus:border-ring focus:bg-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
      />
      {value ? (
        <button
          type="button"
          onClick={() => onChange("")}
          aria-label="Clear search"
          className="absolute right-1.5 grid size-6 place-items-center rounded-full text-muted transition-colors hover:bg-surface-muted hover:text-on-surface"
        >
          <X aria-hidden="true" className="size-3.5" strokeWidth={1.9} />
        </button>
      ) : null}
    </label>
  );
}

/** One row in a conversation list: avatar, title, time, preview, meta, unread. */
export function ConversationRow({
  avatar,
  title,
  time,
  preview,
  meta,
  unread = 0,
  active = false,
  tone = "primary",
  onClick,
}: {
  avatar: ReactNode;
  title: string;
  time?: string;
  preview: string;
  meta?: ReactNode;
  unread?: number;
  active?: boolean;
  tone?: "primary" | "data";
  onClick: () => void;
}) {
  const hasUnread = unread > 0;
  return (
    <button
      type="button"
      onClick={onClick}
      aria-current={active ? "true" : undefined}
      className={cn(
        "group flex w-full items-start gap-3 rounded-2xl px-2.5 py-2.5 text-left transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-ring",
        active
          ? tone === "data"
            ? "bg-data-soft ring-1 ring-inset ring-[color-mix(in_oklab,var(--data)_25%,transparent)]"
            : "bg-primary-container/70 ring-1 ring-inset ring-[color-mix(in_oklab,var(--primary)_22%,transparent)]"
          : "hover:bg-surface-muted/70",
      )}
    >
      {avatar}
      <span className="min-w-0 flex-1">
        <span className="flex items-baseline justify-between gap-2">
          <span
            className={cn(
              "truncate text-sm leading-tight text-on-surface",
              active || hasUnread ? "font-semibold" : "font-medium",
            )}
          >
            {title}
          </span>
          {time ? (
            <span
              className={cn(
                "shrink-0 text-[0.68rem] leading-none",
                hasUnread ? "font-semibold text-primary" : "text-muted",
              )}
            >
              {time}
            </span>
          ) : null}
        </span>
        <span className="mt-1 flex items-center justify-between gap-2">
          <span
            className={cn(
              "truncate text-xs leading-snug",
              hasUnread ? "font-medium text-on-surface" : "text-muted",
            )}
          >
            {preview}
          </span>
          {hasUnread ? (
            <span className="inline-flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-primary px-1.5 text-[0.62rem] font-semibold leading-none text-on-primary">
              {unread > 99 ? "99+" : unread}
              <span className="sr-only"> unread</span>
            </span>
          ) : null}
        </span>
        {meta ? (
          <span className="mt-1.5 flex items-center gap-1.5 text-[0.68rem] leading-none text-muted">
            {meta}
          </span>
        ) : null}
      </span>
    </button>
  );
}

/** Small round action button in a conversation pane header. */
export function PaneActionButton({
  label,
  onClick,
  disabled = false,
  title,
  children,
}: {
  label: string;
  onClick: () => void;
  disabled?: boolean;
  title?: string;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      title={title ?? label}
      className="grid size-8 shrink-0 place-items-center rounded-full border border-outline bg-surface text-muted transition-colors duration-150 hover:bg-surface-muted hover:text-on-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:pointer-events-none disabled:opacity-45 sm:size-9"
    >
      {children}
    </button>
  );
}

/** Header inside an open conversation: avatar, title, meta, and actions. */
export function ChatPaneHeader({
  avatar,
  title,
  subtitle,
  children,
}: {
  avatar: ReactNode;
  title: string;
  subtitle?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <div className="flex shrink-0 items-center gap-3 border-b border-outline bg-surface px-3 py-2.5 sm:px-5 sm:py-3">
      {avatar}
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-semibold leading-tight text-on-surface">
          {title}
        </p>
        {subtitle ? (
          <div className="mt-0.5 truncate text-xs leading-tight text-muted">
            {subtitle}
          </div>
        ) : null}
      </div>
      {children ? (
        <div className="flex shrink-0 items-center gap-1.5">{children}</div>
      ) : null}
    </div>
  );
}

function sameRun(a: DisplayMessage, b: DisplayMessage): boolean {
  if (a.pending || b.pending) return false;
  if (a.senderId !== b.senderId) return false;
  const aTime = toDate(a.createdAt)?.getTime();
  const bTime = toDate(b.createdAt)?.getTime();
  if (aTime === undefined || bTime === undefined) return false;
  return Math.abs(bTime - aTime) <= RUN_WINDOW_MS;
}

/**
 * Scrollable conversation area. Groups messages by local day, joins runs from
 * the same sender, and keeps the view pinned to the newest message unless the
 * reader scrolled up.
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
      className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 py-4 sm:px-6 sm:py-5"
    >
      {loading && messages.length === 0 ? (
        <div
          aria-label="Loading messages"
          className="mx-auto flex w-full max-w-3xl flex-col gap-3"
        >
          <div className="skeleton h-8 w-44 self-start rounded-2xl" />
          <div className="skeleton h-12 w-3/5 self-end rounded-2xl" />
          <div className="skeleton h-8 w-52 self-start rounded-2xl" />
          <div className="skeleton h-16 w-2/3 self-start rounded-2xl" />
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
        <div className="mx-auto flex w-full max-w-3xl flex-col">
          {dayGroups.map((group) => (
            <section
              key={group.day}
              aria-label={formatDayLabel(group.day)}
              className="pb-4 last:pb-0"
            >
              <div className="mb-3 flex items-center gap-3" aria-hidden="true">
                <span className="h-px flex-1 bg-outline/70" />
                <span className="rounded-full bg-surface-container px-2.5 py-1 text-[0.65rem] font-medium leading-none text-muted">
                  {formatDayLabel(group.day)}
                </span>
                <span className="h-px flex-1 bg-outline/70" />
              </div>
              <ul className="flex flex-col">
                {group.items.map((message, index) => {
                  const mine = message.mine;
                  const pending = message.pending === true;
                  const previous = group.items[index - 1];
                  const next = group.items[index + 1];
                  const joinedPrevious = previous
                    ? sameRun(previous, message)
                    : false;
                  const joinedNext = next ? sameRun(message, next) : false;
                  const showAvatar = !mine && !joinedPrevious;
                  const showSender = !mine && isGroup && !joinedPrevious;
                  const showTime = !joinedNext || pending;
                  return (
                    <li
                      key={message.id}
                      className={cn(
                        "flex items-end gap-2",
                        joinedPrevious ? "pt-1" : "pt-3 first:pt-0",
                        mine ? "justify-end" : "justify-start",
                      )}
                    >
                      {showAvatar ? (
                        <ChatAvatar
                          name={message.senderName}
                          size="sm"
                          className="mb-4"
                        />
                      ) : null}
                      <div
                        className={cn(
                          "flex min-w-0 max-w-[85%] flex-col sm:max-w-[72%]",
                          mine ? "items-end" : "items-start",
                        )}
                      >
                        {showSender ? (
                          <p className="mb-1 px-1 text-[0.7rem] font-semibold text-on-surface/80">
                            {message.senderName}
                          </p>
                        ) : null}
                        <div
                          className={cn(
                            "rounded-2xl px-3.5 py-2 text-sm leading-relaxed shadow-[0_1px_2px_rgb(0_0_0/0.04)]",
                            mine
                              ? "bg-primary text-on-primary"
                              : "border border-outline bg-surface text-on-surface",
                            joinedPrevious &&
                              (mine ? "rounded-tr-md" : "rounded-tl-md"),
                            !joinedNext &&
                              (mine ? "rounded-br-md" : "rounded-bl-md"),
                            pending && "opacity-70",
                          )}
                        >
                          <p className="whitespace-pre-wrap [overflow-wrap:anywhere]">
                            {message.content}
                          </p>
                        </div>
                        {showTime ? (
                          <p className="mt-1 px-1 text-[0.62rem] leading-none text-muted">
                            {pending
                              ? "Sending..."
                              : formatBubbleTime(message.createdAt)}
                          </p>
                        ) : null}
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
    <div className="shrink-0 border-t border-outline bg-surface px-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] pt-3 sm:px-6 sm:pb-4">
      <div className="mx-auto w-full max-w-3xl">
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
            "rounded-2xl border border-outline bg-surface-muted/40 p-1.5 pl-3 transition-[border-color,background-color,box-shadow] focus-within:border-primary/50 focus-within:bg-surface focus-within:shadow-[0_0_0_3px_color-mix(in_oklab,var(--primary)_12%,transparent)]",
            disabled && "opacity-70",
          )}
        >
          <label htmlFor="message-composer" className="sr-only">
            Message
          </label>
          <div className="flex items-end gap-1.5">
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
              className="min-h-10 min-w-0 flex-1 resize-none bg-transparent px-0 py-2.5 text-sm leading-relaxed text-on-surface outline-none placeholder:text-muted/70 disabled:cursor-not-allowed"
            />
            <Button
              type="submit"
              className="h-9 shrink-0 rounded-full px-3 sm:px-4"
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
          className="mt-2 flex items-center justify-between gap-3 px-1 text-[0.68rem] text-muted"
        >
          <span>
            <span className="hidden sm:inline">
              Enter to send. Shift + Enter for a new line.
            </span>
            <span className="sm:hidden">Enter sends</span>
          </span>
          {value.length > MESSAGE_MAX_CHARS - 200 ? (
            <span aria-live="polite" className="tnum">
              {value.length}/{MESSAGE_MAX_CHARS}
            </span>
          ) : null}
        </div>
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
