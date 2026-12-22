"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Plus,
  RefreshCw,
  Settings2,
  UserPlus,
  UserRound,
  UsersRound,
} from "lucide-react";
import {
  ChatAvatar,
  Composer,
  ConversationSearch,
  MessageThread,
  MessagesTopBar,
  NoConversationPanel,
  formatConversationTime,
  type DisplayMessage,
} from "@/components/messages/chat-ui";
import {
  AddMemberDialog,
  GroupSettingsDialog,
  NewGroupDialog,
} from "@/components/messages/message-dialogs";
import { Button } from "@/components/ui/button";
import { InlineAlert } from "@/components/ui/inline-alert";
import { MascotBadge } from "@/components/ui/mascot";
import { ApiClientError, apiJson } from "@/lib/api-client";
import type {
  ChatMember,
  ChatMessage,
  ChatSummary,
  DirectContact,
  MessageSource,
  MyTempoOverview,
} from "@/lib/messages/types";
import { cn } from "@/lib/utils";

const MYTEMPO_OVERVIEW_KEY = ["messages", "mytempo", "overview"] as const;

/** A group chat or a direct chat with a coach or athlete. */
type ChatSelection = { kind: "group" | "contact"; id: string } | null;

function mytempoThreadKey(selection: ChatSelection) {
  return [
    "messages",
    "mytempo",
    "thread",
    selection?.kind ?? "none",
    selection?.id ?? "",
  ] as const;
}

function selectionKey(selection: ChatSelection): string {
  return selection ? `${selection.kind}:${selection.id}` : "";
}

type PendingMyTempoMessage = DisplayMessage & { threadKey: string };
type MyTempoThread = { source: "mytempo"; messages: ChatMessage[] };

function contactPreview(contact: DirectContact): string {
  if (!contact.preview) return "No messages yet";
  return `${contact.lastSenderName ? `${contact.lastSenderName.split(" ")[0]}: ` : ""}${contact.preview}`;
}

/** Keep the newest messages cached for an open thread. */
const THREAD_CACHE_LIMIT = 200;

/** Add polled messages to the thread, replacing duplicates and keeping order. */
function mergeThreadMessages(
  existing: readonly ChatMessage[],
  incoming: readonly ChatMessage[],
): ChatMessage[] {
  const byId = new Map<string, ChatMessage>();
  for (const message of existing) byId.set(message.id, message);
  for (const message of incoming) byId.set(message.id, message);
  return [...byId.values()]
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
    .slice(-THREAD_CACHE_LIMIT);
}

function messageFromError(caught: unknown, fallback: string): string {
  return caught instanceof ApiClientError ? caught.message : fallback;
}

function memberLine(members: readonly ChatMember[], meId: string): string {
  const names = members.map((member) =>
    member.id === meId ? "You" : member.name,
  );
  if (names.length === 0) return "Group chat";
  if (names.length <= 3) return names.join(", ");
  return `${names.slice(0, 3).join(", ")} +${names.length - 3}`;
}

function SetupState({
  onSwitch,
  onRefresh,
  refreshing,
  intervalsConnected,
}: {
  onSwitch: (source: MessageSource) => void;
  onRefresh: () => void;
  refreshing: boolean;
  intervalsConnected: boolean;
}) {
  const steps = [
    <>Create a Supabase project, or open one you already use for chat.</>,
    <>
      Run{" "}
      <code className="rounded bg-surface-container px-1.5 py-0.5 font-mono text-[0.72rem] text-on-surface">
        supabase/migrations/20261220000000_mytempo_chat.sql
      </code>{" "}
      in the SQL editor.
    </>,
    <>
      Add{" "}
      <code className="rounded bg-surface-container px-1.5 py-0.5 font-mono text-[0.72rem] text-on-surface">
        SUPABASE_URL
      </code>{" "}
      and{" "}
      <code className="rounded bg-surface-container px-1.5 py-0.5 font-mono text-[0.72rem] text-on-surface">
        SUPABASE_SERVICE_ROLE_KEY
      </code>{" "}
      to this deployment. Keep the key on the server.
    </>,
  ];

  return (
    <div className="relative mx-3 mb-3 min-h-0 flex-1 overflow-y-auto rounded-2xl border border-outline bg-surface shadow-panel sm:mx-6 sm:mb-5">
      <div className="mx-auto flex max-w-xl flex-col items-center px-5 py-8 text-center sm:px-8 sm:py-10">
        <MascotBadge pose="plan" size={72} />
        <p className="mt-4 text-[0.68rem] font-semibold uppercase tracking-[0.14em] text-muted">
          Zone2 Group
        </p>
        <h2 className="display-title mt-1 text-2xl text-on-surface">
          Group chat needs a small database
        </h2>
        <p className="mt-2 max-w-md text-sm leading-relaxed text-muted">
          Zone2 Group keeps group chats on the server so every member sees the
          same messages. Add shared chat storage once, then create groups and
          talk with your crew.
        </p>
        <ol className="mt-5 w-full space-y-2.5 text-left">
          {steps.map((step, index) => (
            <li
              key={index}
              className="flex items-start gap-3 rounded-xl border border-outline bg-surface-muted/40 px-3.5 py-2.5 text-sm leading-relaxed text-on-surface"
            >
              <span className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-full bg-primary-container text-[0.68rem] font-semibold text-on-primary-container">
                {index + 1}
              </span>
              <span className="min-w-0">{step}</span>
            </li>
          ))}
        </ol>
        <InlineAlert tone="info" className="mt-4 w-full text-left text-xs">
          {intervalsConnected
            ? "The intervals.icu chat tab works now with your connected account. Zone2 Group turns on after these steps."
            : "Zone2 Group turns on after these steps."}
        </InlineAlert>
        <div className="mt-5 flex flex-wrap justify-center gap-2">
          {intervalsConnected ? (
            <Button onClick={() => onSwitch("intervals")}>
              Open intervals.icu chat
            </Button>
          ) : null}
          <Button variant="outline" onClick={onRefresh} disabled={refreshing}>
            <RefreshCw
              aria-hidden="true"
              className={cn(
                "size-4",
                refreshing && "animate-spin motion-reduce:animate-none",
              )}
              strokeWidth={1.8}
            />
            Check again
          </Button>
        </div>
      </div>
    </div>
  );
}

function ListSkeleton() {
  return (
    <div
      aria-label="Loading Zone2 Group chats"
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
              <span className="skeleton size-10 shrink-0 rounded-xl" />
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

export function MyTempoInbox({
  onBack,
  onSwitch,
  intervalsConnected = true,
  initialContact = null,
  showRootBack = true,
}: {
  onBack: () => void;
  onSwitch: (source: MessageSource) => void;
  intervalsConnected?: boolean;
  /** Public ID of a coach or athlete to open on mount. */
  initialContact?: string | null;
  /** False when Zone2 Group is the only source, so there is no screen behind it. */
  showRootBack?: boolean;
}) {
  const queryClient = useQueryClient();
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<ChatSelection>(() =>
    initialContact ? { kind: "contact", id: initialContact } : null,
  );
  const [pendingMessages, setPendingMessages] = useState<
    PendingMyTempoMessage[]
  >([]);
  const [sendError, setSendError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [sentTick, setSentTick] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const [dialog, setDialog] = useState<
    "new-group" | "add-member" | "group-settings" | null
  >(null);
  const selectedRef = useRef<ChatSelection>(
    initialContact ? { kind: "contact", id: initialContact } : null,
  );
  const activeKey = selectionKey(selected);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(null), 5_000);
    return () => window.clearTimeout(timer);
  }, [notice]);

  const overviewQuery = useQuery<MyTempoOverview, Error>({
    queryKey: MYTEMPO_OVERVIEW_KEY,
    queryFn: () => apiJson<MyTempoOverview>("/api/messages/mytempo"),
    staleTime: 0,
    refetchInterval: 20_000,
    refetchIntervalInBackground: false,
  });
  const overview = overviewQuery.data ?? null;

  const threadQuery = useQuery<MyTempoThread, Error>({
    queryKey: mytempoThreadKey(selected),
    queryFn: async () => {
      const target = selected;
      if (!target) throw new Error("Choose a conversation.");
      if (target.kind === "contact") {
        return apiJson<MyTempoThread>(
          `/api/messages/mytempo?contact=${encodeURIComponent(target.id)}`,
        );
      }
      const key = mytempoThreadKey(target);
      const previous = queryClient.getQueryData<MyTempoThread>(key);
      const latest = previous?.messages.at(-1)?.createdAt;
      // Polls ask only for messages at or after the newest one on screen, so
      // an idle thread returns an empty list instead of 100 messages again.
      const after = latest ? `&after=${encodeURIComponent(latest)}` : "";
      const data = await apiJson<MyTempoThread>(
        `/api/messages/mytempo?groupId=${encodeURIComponent(target.id)}${after}`,
      );
      if (!previous || !latest) return data;
      return {
        ...data,
        messages: mergeThreadMessages(previous.messages, data.messages),
      };
    },
    enabled: selected !== null,
    staleTime: 0,
    refetchInterval: 12_000,
    refetchIntervalInBackground: false,
  });

  const baseMessages = threadQuery.data?.messages;
  const displayMessages = useMemo<DisplayMessage[]>(() => {
    const pending = pendingMessages.filter(
      (message) => message.threadKey === activeKey,
    );
    return [...(baseMessages ?? []), ...pending];
  }, [activeKey, baseMessages, pendingMessages]);

  const readOnly = overview?.demo === true;
  const loadingOverview = overviewQuery.isPending && !overview;
  const overviewError =
    overviewQuery.isError && !overview
      ? messageFromError(
          overviewQuery.error,
          "Could not load Zone2 Group chats. Try again.",
        )
      : null;
  const threadLoading = selected !== null && threadQuery.isPending;
  const threadError =
    selected !== null && threadQuery.isError && !baseMessages
      ? messageFromError(
          threadQuery.error,
          "Could not load messages. Try again.",
        )
      : null;

  function openChat(next: ChatSelection) {
    selectedRef.current = next;
    setSelected(next);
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
    const target = selected;
    if (!target || !overview || readOnly) return false;
    const me = overview.me;
    const threadKey = selectionKey(target);
    const pendingId = `pending-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const pendingMessage: PendingMyTempoMessage = {
      id: pendingId,
      threadKey,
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
      const data = await apiJson<{ ok: true; message: ChatMessage }>(
        "/api/messages/mytempo",
        {
          method: "POST",
          body: JSON.stringify(
            target.kind === "contact"
              ? { action: "send_direct", to: target.id, content }
              : { action: "send", groupId: target.id, content },
          ),
        },
      );
      const existing = queryClient.getQueryData<MyTempoThread>(
        mytempoThreadKey(target),
      );
      if (existing) {
        queryClient.setQueryData<MyTempoThread>(
          mytempoThreadKey(target),
          (previous) => {
            if (!previous) return previous;
            if (
              previous.messages.some((message) => message.id === data.message.id)
            ) {
              return previous;
            }
            return {
              ...previous,
              messages: [...previous.messages, data.message],
            };
          },
        );
      } else {
        void queryClient.invalidateQueries({
          queryKey: mytempoThreadKey(target),
          exact: true,
        });
      }
      const active = selectedRef.current;
      if (active && active.kind === target.kind && active.id === target.id) {
        void threadQuery.refetch();
      }

      const preview = content.replace(/\s+/g, " ").slice(0, 160);
      queryClient.setQueryData<MyTempoOverview>(
        MYTEMPO_OVERVIEW_KEY,
        (previous) => {
          if (!previous) return previous;
          if (target.kind === "contact") {
            const contacts = previous.contacts
              .map((contact) =>
                contact.id === target.id
                  ? {
                      ...contact,
                      preview,
                      lastSenderName: me.name,
                      updatedAt: data.message.createdAt,
                    }
                  : contact,
              )
              .sort((a, b) =>
                (b.updatedAt ?? "").localeCompare(a.updatedAt ?? ""),
              );
            return { ...previous, contacts };
          }
          const groups = previous.groups
            .map((group) =>
              group.id === target.id
                ? {
                    ...group,
                    preview,
                    lastSenderName: me.name,
                    updatedAt: data.message.createdAt,
                  }
                : group,
            )
            .sort((a, b) =>
              (b.updatedAt ?? "").localeCompare(a.updatedAt ?? ""),
            );
          return { ...previous, groups };
        },
      );
      return true;
    } catch (caught) {
      const active = selectedRef.current;
      if (active && active.kind === target.kind && active.id === target.id) {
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

  function handleGroupCreated(group: ChatSummary) {
    setDialog(null);
    setQuery("");
    queryClient.setQueryData<MyTempoOverview>(
      MYTEMPO_OVERVIEW_KEY,
      (previous) => {
        if (!previous) return previous;
        const exists = previous.groups.some((item) => item.id === group.id);
        return {
          ...previous,
          groups: exists
            ? previous.groups.map((item) =>
                item.id === group.id ? group : item,
              )
            : [group, ...previous.groups],
        };
      },
    );
    openChat({ kind: "group", id: group.id });
  }

  function handleMemberAdded(member: ChatMember) {
    const groupId = selected?.kind === "group" ? selected.id : null;
    setDialog(null);
    if (!groupId) return;
    queryClient.setQueryData<MyTempoOverview>(
      MYTEMPO_OVERVIEW_KEY,
      (previous) => {
        if (!previous) return previous;
        return {
          ...previous,
          groups: previous.groups.map((group) =>
            group.id === groupId &&
            !group.members.some((item) => item.id === member.id)
              ? { ...group, members: [...group.members, member] }
              : group,
          ),
        };
      },
    );
  }

  function handleGroupRenamed(group: ChatSummary) {
    setDialog(null);
    setNotice(`Group renamed to “${group.name}”.`);
    queryClient.setQueryData<MyTempoOverview>(
      MYTEMPO_OVERVIEW_KEY,
      (previous) => {
        if (!previous) return previous;
        return {
          ...previous,
          groups: previous.groups.map((item) =>
            item.id === group.id ? { ...item, ...group } : item,
          ),
        };
      },
    );
  }

  function handleGroupDeleted(group: ChatSummary) {
    setDialog(null);
    setNotice(`Deleted “${group.name}”.`);
    queryClient.removeQueries({
      queryKey: mytempoThreadKey({ kind: "group", id: group.id }),
      exact: true,
    });
    queryClient.setQueryData<MyTempoOverview>(
      MYTEMPO_OVERVIEW_KEY,
      (previous) => {
        if (!previous) return previous;
        return {
          ...previous,
          groups: previous.groups.filter((item) => item.id !== group.id),
        };
      },
    );
    if (
      selectedRef.current?.kind === "group" &&
      selectedRef.current.id === group.id
    ) {
      openChat(null);
    }
  }

  const selectedGroup = useMemo(
    () =>
      selected?.kind === "group"
        ? (overview?.groups.find((group) => group.id === selected.id) ?? null)
        : null,
    [overview, selected],
  );
  const selectedContact = useMemo(
    () =>
      selected?.kind === "contact"
        ? (overview?.contacts.find((contact) => contact.id === selected.id) ??
          null)
        : null,
    [overview, selected],
  );
  const selectedTitle =
    selectedGroup?.name ??
    selectedContact?.name ??
    (selected?.kind === "contact" ? "Direct message" : "Group chat");

  const filteredContacts = useMemo(() => {
    if (!overview) return [];
    const needle = query.trim().toLowerCase();
    if (!needle) return overview.contacts;
    return overview.contacts.filter(
      (contact) =>
        contact.name.toLowerCase().includes(needle) ||
        contact.id.toLowerCase().includes(needle) ||
        (contact.preview?.toLowerCase().includes(needle) ?? false),
    );
  }, [overview, query]);

  const selectedIsCreator = Boolean(
    overview &&
      selectedGroup &&
      selectedGroup.createdBy !== null &&
      selectedGroup.createdBy === overview.me.id,
  );

  const filteredGroups = useMemo(() => {
    if (!overview) return [];
    const needle = query.trim().toLowerCase();
    if (!needle) return overview.groups;
    return overview.groups.filter(
      (group) =>
        group.name.toLowerCase().includes(needle) ||
        (group.preview?.toLowerCase().includes(needle) ?? false) ||
        group.members.some(
          (member) =>
            member.name.toLowerCase().includes(needle) ||
            member.id.toLowerCase().includes(needle),
        ),
    );
  }, [overview, query]);

  const hasGroups = (overview?.groups.length ?? 0) > 0;
  const hasContacts = (overview?.contacts.length ?? 0) > 0;
  const hasConversations = hasGroups || hasContacts;
  const newGroupDisabled = readOnly || !overview;

  return (
    <div className="relative mx-auto flex h-full min-h-0 w-full max-w-[1500px] flex-col">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-44 bg-[radial-gradient(70%_100%_at_20%_0%,color-mix(in_oklab,var(--primary)_12%,transparent),transparent_75%)]"
      />

      <MessagesTopBar
        onBack={() => {
          if (selected) openChat(null);
          else onBack();
        }}
        hideBack={!selected && !showRootBack}
        backLabel={
          selected ? "Back to messages" : "Back to messaging options"
        }
        title={selected ? selectedTitle : "Messages"}
        subtitle={
          selected
            ? readOnly
              ? "Sample data, read only"
              : selectedContact
                ? selectedContact.role === "coach"
                  ? "Your coach"
                  : "Your athlete"
                : undefined
            : `Zone2 Group chats${readOnly ? " · Sample data, read only" : ""}`
        }
        source="mytempo"
        onSwitch={onSwitch}
        showIntervalsSwitch={intervalsConnected}
        refreshing={refreshing}
        onRefresh={() => void handleRefresh()}
        onNewChat={() => setDialog("new-group")}
        newChatLabel="New group"
        newChatDisabled={newGroupDisabled}
        newChatTitle={
          readOnly
            ? "Demo mode is read-only. Create a zone2 account to create groups."
            : undefined
        }
      />

      {notice ? (
        <div className="relative mx-3 mb-2 sm:mx-6">
          <InlineAlert tone="success" role="status" className="text-xs">
            {notice}
          </InlineAlert>
        </div>
      ) : null}

      {loadingOverview ? (
        <ListSkeleton />
      ) : overviewError && !overview ? (
        <div className="relative mx-3 mb-3 flex min-h-0 flex-1 items-center justify-center overflow-y-auto rounded-2xl border border-outline bg-surface p-6 shadow-panel sm:mx-6 sm:mb-5">
          <div className="w-full max-w-sm text-center">
            <MascotBadge pose="oops" size={64} className="mx-auto" />
            <h2 className="display-title mt-4 text-xl text-on-surface">
              Could not load Zone2 Group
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
              {intervalsConnected ? (
                <Button variant="outline" onClick={() => onSwitch("intervals")}>
                  Open intervals.icu
                </Button>
              ) : null}
            </div>
          </div>
        </div>
      ) : overview && !overview.configured && !overview.demo ? (
        <SetupState
          onSwitch={onSwitch}
          onRefresh={() => void handleRefresh()}
          refreshing={refreshing}
          intervalsConnected={intervalsConnected}
        />
      ) : overview ? (
        <div className="relative mx-3 mb-3 flex min-h-0 flex-1 overflow-hidden rounded-2xl border border-outline bg-surface shadow-panel sm:mx-6 sm:mb-5">
          <aside
            aria-label="Zone2 conversations"
            className={cn(
              "w-full shrink-0 flex-col border-outline md:flex md:w-[21rem] md:border-r lg:w-[23rem]",
              selected ? "hidden md:flex" : "flex",
            )}
          >
            <div className="shrink-0 border-b border-outline p-3 sm:p-4">
              <div className="flex items-center justify-between gap-2 pb-2">
                <p className="pl-1 text-[0.68rem] font-semibold uppercase tracking-[0.14em] text-muted">
                  Chats
                </p>
                <Button
                  variant="tonal"
                  size="sm"
                  onClick={() => setDialog("new-group")}
                  disabled={newGroupDisabled}
                  title={
                    readOnly
                      ? "Demo mode is read-only. Create a zone2 account to create groups."
                      : undefined
                  }
                >
                  <Plus
                    aria-hidden="true"
                    className="size-4"
                    strokeWidth={2}
                  />
                  New group
                </Button>
              </div>
              <ConversationSearch
                value={query}
                onChange={setQuery}
                placeholder="Search chats"
              />
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-2">
              {hasContacts && filteredContacts.length > 0 ? (
                <section aria-label="Coaches and athletes" className="mb-2">
                  <p className="px-2 pb-1.5 pt-1 text-[0.68rem] font-semibold uppercase tracking-[0.14em] text-muted">
                    Contacts
                  </p>
                  <ul className="space-y-1">
                    {filteredContacts.map((contact) => {
                      const active =
                        selected?.kind === "contact" &&
                        contact.id === selected.id;
                      return (
                        <li key={`contact-${contact.id}`}>
                          <button
                            type="button"
                            onClick={() =>
                              openChat({ kind: "contact", id: contact.id })
                            }
                            aria-current={active ? "true" : undefined}
                            className={cn(
                              "group flex w-full items-start gap-3 rounded-xl px-3 py-2.5 text-left transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-primary",
                              active
                                ? "bg-primary-container/60"
                                : "hover:bg-surface-muted/70",
                            )}
                          >
                            <ChatAvatar kind="private" name={contact.name} />
                            <span className="min-w-0 flex-1">
                              <span className="flex items-baseline justify-between gap-2">
                                <span
                                  className={cn(
                                    "truncate text-sm font-semibold",
                                    active
                                      ? "text-on-primary-container"
                                      : "text-on-surface",
                                  )}
                                >
                                  {contact.name}
                                </span>
                                <span className="shrink-0 text-[0.65rem] text-muted">
                                  {formatConversationTime(contact.updatedAt)}
                                </span>
                              </span>
                              <span className="mt-0.5 block truncate text-xs text-muted">
                                {contactPreview(contact)}
                              </span>
                              <span className="mt-1.5 flex items-center gap-1 text-[0.65rem] text-muted">
                                <UserRound
                                  aria-hidden="true"
                                  className="size-3"
                                  strokeWidth={1.8}
                                />
                                {contact.role === "coach" ? "Coach" : "Athlete"}
                              </span>
                            </span>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </section>
              ) : null}
              {hasGroups ? (
                <p className="px-2 pb-1.5 pt-1 text-[0.68rem] font-semibold uppercase tracking-[0.14em] text-muted">
                  Groups
                </p>
              ) : null}
              {!hasGroups && !hasContacts ? (
                <div className="flex flex-col items-center px-4 py-8 text-center">
                  <MascotBadge pose="search" size={48} />
                  <p className="mt-3 text-sm font-semibold text-on-surface">
                    No groups yet
                  </p>
                  <p className="mt-1 max-w-[15rem] text-xs leading-relaxed text-muted">
                    Create a group for your run crew, a race, or a training
                    plan.
                  </p>
                  <Button
                    size="sm"
                    className="mt-3.5"
                    onClick={() => setDialog("new-group")}
                    disabled={newGroupDisabled}
                  >
                    <Plus
                      aria-hidden="true"
                      className="size-4"
                      strokeWidth={2}
                    />
                    New group
                  </Button>
                </div>
              ) : filteredGroups.length === 0 && filteredContacts.length === 0 ? (
                <p className="px-4 py-8 text-center text-sm text-muted">
                  No chats match “{query.trim()}”.
                </p>
              ) : filteredGroups.length > 0 ? (
                <ul className="space-y-1">
                  {filteredGroups.map((group) => {
                    const active =
                      selected?.kind === "group" && group.id === selected.id;
                    const preview = group.preview
                      ? `${group.lastSenderName ? `${group.lastSenderName.split(" ")[0]}: ` : ""}${group.preview}`
                      : "No messages yet";
                    const countLabel = `${group.members.length} ${
                      group.members.length === 1 ? "member" : "members"
                    }`;
                    return (
                      <li key={group.id}>
                        <button
                          type="button"
                          onClick={() =>
                            openChat({ kind: "group", id: group.id })
                          }
                          aria-current={active ? "true" : undefined}
                          className={cn(
                            "group flex w-full items-start gap-3 rounded-xl px-3 py-2.5 text-left transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-primary",
                            active
                              ? "bg-primary-container/60"
                              : "hover:bg-surface-muted/70",
                          )}
                        >
                          <ChatAvatar kind="group" name={group.name} />
                          <span className="min-w-0 flex-1">
                            <span className="flex items-baseline justify-between gap-2">
                              <span
                                className={cn(
                                  "truncate text-sm font-semibold",
                                  active
                                    ? "text-on-primary-container"
                                    : "text-on-surface",
                                )}
                              >
                                {group.name}
                              </span>
                              <span className="shrink-0 text-[0.65rem] text-muted">
                                {formatConversationTime(group.updatedAt)}
                              </span>
                            </span>
                            <span className="mt-0.5 block truncate text-xs text-muted">
                              {preview}
                            </span>
                            <span className="mt-1.5 flex items-center gap-1 text-[0.65rem] text-muted">
                              <UsersRound
                                aria-hidden="true"
                                className="size-3"
                                strokeWidth={1.8}
                              />
                              {countLabel}
                            </span>
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              ) : null}
            </div>
          </aside>

          <section
            aria-label={selected ? `Chat: ${selectedTitle}` : "Conversation"}
            className={cn(
              "min-w-0 flex-1 flex-col",
              selected ? "flex" : "hidden md:flex",
            )}
          >
            {selected ? (
              <>
                <div className="flex shrink-0 items-center gap-2.5 border-b border-outline px-3 py-2 sm:px-4">
                  <ChatAvatar
                    kind={selected.kind === "group" ? "group" : "private"}
                    name={selectedTitle}
                  />
                  {selected.kind === "group" && selectedGroup ? (
                    <>
                      <p className="min-w-0 flex-1 truncate text-xs text-muted">
                        {memberLine(selectedGroup.members, overview.me.id)}
                      </p>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setDialog("add-member")}
                        disabled={readOnly}
                        title={
                          readOnly
                            ? "Demo mode is read-only. Create a zone2 account to add members."
                            : undefined
                        }
                        aria-label="Add member"
                      >
                        <UserPlus
                          aria-hidden="true"
                          className="size-3.5"
                          strokeWidth={1.8}
                        />
                        <span className="hidden sm:inline">Add member</span>
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setDialog("group-settings")}
                        disabled={readOnly || !selectedIsCreator}
                        title={
                          readOnly
                            ? "Demo mode is read-only. Group settings are off."
                            : selectedIsCreator
                              ? "Group settings"
                              : "Only the group creator can rename or delete this group."
                        }
                        aria-label="Group settings"
                      >
                        <Settings2
                          aria-hidden="true"
                          className="size-3.5"
                          strokeWidth={1.8}
                        />
                        <span className="hidden sm:inline">Settings</span>
                      </Button>
                    </>
                  ) : (
                    <p className="min-w-0 flex-1 truncate text-xs text-muted">
                      {selectedContact?.role === "coach"
                        ? "Your coach"
                        : selectedContact?.role === "athlete"
                          ? "Your athlete"
                          : "Direct message"}
                      {" · "}
                      {selected.id}
                    </p>
                  )}
                </div>

                <MessageThread
                  threadKey={activeKey}
                  messages={displayMessages}
                  loading={threadLoading}
                  error={threadError}
                  onRetry={() => void threadQuery.refetch()}
                  isGroup={selected.kind === "group"}
                  scrollToBottomSignal={sentTick}
                  empty={
                    <div className="max-w-xs text-center">
                      <MascotBadge pose="wave" size={52} className="mx-auto" />
                      <p className="mt-3 text-sm font-semibold text-on-surface">
                        No messages yet
                      </p>
                      <p className="mt-1 text-xs leading-relaxed text-muted">
                        {selected.kind === "contact"
                          ? "Say hello. Only you and this contact can read this chat."
                          : "Say hello or share the plan for the next session."}
                      </p>
                    </div>
                  }
                />

                <Composer
                  disabled={readOnly}
                  disabledNote={
                    readOnly
                      ? "Demo mode is read-only. Create a zone2 account to send messages from your own account."
                      : undefined
                  }
                  placeholder={`Message ${selectedTitle}`}
                  onSend={handleSend}
                  error={sendError}
                  onClearError={() => setSendError(null)}
                />
              </>
            ) : (
              <NoConversationPanel
                mascot={<MascotBadge pose="rest" size={64} />}
                title={
                  hasConversations ? "Pick a conversation" : "Start a group chat"
                }
                body={
                  hasGroups
                    ? "Choose a group or contact on the left to read messages and reply."
                    : hasContacts
                      ? "Choose a coach or athlete on the left to read messages and reply, or start a group for your crew."
                      : "Create a group for your crew, add people by public ID or name, and keep the plan in one place."
                }
                action={
                  <Button
                    onClick={() => setDialog("new-group")}
                    disabled={newGroupDisabled}
                  >
                    <Plus
                      aria-hidden="true"
                      className="size-4"
                      strokeWidth={2}
                    />
                    New group
                  </Button>
                }
              />
            )}
          </section>
        </div>
      ) : null}

      {dialog === "new-group" && overview ? (
        <NewGroupDialog
          me={{ id: overview.me.id, name: overview.me.name }}
          people={overview.people}
          onClose={() => setDialog(null)}
          onCreated={handleGroupCreated}
        />
      ) : null}

      {dialog === "add-member" && overview && selectedGroup ? (
        <AddMemberDialog
          groupId={selectedGroup.id}
          groupName={selectedGroup.name}
          meId={overview.me.id}
          existingIds={selectedGroup.members.map((member) => member.id)}
          people={overview.people}
          onClose={() => setDialog(null)}
          onAdded={handleMemberAdded}
        />
      ) : null}

      {dialog === "group-settings" && overview && selectedGroup ? (
        <GroupSettingsDialog
          group={selectedGroup}
          meId={overview.me.id}
          readOnly={readOnly}
          onClose={() => setDialog(null)}
          onRenamed={handleGroupRenamed}
          onDeleted={handleGroupDeleted}
        />
      ) : null}
    </div>
  );
}
