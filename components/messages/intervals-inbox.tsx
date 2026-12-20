"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Plus, SquarePen } from "lucide-react";
import {
  ChatAvatar,
  Composer,
  ConversationSearch,
  MessageThread,
  MessagesHeader,
  NoConversationPanel,
  formatConversationTime,
  type DisplayMessage,
} from "@/components/messages/chat-ui";
import { NewIntervalsChatDialog } from "@/components/messages/message-dialogs";
import { Button } from "@/components/ui/button";
import { InlineAlert } from "@/components/ui/inline-alert";
import { MascotBadge } from "@/components/ui/mascot";
import { ApiClientError, apiJson } from "@/lib/api-client";
import type {
  ChatMessage,
  ChatSummary,
  ChatThread,
  IntervalsOverview,
  MessageSource,
} from "@/lib/messages/types";
import { cn } from "@/lib/utils";

const INTERVALS_OVERVIEW_KEY = ["messages", "intervals", "overview"] as const;

function intervalsThreadKey(chatId: string) {
  return ["messages", "intervals", "thread", chatId] as const;
}

type PendingIntervalsMessage = DisplayMessage & { chatId: string };

function messageFromError(caught: unknown, fallback: string): string {
  return caught instanceof ApiClientError ? caught.message : fallback;
}

function chatKindLabel(kind: ChatSummary["kind"]): string {
  if (kind === "group") return "Group chat";
  if (kind === "activity") return "Activity chat";
  return "Private chat";
}

function ListSkeleton() {
  return (
    <div
      aria-label="Loading intervals.icu chats"
      aria-busy="true"
      className="mx-3 mb-3 flex min-h-0 flex-1 overflow-hidden rounded-2xl border border-outline bg-surface shadow-panel sm:mx-6 sm:mb-5"
    >
      <aside className="flex w-full flex-col border-outline md:w-[21rem] md:border-r lg:w-[23rem]">
        <div className="border-b border-outline p-4">
          <div className="skeleton h-9 w-full rounded-lg" />
        </div>
        <div className="space-y-2 p-3">
          {[0, 1, 2, 3].map((item) => (
            <div key={item} className="flex gap-3 rounded-xl p-2">
              <span className="skeleton size-10 shrink-0 rounded-full" />
              <div className="min-w-0 flex-1 space-y-2 pt-0.5">
                <span className="skeleton block h-3.5 w-2/3 rounded" />
                <span className="skeleton block h-3 w-full rounded" />
              </div>
            </div>
          ))}
        </div>
      </aside>
      <div className="hidden flex-1 md:block" />
    </div>
  );
}

export function IntervalsInbox({
  onBack,
  onSwitch,
}: {
  onBack: () => void;
  onSwitch: (source: MessageSource) => void;
}) {
  const queryClient = useQueryClient();
  const [query, setQuery] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [pendingMessages, setPendingMessages] = useState<
    PendingIntervalsMessage[]
  >([]);
  const [sendError, setSendError] = useState<string | null>(null);
  const [sentTick, setSentTick] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [listNotice, setListNotice] = useState<string | null>(null);

  const selectedRef = useRef<string | null>(null);
  const seenRequestedRef = useRef<Set<string>>(new Set());

  const overviewQuery = useQuery<IntervalsOverview, Error>({
    queryKey: INTERVALS_OVERVIEW_KEY,
    queryFn: () => apiJson<IntervalsOverview>("/api/messages/intervals"),
    staleTime: 0,
    refetchInterval: 20_000,
    refetchIntervalInBackground: false,
  });
  const overview = overviewQuery.data ?? null;

  const threadQuery = useQuery<ChatThread, Error>({
    queryKey: intervalsThreadKey(selectedId ?? "none"),
    queryFn: () =>
      apiJson<ChatThread>(
        `/api/messages/intervals/${encodeURIComponent(selectedId ?? "")}`,
      ),
    enabled: selectedId !== null,
    staleTime: 0,
    refetchInterval: 12_000,
    refetchIntervalInBackground: false,
  });

  const threadData =
    selectedId !== null &&
    threadQuery.data &&
    threadQuery.data.chat.id === selectedId
      ? threadQuery.data
      : undefined;
  const baseMessages = threadData?.messages;
  const displayMessages = useMemo<DisplayMessage[]>(() => {
    const pending = pendingMessages.filter(
      (message) => message.chatId === selectedId,
    );
    return [...(baseMessages ?? []), ...pending];
  }, [baseMessages, pendingMessages, selectedId]);

  const readOnly = overview?.demo === true;
  const demo = readOnly;
  const loadingOverview = overviewQuery.isPending && !overview;
  const overviewError =
    overviewQuery.isError && !overview
      ? messageFromError(
          overviewQuery.error,
          "Could not load intervals.icu chats. Try again.",
        )
      : null;
  const threadLoading = selectedId !== null && threadQuery.isPending;
  const threadError =
    selectedId !== null && threadQuery.isError && !baseMessages
      ? messageFromError(
          threadQuery.error,
          "Could not load this chat. Try again.",
        )
      : null;

  // Clear the unread badge once the newest incoming message is on screen.
  useEffect(() => {
    if (!selectedId || demo) return;
    const data = threadQuery.data;
    if (!data || data.chat.id !== selectedId) return;
    const last = data.messages[data.messages.length - 1];
    if (!last || last.mine) return;
    const upstreamId = last.id.split(":").pop() ?? "";
    const seenKey = `${selectedId}:${upstreamId}`;
    if (
      !/^[1-9]\d{0,18}$/.test(upstreamId) ||
      seenRequestedRef.current.has(seenKey)
    ) {
      return;
    }
    seenRequestedRef.current.add(seenKey);
    let cancelled = false;
    const chatId = selectedId;
    void apiJson<{ ok: true }>(
      `/api/messages/intervals/${encodeURIComponent(chatId)}`,
      {
        method: "PUT",
        body: JSON.stringify({ messageId: upstreamId }),
      },
    )
      .then(() => {
        if (cancelled) return;
        queryClient.setQueryData<IntervalsOverview>(
          INTERVALS_OVERVIEW_KEY,
          (previous) => {
            if (!previous) return previous;
            return {
              ...previous,
              chats: previous.chats.map((chat) =>
                chat.id === chatId ? { ...chat, unreadCount: 0 } : chat,
              ),
            };
          },
        );
      })
      .catch(() => {
        // Marking seen is best effort. Try again on the next refresh.
        seenRequestedRef.current.delete(seenKey);
      });
    return () => {
      cancelled = true;
    };
  }, [selectedId, demo, threadQuery.data, queryClient]);

  function openChat(chatId: string | null) {
    selectedRef.current = chatId;
    setSelectedId(chatId);
    setSendError(null);
  }

  async function handleRefresh() {
    if (refreshing) return;
    setRefreshing(true);
    try {
      await overviewQuery.refetch();
      if (selectedRef.current) await threadQuery.refetch();
    } finally {
      setRefreshing(false);
    }
  }

  async function handleSend(content: string): Promise<boolean> {
    const chatId = selectedId;
    if (!chatId || !overview || readOnly) return false;
    const me = overview.me;
    const pendingId = `pending-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const pendingMessage: PendingIntervalsMessage = {
      id: pendingId,
      chatId,
      senderId: me.id,
      senderName: me.name,
      content,
      createdAt: new Date().toISOString(),
      mine: true,
      type: "TEXT",
      pending: true,
    };
    setSendError(null);
    setPendingMessages((previous) => [...previous, pendingMessage]);
    setSentTick((tick) => tick + 1);

    try {
      const data = await apiJson<{
        ok: true;
        message: ChatMessage | null;
      }>(`/api/messages/intervals/${encodeURIComponent(chatId)}`, {
        method: "POST",
        body: JSON.stringify({ content }),
      });

      const key = intervalsThreadKey(chatId);
      const existing = queryClient.getQueryData<ChatThread>(key);
      const saved = data.message;
      if (saved) {
        if (existing) {
          queryClient.setQueryData<ChatThread>(key, (previous) => {
            if (!previous) return previous;
            if (previous.messages.some((message) => message.id === saved.id)) {
              return previous;
            }
            return { ...previous, messages: [...previous.messages, saved] };
          });
        } else {
          void queryClient.invalidateQueries({ queryKey: key, exact: true });
        }
      } else {
        void queryClient.invalidateQueries({ queryKey: key, exact: true });
      }
      if (selectedRef.current === chatId) void threadQuery.refetch();

      queryClient.setQueryData<IntervalsOverview>(
        INTERVALS_OVERVIEW_KEY,
        (previous) => {
          if (!previous) return previous;
          const chats = previous.chats
            .map((chat) =>
              chat.id === chatId
                ? {
                    ...chat,
                    preview: content.replace(/\s+/g, " ").slice(0, 160),
                    lastSenderName: me.name,
                    updatedAt: new Date().toISOString(),
                    unreadCount: 0,
                  }
                : chat,
            )
            .sort((a, b) =>
              (b.updatedAt ?? "").localeCompare(a.updatedAt ?? ""),
            );
          return { ...previous, chats };
        },
      );
      return true;
    } catch (caught) {
      if (selectedRef.current === chatId) {
        setSendError(
          messageFromError(caught, "Could not send the message. Try again."),
        );
      }
      return false;
    } finally {
      setPendingMessages((previous) =>
        previous.filter((message) => message.id !== pendingId),
      );
    }
  }

  async function handleChatCreated(result: {
    chat: ChatSummary | null;
    message: ChatMessage | null;
    toAthleteId: string;
  }) {
    setDialogOpen(false);
    setQuery("");
    setListNotice(null);
    const refreshed = await overviewQuery.refetch();
    const targetId =
      result.chat?.id ??
      refreshed.data?.chats.find(
        (chat) => chat.otherAthleteId === result.toAthleteId,
      )?.id ??
      null;

    if (!targetId) {
      setListNotice(
        "Your message was sent. Open the chat from the list when it appears.",
      );
      return;
    }

    const createdChat = result.chat;
    queryClient.setQueryData<IntervalsOverview>(
      INTERVALS_OVERVIEW_KEY,
      (previous) => {
        if (!previous) return previous;
        let chats = previous.chats;
        if (createdChat && !chats.some((chat) => chat.id === createdChat.id)) {
          chats = [createdChat, ...chats];
        }
        return {
          ...previous,
          chats: chats
            .map((chat) =>
              chat.id === targetId
                ? {
                    ...chat,
                    preview: result.message?.content ?? chat.preview,
                    lastSenderName:
                      result.message?.senderName ?? chat.lastSenderName,
                    updatedAt: result.message?.createdAt ?? chat.updatedAt,
                  }
                : chat,
            )
            .sort((a, b) =>
              (b.updatedAt ?? "").localeCompare(a.updatedAt ?? ""),
            ),
        };
      },
    );
    openChat(targetId);
  }

  const selectedSummary = useMemo(
    () => overview?.chats.find((chat) => chat.id === selectedId) ?? null,
    [overview, selectedId],
  );
  const activeChat = selectedSummary ?? threadData?.chat ?? null;

  const filteredChats = useMemo(() => {
    if (!overview) return [];
    const needle = query.trim().toLowerCase();
    if (!needle) return overview.chats;
    return overview.chats.filter(
      (chat) =>
        chat.name.toLowerCase().includes(needle) ||
        (chat.preview?.toLowerCase().includes(needle) ?? false) ||
        chat.members.some(
          (member) =>
            member.name.toLowerCase().includes(needle) ||
            member.id.toLowerCase().includes(needle),
        ),
    );
  }, [overview, query]);

  const hasChats = (overview?.chats.length ?? 0) > 0;
  const newChatDisabled = readOnly || !overview;

  return (
    <div className="relative mx-auto flex h-full min-h-0 w-full max-w-[1500px] flex-col">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-44 bg-[radial-gradient(70%_100%_at_20%_0%,color-mix(in_oklab,var(--data)_12%,transparent),transparent_75%)]"
      />

      <MessagesHeader
        onBack={onBack}
        source="intervals"
        onSwitch={onSwitch}
        demo={overview?.demo === true}
        refreshing={refreshing}
        onRefresh={() => void handleRefresh()}
      />

      {loadingOverview ? (
        <ListSkeleton />
      ) : overviewError && !overview ? (
        <div className="relative mx-3 mb-3 flex min-h-0 flex-1 items-center justify-center overflow-y-auto rounded-2xl border border-outline bg-surface p-6 shadow-panel sm:mx-6 sm:mb-5">
          <div className="w-full max-w-sm text-center">
            <MascotBadge size={64} className="mx-auto" />
            <h2 className="display-title mt-4 text-xl text-on-surface">
              Could not load intervals.icu chats
            </h2>
            <InlineAlert tone="error" className="mt-3 text-left">
              {overviewError}
            </InlineAlert>
            <div className="mt-4 flex flex-wrap justify-center gap-2">
              <Button
                onClick={() => void overviewQuery.refetch()}
                disabled={overviewQuery.isFetching}
              >
                {overviewQuery.isFetching ? "Trying again..." : "Try again"}
              </Button>
              <Button variant="outline" onClick={() => onSwitch("mytempo")}>
                Open Mytempo Group
              </Button>
            </div>
          </div>
        </div>
      ) : overview ? (
        <div className="relative mx-3 mb-3 flex min-h-0 flex-1 overflow-hidden rounded-2xl border border-outline bg-surface shadow-panel sm:mx-6 sm:mb-5">
          <aside
            aria-label="intervals.icu chats"
            className={cn(
              "w-full shrink-0 flex-col border-outline md:flex md:w-[21rem] md:border-r lg:w-[23rem]",
              selectedId ? "hidden md:flex" : "flex",
            )}
          >
            <div className="shrink-0 border-b border-outline p-3 sm:p-4">
              <div className="flex items-center justify-between gap-2 pb-2">
                <p className="pl-1 text-[0.68rem] font-semibold uppercase tracking-[0.14em] text-muted">
                  Conversations
                </p>
                <Button
                  variant="tonal"
                  size="sm"
                  onClick={() => setDialogOpen(true)}
                  disabled={newChatDisabled}
                  title={
                    readOnly
                      ? "Demo mode is read-only. Connect intervals.icu to start chats."
                      : undefined
                  }
                >
                  <SquarePen
                    aria-hidden="true"
                    className="size-3.5"
                    strokeWidth={1.9}
                  />
                  New chat
                </Button>
              </div>
              <ConversationSearch
                value={query}
                onChange={setQuery}
                placeholder="Search chats"
              />
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-2">
              {listNotice ? (
                <InlineAlert tone="info" className="mb-2 text-xs">
                  {listNotice}
                </InlineAlert>
              ) : null}
              {!hasChats ? (
                <div className="flex flex-col items-center px-4 py-8 text-center">
                  <MascotBadge size={48} />
                  <p className="mt-3 text-sm font-semibold text-on-surface">
                    No chats yet
                  </p>
                  <p className="mt-1 max-w-[15rem] text-xs leading-relaxed text-muted">
                    Start a private chat with someone you follow on
                    intervals.icu.
                  </p>
                  <Button
                    size="sm"
                    className="mt-3.5"
                    onClick={() => setDialogOpen(true)}
                    disabled={newChatDisabled}
                  >
                    <SquarePen
                      aria-hidden="true"
                      className="size-3.5"
                      strokeWidth={1.9}
                    />
                    New chat
                  </Button>
                </div>
              ) : filteredChats.length === 0 ? (
                <p className="px-4 py-8 text-center text-sm text-muted">
                  No chats match “{query.trim()}”.
                </p>
              ) : (
                <ul className="space-y-1">
                  {filteredChats.map((chat) => {
                    const active = chat.id === selectedId;
                    const hasUnread = chat.unreadCount > 0;
                    const preview = chat.preview
                      ? `${chat.lastSenderName ? `${chat.lastSenderName.split(" ")[0]}: ` : ""}${chat.preview}`
                      : "No messages yet";
                    return (
                      <li key={chat.id}>
                        <button
                          type="button"
                          onClick={() => openChat(chat.id)}
                          aria-current={active ? "true" : undefined}
                          className={cn(
                            "group flex w-full items-start gap-3 rounded-xl px-3 py-2.5 text-left transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-primary",
                            active ? "bg-data-soft" : "hover:bg-surface-muted/70",
                          )}
                        >
                          <ChatAvatar kind={chat.kind} name={chat.name} />
                          <span className="min-w-0 flex-1">
                            <span className="flex items-baseline justify-between gap-2">
                              <span
                                className={cn(
                                  "truncate text-sm text-on-surface",
                                  hasUnread || active
                                    ? "font-semibold"
                                    : "font-medium",
                                )}
                              >
                                {chat.name}
                              </span>
                              <span
                                className={cn(
                                  "shrink-0 text-[0.65rem]",
                                  hasUnread
                                    ? "font-semibold text-primary"
                                    : "text-muted",
                                )}
                              >
                                {formatConversationTime(chat.updatedAt)}
                              </span>
                            </span>
                            <span className="mt-0.5 flex items-center justify-between gap-2">
                              <span
                                className={cn(
                                  "truncate text-xs",
                                  hasUnread
                                    ? "font-medium text-on-surface"
                                    : "text-muted",
                                )}
                              >
                                {preview}
                              </span>
                              {hasUnread ? (
                                <span className="inline-flex h-4.5 min-w-4.5 shrink-0 items-center justify-center rounded-full bg-primary px-1.5 text-[0.62rem] font-semibold leading-none text-on-primary">
                                  {chat.unreadCount > 99
                                    ? "99+"
                                    : chat.unreadCount}
                                  <span className="sr-only"> unread</span>
                                </span>
                              ) : null}
                            </span>
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </aside>

          <section
            aria-label={
              activeChat ? `Chat: ${activeChat.name}` : "intervals.icu chat"
            }
            className={cn(
              "min-w-0 flex-1 flex-col",
              selectedId ? "flex" : "hidden md:flex",
            )}
          >
            {selectedId ? (
              <>
                <div className="flex shrink-0 items-center gap-2.5 border-b border-outline px-3 py-2.5 sm:px-4">
                  <button
                    type="button"
                    onClick={() => openChat(null)}
                    aria-label="Back to chats"
                    className="grid size-9 shrink-0 place-items-center rounded-lg text-muted transition-colors hover:bg-surface-muted hover:text-on-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary md:hidden"
                  >
                    <ArrowLeft
                      aria-hidden="true"
                      className="size-4"
                      strokeWidth={1.9}
                    />
                  </button>
                  <ChatAvatar
                    kind={activeChat?.kind ?? "private"}
                    name={activeChat?.name ?? "Chat"}
                  />
                  <div className="min-w-0 flex-1">
                    <h2 className="truncate text-sm font-semibold text-on-surface">
                      {activeChat?.name ?? "Chat"}
                    </h2>
                    <p className="truncate text-xs text-muted">
                      {activeChat
                        ? chatKindLabel(activeChat.kind)
                        : "Loading conversation..."}
                    </p>
                  </div>
                  {activeChat?.kind === "private" &&
                  activeChat.otherAthleteId ? (
                    <span className="hidden rounded-full border border-outline bg-surface-muted/60 px-2.5 py-1 font-mono text-[0.65rem] text-muted sm:inline">
                      {activeChat.otherAthleteId}
                    </span>
                  ) : null}
                </div>

                <MessageThread
                  threadKey={selectedId}
                  messages={displayMessages}
                  loading={threadLoading}
                  error={threadError}
                  onRetry={() => void threadQuery.refetch()}
                  isGroup={activeChat?.kind === "group"}
                  scrollToBottomSignal={sentTick}
                  empty={
                    <div className="max-w-xs text-center">
                      <MascotBadge size={52} className="mx-auto" />
                      <p className="mt-3 text-sm font-semibold text-on-surface">
                        No messages yet
                      </p>
                      <p className="mt-1 text-xs leading-relaxed text-muted">
                        Write the first message to start the conversation.
                      </p>
                    </div>
                  }
                />

                <Composer
                  disabled={readOnly}
                  disabledNote={
                    readOnly
                      ? "Demo mode is read-only. Connect intervals.icu to send messages from your own account."
                      : undefined
                  }
                  placeholder={
                    activeChat
                      ? `Message ${activeChat.name}`
                      : "Write a message"
                  }
                  onSend={handleSend}
                  error={sendError}
                  onClearError={() => setSendError(null)}
                />
              </>
            ) : (
              <NoConversationPanel
                mascot={<MascotBadge size={64} />}
                title={hasChats ? "Pick a conversation" : "Start a chat"}
                body={
                  hasChats
                    ? "Choose a chat on the left to read messages and reply. Private, group, and activity chats all show up here."
                    : "Start a private chat with someone you follow on intervals.icu, or enter their athlete ID."
                }
                action={
                  <Button
                    onClick={() => setDialogOpen(true)}
                    disabled={newChatDisabled}
                  >
                    <Plus
                      aria-hidden="true"
                      className="size-4"
                      strokeWidth={2}
                    />
                    New chat
                  </Button>
                }
              />
            )}
          </section>
        </div>
      ) : null}

      {dialogOpen && overview ? (
        <NewIntervalsChatDialog
          people={overview.people}
          onClose={() => setDialogOpen(false)}
          onCreated={(result) => void handleChatCreated(result)}
        />
      ) : null}
    </div>
  );
}
