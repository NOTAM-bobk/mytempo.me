"use client";

import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import {
  Check,
  LoaderCircle,
  MessageSquarePlus,
  Search,
  Trash2,
  UserPlus,
  UsersRound,
  X,
} from "lucide-react";
import { ChatAvatar } from "@/components/messages/chat-ui";
import { Button } from "@/components/ui/button";
import { InlineAlert } from "@/components/ui/inline-alert";
import { inputClassName } from "@/components/ui/secret-input";
import { ApiClientError, apiJson } from "@/lib/api-client";
import {
  GROUP_MEMBER_LIMIT,
  GROUP_NAME_MAX_CHARS,
  MESSAGE_MAX_CHARS,
  athleteRefSchema,
  groupNameSchema,
} from "@/lib/messages/rules";
import type {
  ChatMember,
  ChatMessage,
  ChatSummary,
  MessagePerson,
} from "@/lib/messages/types";
import { cn } from "@/lib/utils";

function ModalDialog({
  eyebrow,
  title,
  onClose,
  children,
}: {
  eyebrow: string;
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (!dialog.open) dialog.showModal();
    const previousOverflow = document.documentElement.style.overflow;
    document.documentElement.style.overflow = "hidden";
    return () => {
      if (dialog.open) dialog.close();
      document.documentElement.style.overflow = previousOverflow;
    };
  }, []);

  return (
    <dialog
      ref={dialogRef}
      className="sheet-dialog"
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="pointer-events-none flex h-full w-full items-end justify-center sm:items-center sm:p-6">
        <div className="sheet-panel pointer-events-auto flex max-h-[90dvh] w-full max-w-[520px] flex-col overflow-hidden rounded-t-2xl border border-outline bg-surface text-on-surface shadow-panel sm:max-h-[85dvh] sm:rounded-xl">
          <div className="flex items-start justify-between gap-4 border-b border-outline px-5 pb-4 pt-5 sm:px-6">
            <div className="min-w-0">
              <p className="text-[0.68rem] font-semibold uppercase tracking-[0.14em] text-muted">
                {eyebrow}
              </p>
              <h2
                id={titleId}
                className="display-title mt-0.5 text-[1.35rem] text-on-surface"
              >
                {title}
              </h2>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close dialog"
              className="grid size-9 shrink-0 place-items-center rounded-xl border border-outline-strong bg-surface text-muted transition-colors hover:bg-surface-muted hover:text-on-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              <X aria-hidden="true" className="size-4" strokeWidth={1.9} />
            </button>
          </div>
          {children}
        </div>
      </div>
    </dialog>
  );
}

function PersonList({
  people,
  selectedIds,
  onPick,
  emptyText,
}: {
  people: readonly MessagePerson[];
  selectedIds: ReadonlySet<string>;
  onPick: (person: MessagePerson) => void;
  emptyText: string;
}) {
  if (people.length === 0) {
    return (
      <p className="rounded-xl border border-dashed border-outline bg-surface-muted/40 px-3.5 py-4 text-center text-xs leading-relaxed text-muted">
        {emptyText}
      </p>
    );
  }

  return (
    <ul className="mt-2 max-h-56 space-y-1 overflow-y-auto overscroll-contain rounded-xl border border-outline bg-surface-muted/30 p-1.5">
      {people.map((person) => {
        const selected = selectedIds.has(person.id);
        return (
          <li key={person.id}>
            <button
              type="button"
              onClick={() => onPick(person)}
              aria-pressed={selected}
              className={cn(
                "flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-primary",
                selected
                  ? "bg-primary-container/70 text-on-surface"
                  : "text-on-surface hover:bg-surface-muted",
              )}
            >
              <ChatAvatar name={person.name || person.id} size="sm" />
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-2">
                  <span className="truncate text-sm font-medium">
                    {person.name || person.id}
                  </span>
                  {person.name ? (
                    <span className="shrink-0 font-mono text-[0.65rem] text-muted">
                      {person.id}
                    </span>
                  ) : null}
                </span>
                {person.detail ? (
                  <span className="mt-0.5 block truncate text-xs text-muted">
                    {person.detail}
                  </span>
                ) : null}
              </span>
              <span
                aria-hidden="true"
                className={cn(
                  "grid size-5 shrink-0 place-items-center rounded-md border transition-colors",
                  selected
                    ? "border-primary bg-primary text-on-primary"
                    : "border-outline-strong bg-surface",
                )}
              >
                {selected ? (
                  <Check className="size-3.5" strokeWidth={2.4} />
                ) : null}
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

function FieldError({ id, message }: { id: string; message?: string }) {
  if (!message) return null;
  return (
    <p id={id} role="alert" className="mt-1.5 text-sm text-error">
      {message}
    </p>
  );
}

function isAccountMemberId(id: string): boolean {
  return /^Z2-/i.test(id.trim());
}

function looksLikePublicId(value: string): boolean {
  return /^Z2-[A-Z2-9]{8}$/i.test(value.trim());
}

/** Search Zone2 accounts by public ID, or by name when the name is public. */
function usePeopleDirectory(query: string, enabled: boolean) {
  const needle = query.trim();
  const active = enabled && needle.length >= 2;
  const [results, setResults] = useState<MessagePerson[]>([]);
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [settledQuery, setSettledQuery] = useState("");

  useEffect(() => {
    if (!active) return;
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      setSearching(true);
      setError(null);
      apiJson<{ people?: MessagePerson[] }>(
        `/api/messages/mytempo/people?q=${encodeURIComponent(needle)}`,
        { signal: controller.signal },
      )
        .then((data) => {
          if (controller.signal.aborted) return;
          setResults(Array.isArray(data.people) ? data.people : []);
          setSettledQuery(needle);
          setSearching(false);
        })
        .catch((caught: unknown) => {
          if (controller.signal.aborted) return;
          setError(
            caught instanceof ApiClientError
              ? caught.message
              : "Could not search people. Try again.",
          );
          setSettledQuery(needle);
          setSearching(false);
        });
    }, 250);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [active, needle]);

  const current = active && settledQuery === needle;
  return {
    results: current ? results : [],
    searching: active && (!current || searching),
    error: current ? error : null,
  };
}

function mergePeople(
  local: readonly MessagePerson[],
  query: string,
  remote: readonly MessagePerson[],
): MessagePerson[] {
  const needle = query.trim().toLowerCase();
  const localMatches = needle
    ? local.filter(
        (person) =>
          person.name.toLowerCase().includes(needle) ||
          person.id.toLowerCase().includes(needle) ||
          (person.detail?.toLowerCase().includes(needle) ?? false),
      )
    : local;
  const merged = new Map<string, MessagePerson>();
  for (const person of [...localMatches, ...remote]) {
    if (!merged.has(person.id)) merged.set(person.id, person);
  }
  return Array.from(merged.values());
}

function DirectoryStatus({
  searching,
  error,
}: {
  searching: boolean;
  error: string | null;
}) {
  if (!searching && !error) return null;
  return (
    <p
      role={error ? "alert" : "status"}
      className={cn(
        "mt-1.5 text-xs leading-relaxed",
        error ? "text-error" : "text-muted",
      )}
    >
      {error ?? "Searching public accounts..."}
    </p>
  );
}

function parseManualMember(
  raw: string,
  accountMode: boolean,
): { ok: true; id: string } | { ok: false; message: string } {
  const cleaned = raw.replace(/\s+/g, " ").trim();
  if (accountMode) {
    if (!cleaned) {
      return { ok: false, message: "Enter a public ID or public name." };
    }
    if (cleaned.length > 80) {
      return {
        ok: false,
        message: "Keep the public ID or name to 80 characters or fewer.",
      };
    }
    return {
      ok: true,
      id: /^z2-/i.test(cleaned) ? cleaned.toUpperCase() : cleaned,
    };
  }
  const parsed = athleteRefSchema.safeParse(cleaned);
  if (!parsed.success) {
    return {
      ok: false,
      message:
        parsed.error.issues[0]?.message ??
        "Enter a valid athlete ID, like i12345.",
    };
  }
  return { ok: true, id: parsed.data };
}

function ManualIdField({
  id,
  value,
  onChange,
  invalid,
  describedBy,
  placeholder = "i12345",
  mono = true,
}: {
  id: string;
  value: string;
  onChange: (value: string) => void;
  invalid?: boolean;
  describedBy?: string;
  placeholder?: string;
  mono?: boolean;
}) {
  return (
    <input
      id={id}
      name="athleteId"
      type="text"
      value={value}
      onChange={(event) => onChange(event.target.value)}
      autoComplete="off"
      autoCapitalize="none"
      autoCorrect="off"
      spellCheck={false}
      placeholder={placeholder}
      aria-invalid={invalid ? true : undefined}
      aria-describedby={describedBy}
      className={inputClassName(invalid, mono ? "mt-1.5 font-mono text-sm" : "mt-1.5 text-sm")}
    />
  );
}

/* ------------------------------------------------------------------ */
/* New intervals.icu chat                                              */
/* ------------------------------------------------------------------ */

export function NewIntervalsChatDialog({
  people,
  onClose,
  onCreated,
}: {
  people: readonly MessagePerson[];
  onClose: () => void;
  onCreated: (result: {
    chat: ChatSummary | null;
    message: ChatMessage | null;
    toAthleteId: string;
  }) => void;
}) {
  const [mode, setMode] = useState<"people" | "id">(
    people.length === 0 ? "id" : "people",
  );
  const [query, setQuery] = useState("");
  const [picked, setPicked] = useState<MessagePerson | null>(null);
  const [manualId, setManualId] = useState("");
  const [content, setContent] = useState("");
  const [senderError, setSenderError] = useState<string | undefined>();
  const [contentError, setContentError] = useState<string | undefined>();
  const [formError, setFormError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return people;
    return people.filter(
      (person) =>
        person.name.toLowerCase().includes(needle) ||
        person.id.toLowerCase().includes(needle) ||
        (person.detail?.toLowerCase().includes(needle) ?? false),
    );
  }, [people, query]);

  const selectedIds = useMemo(
    () => new Set(picked ? [picked.id] : []),
    [picked],
  );

  function switchMode(next: "people" | "id") {
    setMode(next);
    setSenderError(undefined);
    setFormError(null);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (sending) return;
    setFormError(null);
    setSenderError(undefined);
    setContentError(undefined);

    let toAthleteId = "";
    let firstError = false;
    if (mode === "people") {
      if (!picked) {
        setSenderError("Choose a person, or enter an athlete ID.");
        firstError = true;
      } else {
        toAthleteId = picked.id;
      }
    } else {
      const parsed = athleteRefSchema.safeParse(manualId);
      if (!parsed.success) {
        setSenderError(
          parsed.error.issues[0]?.message ??
            "Enter a valid athlete ID, like i12345.",
        );
        firstError = true;
      } else {
        toAthleteId = parsed.data;
      }
    }

    const trimmedContent = content.trim();
    if (!trimmedContent) {
      setContentError("Write a message first.");
      firstError = true;
    } else if (trimmedContent.length > MESSAGE_MAX_CHARS) {
      setContentError(
        `Keep messages to ${MESSAGE_MAX_CHARS.toLocaleString("en-US")} characters or fewer.`,
      );
      firstError = true;
    }
    if (firstError) return;

    setSending(true);
    try {
      const data = await apiJson<{
        ok: true;
        chat: ChatSummary | null;
        message: ChatMessage | null;
      }>("/api/messages/intervals", {
        method: "POST",
        body: JSON.stringify({ toAthleteId, content: trimmedContent }),
      });
      setSending(false);
      onCreated({
        chat: data.chat,
        message: data.message,
        toAthleteId,
      });
    } catch (caught) {
      if (caught instanceof ApiClientError) {
        if (caught.field === "toAthleteId") setSenderError(caught.message);
        else if (caught.field === "content") setContentError(caught.message);
        else setFormError(caught.message);
      } else {
        setFormError("Could not send the message. Try again.");
      }
      setSending(false);
    }
  }

  return (
    <ModalDialog
      eyebrow="intervals.icu"
      title="New chat"
      onClose={onClose}
    >
      <form
        onSubmit={handleSubmit}
        noValidate
        className="flex min-h-0 flex-1 flex-col"
      >
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-4 sm:px-6">
          <p className="text-sm leading-relaxed text-muted">
            Pick someone you follow on intervals.icu, or enter their athlete ID.
            If a chat already exists, your message goes there.
          </p>

          <div
            role="group"
            aria-label="How to choose a person"
            className="mt-4 grid grid-cols-2 gap-1 rounded-lg border border-outline bg-surface-muted p-1"
          >
            <button
              type="button"
              onClick={() => switchMode("people")}
              aria-pressed={mode === "people"}
              className={cn(
                "rounded-md px-2 py-2 text-center text-[13px] font-medium leading-none transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary",
                mode === "people"
                  ? "bg-surface text-on-surface shadow-panel"
                  : "text-muted hover:text-on-surface",
              )}
            >
              People you follow
            </button>
            <button
              type="button"
              onClick={() => switchMode("id")}
              aria-pressed={mode === "id"}
              className={cn(
                "rounded-md px-2 py-2 text-center text-[13px] font-medium leading-none transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary",
                mode === "id"
                  ? "bg-surface text-on-surface shadow-panel"
                  : "text-muted hover:text-on-surface",
              )}
            >
              Athlete ID
            </button>
          </div>

          {mode === "people" ? (
            <div className="mt-4">
              <label className="relative flex items-center">
                <span className="sr-only">Search people</span>
                <Search
                  aria-hidden="true"
                  className="pointer-events-none absolute left-3 size-4 text-muted"
                />
                <input
                  type="search"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="Search people"
                  autoComplete="off"
                  className="h-10 w-full rounded-lg border border-outline-strong bg-surface pl-9 pr-3 text-sm text-on-surface outline-none placeholder:text-faint focus:border-primary focus:ring-2 focus:ring-primary/25"
                />
              </label>
              <PersonList
                people={filtered}
                selectedIds={selectedIds}
                onPick={(person) => {
                  setPicked(person);
                  setSenderError(undefined);
                }}
                emptyText={
                  people.length === 0
                    ? "No followed athletes are available with this key. Use the Athlete ID tab instead."
                    : `No one matches “${query.trim()}”.`
                }
              />
              <FieldError id="chat-sender-error" message={senderError} />
            </div>
          ) : (
            <div className="mt-4">
              <label
                htmlFor="chat-athlete-id"
                className="block text-sm font-medium text-on-surface"
              >
                Athlete ID
              </label>
              <ManualIdField
                id="chat-athlete-id"
                value={manualId}
                onChange={(value) => {
                  setManualId(value);
                  setSenderError(undefined);
                }}
                invalid={Boolean(senderError)}
                describedBy={
                  senderError ? "chat-sender-error" : "chat-athlete-id-hint"
                }
              />
              {senderError ? (
                <p
                  id="chat-sender-error"
                  role="alert"
                  className="mt-1.5 text-sm text-error"
                >
                  {senderError}
                </p>
              ) : (
                <p id="chat-athlete-id-hint" className="mt-1.5 text-xs text-muted">
                  The athlete can find it on their intervals.icu profile page.
                  It starts with i, like i12345.
                </p>
              )}
            </div>
          )}

          <div className="mt-4">
            <label
              htmlFor="chat-first-message"
              className="block text-sm font-medium text-on-surface"
            >
              Message
            </label>
            <textarea
              id="chat-first-message"
              name="message"
              rows={3}
              value={content}
              onChange={(event) => {
                setContent(event.target.value);
                setContentError(undefined);
              }}
              maxLength={MESSAGE_MAX_CHARS}
              placeholder="Say hello or share the plan for the next session..."
              aria-invalid={contentError ? true : undefined}
              aria-describedby={
                contentError ? "chat-content-error" : undefined
              }
              className={cn(
                inputClassName(Boolean(contentError)),
                "mt-1.5 h-auto min-h-[5.5rem] resize-y py-2.5 leading-relaxed",
              )}
            />
            <FieldError id="chat-content-error" message={contentError} />
          </div>

          {formError ? (
            <InlineAlert tone="error" className="mt-4">
              {formError}
            </InlineAlert>
          ) : null}
        </div>

        <div className="flex shrink-0 flex-wrap items-center justify-end gap-2 border-t border-outline px-5 py-3.5 sm:px-6">
          <Button
            type="button"
            variant="outline"
            onClick={onClose}
            disabled={sending}
          >
            Cancel
          </Button>
          <Button type="submit" disabled={sending}>
            {sending ? (
              <LoaderCircle
                aria-hidden="true"
                className="size-4 animate-spin motion-reduce:animate-none"
                strokeWidth={1.9}
              />
            ) : (
              <MessageSquarePlus
                aria-hidden="true"
                className="size-4"
                strokeWidth={1.9}
              />
            )}
            {sending ? "Sending..." : "Send message"}
          </Button>
        </div>
      </form>
    </ModalDialog>
  );
}

/* ------------------------------------------------------------------ */
/* New Zone2 Group                                                   */
/* ------------------------------------------------------------------ */

export function NewGroupDialog({
  me,
  people,
  onClose,
  onCreated,
}: {
  me: ChatMember;
  people: readonly MessagePerson[];
  onClose: () => void;
  onCreated: (group: ChatSummary) => void;
}) {
  const [name, setName] = useState("");
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<Map<string, ChatMember>>(
    () => new Map(),
  );
  const [manualId, setManualId] = useState("");
  const [manualError, setManualError] = useState<string | undefined>();
  const [nameError, setNameError] = useState<string | undefined>();
  const [membersError, setMembersError] = useState<string | undefined>();
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const maxOthers = GROUP_MEMBER_LIMIT - 1;
  const accountMode = isAccountMemberId(me.id);
  const directory = usePeopleDirectory(query, true);

  const filtered = useMemo(
    () => mergePeople(people, query, directory.results),
    [people, query, directory.results],
  );

  const selectedIds = useMemo(() => new Set(selected.keys()), [selected]);

  function togglePerson(person: MessagePerson) {
    setMembersError(undefined);
    setSelected((current) => {
      const next = new Map(current);
      if (next.has(person.id)) {
        next.delete(person.id);
      } else {
        if (next.size >= maxOthers) {
          setMembersError(
            `A group can have up to ${GROUP_MEMBER_LIMIT} members, including you.`,
          );
          return current;
        }
        next.set(person.id, { id: person.id, name: person.name });
      }
      return next;
    });
  }

  function addManual() {
    setManualError(undefined);
    setMembersError(undefined);
    const parsed = parseManualMember(manualId, accountMode);
    if (!parsed.ok) {
      setManualError(parsed.message);
      return;
    }
    const raw = parsed.id;
    const needle = raw.toLowerCase();
    const known =
      people.find(
        (person) =>
          person.id.toLowerCase() === needle ||
          person.name.toLowerCase() === needle,
      ) ??
      directory.results.find(
        (person) =>
          person.id.toLowerCase() === needle ||
          person.name.toLowerCase() === needle,
      );
    const id = known?.id ?? raw;
    if (id === me.id) {
      setManualError("You are already in the group.");
      return;
    }
    if (selected.has(id)) {
      setManualError("This person is already added.");
      return;
    }
    if (selected.size >= maxOthers) {
      setManualError(
        `A group can have up to ${GROUP_MEMBER_LIMIT} members, including you.`,
      );
      return;
    }
    const displayName =
      known?.name ??
      (looksLikePublicId(id) || !accountMode ? "" : raw);
    setSelected((current) => {
      const next = new Map(current);
      next.set(id, { id, name: displayName });
      return next;
    });
    setManualId("");
  }

  function removeMember(id: string) {
    setSelected((current) => {
      const next = new Map(current);
      next.delete(id);
      return next;
    });
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;
    setFormError(null);
    setNameError(undefined);
    setMembersError(undefined);

    const trimmedName = name.replace(/\s+/g, " ").trim();
    let invalid = false;
    if (trimmedName.length < 2) {
      setNameError("Give the group a name with at least 2 characters.");
      invalid = true;
    } else if (trimmedName.length > GROUP_NAME_MAX_CHARS) {
      setNameError(
        `Keep the group name to ${GROUP_NAME_MAX_CHARS} characters or fewer.`,
      );
      invalid = true;
    }
    if (selected.size === 0) {
      setMembersError("Add at least one person to the group.");
      invalid = true;
    }
    if (invalid) return;

    setSubmitting(true);
    try {
      const data = await apiJson<{ ok: true; group: ChatSummary }>(
        "/api/messages/mytempo",
        {
          method: "POST",
          body: JSON.stringify({
            action: "create_group",
            name: trimmedName,
            members: Array.from(selected.values()),
          }),
        },
      );
      setSubmitting(false);
      onCreated(data.group);
    } catch (caught) {
      if (caught instanceof ApiClientError) {
        if (caught.field === "name") setNameError(caught.message);
        else if (caught.field === "members") setMembersError(caught.message);
        else setFormError(caught.message);
      } else {
        setFormError("Could not create the group. Try again.");
      }
      setSubmitting(false);
    }
  }

  return (
    <ModalDialog
      eyebrow="Zone2 Group"
      title="New group"
      onClose={onClose}
    >
      <form
        onSubmit={handleSubmit}
        noValidate
        className="flex min-h-0 flex-1 flex-col"
      >
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-4 sm:px-6">
          <p className="text-sm leading-relaxed text-muted">
            {accountMode
              ? "Start a group for a run, a race, or your training crew. Add people by public ID, or by display name when they turned on name search."
              : "Start a group for a run, a race, or your training crew. Everyone in the group signs in to zone2.fyi with intervals.icu."}
          </p>

          <div className="mt-4">
            <label
              htmlFor="group-name"
              className="block text-sm font-medium text-on-surface"
            >
              Group name
            </label>
            <input
              id="group-name"
              name="groupName"
              type="text"
              value={name}
              onChange={(event) => {
                setName(event.target.value);
                setNameError(undefined);
              }}
              maxLength={GROUP_NAME_MAX_CHARS}
              autoComplete="off"
              placeholder="Weekend long run crew"
              aria-invalid={nameError ? true : undefined}
              aria-describedby={nameError ? "group-name-error" : undefined}
              className={inputClassName(Boolean(nameError), "mt-1.5")}
            />
            <FieldError id="group-name-error" message={nameError} />
          </div>

          <fieldset className="mt-4">
            <legend className="text-sm font-medium text-on-surface">
              People
            </legend>
            {selected.size > 0 ? (
              <ul
                aria-label="Selected people"
                className="mt-2 flex flex-wrap gap-1.5"
              >
                {Array.from(selected.values()).map((member) => (
                  <li key={member.id}>
                    <button
                      type="button"
                      onClick={() => removeMember(member.id)}
                      aria-label={`Remove ${member.name || member.id}`}
                      className="inline-flex items-center gap-1.5 rounded-full border border-outline-strong bg-surface-muted/60 py-1 pl-2.5 pr-1.5 text-xs font-medium text-on-surface transition-colors hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                    >
                      {member.name || member.id}
                      <X
                        aria-hidden="true"
                        className="size-3.5 text-muted"
                        strokeWidth={2}
                      />
                    </button>
                  </li>
                ))}
              </ul>
            ) : null}

            <label className="relative mt-2 flex items-center">
              <span className="sr-only">Search by public ID or name</span>
              <Search
                aria-hidden="true"
                className="pointer-events-none absolute left-3 size-4 text-muted"
              />
              <input
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search by public ID or name"
                autoComplete="off"
                className="h-10 w-full rounded-lg border border-outline-strong bg-surface pl-9 pr-3 text-sm text-on-surface outline-none placeholder:text-faint focus:border-primary focus:ring-2 focus:ring-primary/25"
              />
            </label>
            <DirectoryStatus
              searching={directory.searching}
              error={directory.error}
            />
            <PersonList
              people={filtered}
              selectedIds={selectedIds}
              onPick={togglePerson}
              emptyText={
                directory.searching
                  ? "Searching public accounts..."
                  : query.trim().length >= 2
                    ? `No one matches “${query.trim()}”. Try a public ID, or ask them to turn on name search.`
                    : accountMode
                      ? "Search by public ID or public name, or add someone below."
                      : "Search Zone2 accounts, or add someone by athlete ID below."
              }
            />

            <div className="mt-3">
              <label
                htmlFor="group-member-id"
                className="block text-xs font-medium text-muted"
              >
                {accountMode ? "Add by public ID or name" : "Add by athlete ID"}
              </label>
              <div className="mt-1.5 flex items-start gap-2">
                <div className="min-w-0 flex-1">
                  <ManualIdField
                    id="group-member-id"
                    value={manualId}
                    onChange={(value) => {
                      setManualId(value);
                      setManualError(undefined);
                    }}
                    invalid={Boolean(manualError)}
                    describedBy={manualError ? "group-member-error" : undefined}
                    placeholder={
                      accountMode
                        ? "Z2-7K3M9Q2P or display name"
                        : "i12345"
                    }
                    mono={!accountMode}
                  />
                </div>
                <Button
                  type="button"
                  variant="outline"
                  onClick={addManual}
                  className="mt-1.5 shrink-0"
                >
                  <UserPlus
                    aria-hidden="true"
                    className="size-4"
                    strokeWidth={1.8}
                  />
                  Add
                </Button>
              </div>
              {manualError ? (
                <p
                  id="group-member-error"
                  role="alert"
                  className="mt-1.5 text-sm text-error"
                >
                  {manualError}
                </p>
              ) : accountMode ? (
                <p className="mt-1.5 text-xs leading-relaxed text-muted">
                  Names work only when that person turned on name search in
                  Settings.
                </p>
              ) : null}
            </div>
            <FieldError id="group-members-error" message={membersError} />
          </fieldset>

          {formError ? (
            <InlineAlert tone="error" className="mt-4">
              {formError}
            </InlineAlert>
          ) : null}
        </div>

        <div className="flex shrink-0 flex-wrap items-center justify-end gap-2 border-t border-outline px-5 py-3.5 sm:px-6">
          <Button
            type="button"
            variant="outline"
            onClick={onClose}
            disabled={submitting}
          >
            Cancel
          </Button>
          <Button type="submit" disabled={submitting}>
            {submitting ? (
              <LoaderCircle
                aria-hidden="true"
                className="size-4 animate-spin motion-reduce:animate-none"
                strokeWidth={1.9}
              />
            ) : (
              <UsersRound
                aria-hidden="true"
                className="size-4"
                strokeWidth={1.9}
              />
            )}
            {submitting ? "Creating..." : "Create group"}
          </Button>
        </div>
      </form>
    </ModalDialog>
  );
}

/* ------------------------------------------------------------------ */
/* Add a member to an existing Zone2 Group                           */
/* ------------------------------------------------------------------ */

export function AddMemberDialog({
  groupName,
  meId,
  existingIds,
  people,
  groupId,
  onClose,
  onAdded,
}: {
  groupName: string;
  meId: string;
  existingIds: readonly string[];
  people: readonly MessagePerson[];
  groupId: string;
  onClose: () => void;
  onAdded: (member: ChatMember) => void;
}) {
  const accountMode = isAccountMemberId(meId);
  const existing = useMemo(() => new Set(existingIds), [existingIds]);
  const [query, setQuery] = useState("");
  const [picked, setPicked] = useState<ChatMember | null>(null);
  const [manualId, setManualId] = useState("");
  const [manualError, setManualError] = useState<string | undefined>();
  const [pickError, setPickError] = useState<string | undefined>();
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const directory = usePeopleDirectory(query, true);

  const filtered = useMemo(
    () =>
      mergePeople(people, query, directory.results).filter(
        (person) => !existing.has(person.id),
      ),
    [people, query, directory.results, existing],
  );

  const selectedIds = useMemo(
    () => new Set(picked ? [picked.id] : []),
    [picked],
  );

  function addManual() {
    setManualError(undefined);
    setPickError(undefined);
    const parsed = parseManualMember(manualId, accountMode);
    if (!parsed.ok) {
      setManualError(parsed.message);
      return;
    }
    const raw = parsed.id;
    const needle = raw.toLowerCase();
    const known =
      people.find(
        (person) =>
          person.id.toLowerCase() === needle ||
          person.name.toLowerCase() === needle,
      ) ??
      directory.results.find(
        (person) =>
          person.id.toLowerCase() === needle ||
          person.name.toLowerCase() === needle,
      );
    const id = known?.id ?? raw;
    if (id === meId) {
      setManualError("You are already in this group.");
      return;
    }
    if (existing.has(id)) {
      setManualError("This person is already in the group.");
      return;
    }
    const displayName =
      known?.name ??
      (looksLikePublicId(id) || !accountMode ? "" : raw);
    setPicked({ id, name: displayName });
    setManualId("");
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;
    setFormError(null);
    setPickError(undefined);
    if (!picked) {
      setPickError("Choose a person, or enter an athlete ID.");
      return;
    }
    setSubmitting(true);
    try {
      const data = await apiJson<{ ok: true; member: ChatMember }>(
        "/api/messages/mytempo",
        {
          method: "POST",
          body: JSON.stringify({
            action: "add_member",
            groupId,
            member: picked,
          }),
        },
      );
      setSubmitting(false);
      onAdded(data.member);
    } catch (caught) {
      if (caught instanceof ApiClientError) {
        if (caught.field === "member") setPickError(caught.message);
        else setFormError(caught.message);
      } else {
        setFormError("Could not add the member. Try again.");
      }
      setSubmitting(false);
    }
  }

  return (
    <ModalDialog
      eyebrow="Zone2 Group"
      title="Add member"
      onClose={onClose}
    >
      <form
        onSubmit={handleSubmit}
        noValidate
        className="flex min-h-0 flex-1 flex-col"
      >
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-4 sm:px-6">
          <p className="text-sm leading-relaxed text-muted">
            Add a person to{" "}
            <span className="font-medium text-on-surface">{groupName}</span>.{" "}
            {accountMode
              ? "They can open the group after they sign in with their zone2 account."
              : "They can open the group after they sign in with intervals.icu."}
          </p>

          <label className="relative mt-4 flex items-center">
            <span className="sr-only">Search by public ID or name</span>
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute left-3 size-4 text-muted"
            />
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search by public ID or name"
              autoComplete="off"
              className="h-10 w-full rounded-lg border border-outline-strong bg-surface pl-9 pr-3 text-sm text-on-surface outline-none placeholder:text-faint focus:border-primary focus:ring-2 focus:ring-primary/25"
            />
          </label>
          <DirectoryStatus
            searching={directory.searching}
            error={directory.error}
          />
          <PersonList
            people={filtered}
            selectedIds={selectedIds}
            onPick={(person) => {
              setPicked({ id: person.id, name: person.name });
              setPickError(undefined);
            }}
            emptyText={
              directory.searching
                ? "Searching public accounts..."
                : query.trim().length >= 2
                  ? `No one matches “${query.trim()}”. Try a public ID, or ask them to turn on name search.`
                  : "Search by public ID or public name, or add someone below."
            }
          />
          <FieldError id="add-member-pick-error" message={pickError} />

          <div className="mt-3">
            <label
              htmlFor="add-member-id"
              className="block text-xs font-medium text-muted"
            >
              {accountMode ? "Add by public ID or name" : "Add by athlete ID"}
            </label>
            <div className="mt-1.5 flex items-start gap-2">
              <div className="min-w-0 flex-1">
                <ManualIdField
                  id="add-member-id"
                  value={manualId}
                  onChange={(value) => {
                    setManualId(value);
                    setManualError(undefined);
                  }}
                  invalid={Boolean(manualError)}
                  describedBy={manualError ? "add-member-manual-error" : undefined}
                  placeholder={
                    accountMode ? "Z2-7K3M9Q2P or display name" : "i12345"
                  }
                  mono={!accountMode}
                />
              </div>
              <Button
                type="button"
                variant="outline"
                onClick={addManual}
                className="mt-1.5 shrink-0"
              >
                <UserPlus
                  aria-hidden="true"
                  className="size-4"
                  strokeWidth={1.8}
                />
                Select
              </Button>
            </div>
            {manualError ? (
              <p
                id="add-member-manual-error"
                role="alert"
                className="mt-1.5 text-sm text-error"
              >
                {manualError}
              </p>
            ) : accountMode ? (
              <p className="mt-1.5 text-xs leading-relaxed text-muted">
                Names work only when that person turned on name search in
                Settings.
              </p>
            ) : null}
          </div>

          {picked ? (
            <div className="mt-4 flex items-center gap-2.5 rounded-xl border border-primary/30 bg-primary-container/30 px-3 py-2.5">
              <ChatAvatar name={picked.name || picked.id} size="sm" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-on-surface">
                  {picked.name || `Athlete ${picked.id}`}
                </p>
                <p className="text-xs text-muted">{picked.id}</p>
              </div>
              <button
                type="button"
                onClick={() => setPicked(null)}
                aria-label="Clear selected person"
                className="grid size-7 shrink-0 place-items-center rounded-lg text-muted transition-colors hover:bg-surface-muted hover:text-on-surface"
              >
                <X aria-hidden="true" className="size-3.5" strokeWidth={2} />
              </button>
            </div>
          ) : null}

          {formError ? (
            <InlineAlert tone="error" className="mt-4">
              {formError}
            </InlineAlert>
          ) : null}
        </div>

        <div className="flex shrink-0 flex-wrap items-center justify-end gap-2 border-t border-outline px-5 py-3.5 sm:px-6">
          <Button
            type="button"
            variant="outline"
            onClick={onClose}
            disabled={submitting}
          >
            Cancel
          </Button>
          <Button type="submit" disabled={submitting || !picked}>
            {submitting ? (
              <LoaderCircle
                aria-hidden="true"
                className="size-4 animate-spin motion-reduce:animate-none"
                strokeWidth={1.9}
              />
            ) : (
              <UserPlus
                aria-hidden="true"
                className="size-4"
                strokeWidth={1.9}
              />
            )}
            {submitting ? "Adding..." : "Add to group"}
          </Button>
        </div>
      </form>
    </ModalDialog>
  );
}

/* ------------------------------------------------------------------ */
/* Rename or delete a Zone2 Group                                     */
/* ------------------------------------------------------------------ */

export function GroupSettingsDialog({
  group,
  meId,
  readOnly = false,
  onClose,
  onRenamed,
  onDeleted,
}: {
  group: ChatSummary;
  meId: string;
  readOnly?: boolean;
  onClose: () => void;
  onRenamed: (group: ChatSummary) => void;
  onDeleted: (group: ChatSummary) => void;
}) {
  const nameId = useId();
  const nameErrorId = useId();
  const isCreator = group.createdBy !== null && group.createdBy === meId;
  const canManage = isCreator && !readOnly;
  const [name, setName] = useState(group.name);
  const [nameError, setNameError] = useState<string | undefined>();
  const [formError, setFormError] = useState<string | null>(null);
  const [renaming, setRenaming] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const busy = renaming || deleting;

  const cleaned = name.replace(/\s+/g, " ").trim();
  const dirty = cleaned !== group.name;

  async function handleRename(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !canManage) return;
    setFormError(null);
    setNameError(undefined);
    const parsed = groupNameSchema.safeParse(name);
    if (!parsed.success) {
      setNameError(
        parsed.error.issues[0]?.message ?? "Check the group name.",
      );
      return;
    }
    setRenaming(true);
    try {
      const data = await apiJson<{ ok: true; group: ChatSummary }>(
        "/api/messages/mytempo",
        {
          method: "POST",
          body: JSON.stringify({
            action: "rename_group",
            groupId: group.id,
            name: parsed.data,
          }),
        },
      );
      onRenamed(data.group);
    } catch (caught) {
      setFormError(
        caught instanceof ApiClientError
          ? caught.message
          : "Could not rename the group. Try again.",
      );
    } finally {
      setRenaming(false);
    }
  }

  async function handleDelete() {
    if (busy || !canManage) return;
    setFormError(null);
    setDeleting(true);
    try {
      await apiJson<{ ok: true; deleted: true; groupId: string }>(
        "/api/messages/mytempo",
        {
          method: "POST",
          body: JSON.stringify({ action: "delete_group", groupId: group.id }),
        },
      );
      onDeleted(group);
    } catch (caught) {
      setFormError(
        caught instanceof ApiClientError
          ? caught.message
          : "Could not delete the group. Try again.",
      );
      setDeleting(false);
    }
  }

  return (
    <ModalDialog
      eyebrow="Zone2 Group"
      title="Group settings"
      onClose={() => {
        if (!busy) onClose();
      }}
    >
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-5 sm:px-6">
        {!isCreator ? (
          <InlineAlert tone="info" className="mb-4 text-xs">
            Only the group creator can rename or delete this group.
          </InlineAlert>
        ) : readOnly ? (
          <InlineAlert tone="info" className="mb-4 text-xs">
            Demo mode is read-only. Renaming and deleting are off.
          </InlineAlert>
        ) : null}

        <form onSubmit={handleRename} noValidate>
          <label
            htmlFor={nameId}
            className="block text-sm font-medium text-on-surface"
          >
            Group name
          </label>
          <input
            id={nameId}
            name="groupName"
            type="text"
            value={name}
            onChange={(event) => {
              setName(event.target.value);
              setNameError(undefined);
              setFormError(null);
            }}
            maxLength={GROUP_NAME_MAX_CHARS}
            autoComplete="off"
            disabled={!canManage || busy}
            aria-invalid={nameError ? true : undefined}
            aria-describedby={nameError ? nameErrorId : `${nameId}-hint`}
            className={inputClassName(Boolean(nameError), "mt-1.5")}
          />
          {nameError ? (
            <p id={nameErrorId} role="alert" className="mt-1.5 text-sm text-error">
              {nameError}
            </p>
          ) : (
            <p id={`${nameId}-hint`} className="mt-1.5 text-xs text-muted">
              Use 2 to {GROUP_NAME_MAX_CHARS} characters. Everyone in the group
              sees the new name.
            </p>
          )}
          <div className="mt-3 flex justify-end">
            <Button
              type="submit"
              disabled={!canManage || busy || !dirty}
            >
              {renaming ? (
                <LoaderCircle
                  aria-hidden="true"
                  className="size-4 animate-spin motion-reduce:animate-none"
                  strokeWidth={1.9}
                />
              ) : null}
              {renaming ? "Saving..." : "Save name"}
            </Button>
          </div>
        </form>

        {formError ? (
          <InlineAlert tone="error" className="mt-4">
            {formError}
          </InlineAlert>
        ) : null}

        <div className="mt-6 border-t border-outline pt-5">
          <h3 className="text-sm font-semibold text-on-surface">
            Delete group
          </h3>
          <p className="mt-1 text-xs leading-relaxed text-muted">
            This removes the group, its members, and every message in it for
            everyone. This cannot be undone.
          </p>
          {confirmDelete ? (
            <div className="mt-3 rounded-xl border border-error/35 bg-error-container/50 px-3.5 py-3">
              <p className="text-sm font-medium text-on-error-container">
                Delete “{group.name}” and all of its messages?
              </p>
              <div className="mt-3 flex flex-wrap justify-end gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={busy}
                  onClick={() => setConfirmDelete(false)}
                >
                  Keep group
                </Button>
                <Button
                  type="button"
                  variant="danger"
                  size="sm"
                  disabled={!canManage || busy}
                  onClick={() => void handleDelete()}
                >
                  {deleting ? (
                    <LoaderCircle
                      aria-hidden="true"
                      className="size-4 animate-spin motion-reduce:animate-none"
                      strokeWidth={1.9}
                    />
                  ) : (
                    <Trash2
                      aria-hidden="true"
                      className="size-4"
                      strokeWidth={1.9}
                    />
                  )}
                  {deleting ? "Deleting..." : "Delete permanently"}
                </Button>
              </div>
            </div>
          ) : (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="mt-3"
              disabled={!canManage || busy}
              onClick={() => {
                setConfirmDelete(true);
                setFormError(null);
              }}
            >
              <Trash2 aria-hidden="true" className="size-4" strokeWidth={1.9} />
              Delete group
            </Button>
          )}
        </div>
      </div>

      <div className="flex shrink-0 items-center justify-end border-t border-outline px-5 py-3.5 sm:px-6">
        <Button
          type="button"
          variant="outline"
          onClick={onClose}
          disabled={busy}
        >
          Close
        </Button>
      </div>
    </ModalDialog>
  );
}
