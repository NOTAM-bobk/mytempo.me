"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import Link from "next/link";
import { useQueryClient } from "@tanstack/react-query";
import { LoaderCircle, RefreshCw, X } from "lucide-react";
import { usePreferences } from "@/components/providers/preferences-provider";
import { RemoveConnectionButton } from "@/components/settings/connection-forms";
import { buttonClassName } from "@/components/ui/button";
import { InlineAlert } from "@/components/ui/inline-alert";
import { inputClassName } from "@/components/ui/secret-input";
import { ToggleSwitch } from "@/components/ui/toggle-switch";
import { ApiClientError, apiJson } from "@/lib/api-client";
import { addDays, type DateKey } from "@/lib/date-keys";
import { browserTimeZone } from "@/lib/google/shared";
import {
  formatGoogleSyncResult,
  type GoogleSyncCounts,
  type GoogleSyncPublicStatus,
} from "@/lib/google/sync-state";
import { cn } from "@/lib/utils";

type Notice = { tone: "success" | "error"; message: string };

type TaskListOption = { id: string; title: string };

type CalendarOption = {
  id: string;
  name: string;
  primary: boolean;
  accessRole: string | null;
};

type CalendarListResponse = {
  ok: true;
  calendars: CalendarOption[];
  selectedId: string;
  selectedCalendar: CalendarOption | null;
  defaultToPrimary: boolean;
  needsReconnect: boolean;
};

type SyncStatusResponse = {
  ok: true;
  storeReady: boolean;
  status: GoogleSyncPublicStatus | null;
  calendarId: string;
  timeZone: string | null;
};

const testButtonClass = buttonClassName({ variant: "outline", size: "sm" });
const linkButtonClass = buttonClassName({ variant: "outline", size: "sm" });
const removeButtonClass =
  "rounded-md px-1.5 py-1 text-xs font-medium text-muted underline-offset-2 transition-colors hover:text-error hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:opacity-50";

function formatSyncTime(iso: string): string {
  const date = new Date(iso);
  if (!Number.isFinite(date.getTime())) return iso;
  try {
    return new Intl.DateTimeFormat(undefined, {
      dateStyle: "medium",
      timeStyle: "short",
    }).format(date);
  } catch {
    return date.toISOString();
  }
}

function localTodayKey(): DateKey {
  const now = new Date();
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(
    now.getDate(),
  )}`;
}

/** Connected Google Tasks panel: task list picker, test, and visibility. */
export function GoogleTasksConnectionSettings() {
  const queryClient = useQueryClient();
  const { preferences, setPreference } = usePreferences();

  const [lists, setLists] = useState<TaskListOption[] | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [selectedMissing, setSelectedMissing] = useState(false);
  const [listsLoading, setListsLoading] = useState(true);
  const [listError, setListError] = useState<string | null>(null);
  const [savingList, setSavingList] = useState(false);
  const [listMessage, setListMessage] = useState<Notice | null>(null);
  const [testing, setTesting] = useState(false);
  const [testMessage, setTestMessage] = useState<Notice | null>(null);

  const loadLists = useCallback(async () => {
    setListsLoading(true);
    setListError(null);
    try {
      const data = await apiJson<{
        ok: true;
        lists: TaskListOption[];
        selectedId: string | null;
        selectedMissing: boolean;
      }>("/api/google/tasks/lists");
      setLists(data.lists);
      setSelectedId((current) => data.selectedId ?? current ?? null);
      setSelectedMissing(data.selectedMissing === true);
    } catch (error) {
      setListError(
        error instanceof ApiClientError
          ? error.message
          : "Could not load your task lists. Reload the page to try again.",
      );
    } finally {
      setListsLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadLists();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [loadLists]);

  async function handleListChange(nextId: string) {
    if (savingList || !nextId || nextId === selectedId) return;
    const previous = selectedId;
    setSavingList(true);
    setListMessage(null);
    setSelectedId(nextId);
    try {
      const data = await apiJson<{
        ok: true;
        list: TaskListOption;
        selectedId: string;
      }>("/api/google/tasks/lists", {
        method: "POST",
        body: JSON.stringify({ listId: nextId }),
      });
      setSelectedId(data.selectedId);
      setSelectedMissing(false);
      setLists((current) =>
        current
          ? current.map((item) =>
              item.id === data.list.id ? data.list : item,
            )
          : current,
      );
      setListMessage({
        tone: "success",
        message: `Google Tasks on the calendar now use ${data.list.title}.`,
      });
      void queryClient.invalidateQueries({ queryKey: ["google-tasks"] });
    } catch (error) {
      setSelectedId(previous);
      setListMessage({
        tone: "error",
        message:
          error instanceof ApiClientError
            ? error.message
            : "Could not save the task list choice. Try again.",
      });
    } finally {
      setSavingList(false);
    }
  }

  async function handleTest() {
    if (testing) return;
    setTesting(true);
    setTestMessage(null);
    try {
      const data = await apiJson<{
        ok: boolean;
        message: string;
        needsReconnect: boolean;
      }>("/api/google/connection-check", {
        method: "POST",
        body: JSON.stringify({ kind: "tasks" }),
      });
      setTestMessage({ tone: "success", message: data.message });
    } catch (error) {
      setTestMessage({
        tone: "error",
        message:
          error instanceof ApiClientError
            ? error.message
            : "Could not check the connection. Try again.",
      });
    } finally {
      setTesting(false);
    }
  }

  const hasSelectedInList = Boolean(
    selectedId && lists?.some((list) => list.id === selectedId),
  );

  return (
    <>
      <p className="max-w-xl text-sm leading-relaxed text-muted">
        Google Tasks is connected. Tasks with a due date show on your calendar.
        Open a task in a day to complete, rename, move, or delete it.
      </p>

      <div className="mt-4 max-w-md">
        <label
          htmlFor="google-task-list-choice"
          className="block text-sm font-medium text-on-surface"
        >
          Task list
        </label>
        {listError ? (
          <InlineAlert tone="error" className="mt-2">
            <p>{listError}</p>
            <button
              type="button"
              onClick={() => void loadLists()}
              className="mt-1.5 text-xs font-medium underline decoration-outline-strong underline-offset-2 hover:decoration-primary"
            >
              Try again
            </button>
          </InlineAlert>
        ) : lists && lists.length > 0 ? (
          <select
            id="google-task-list-choice"
            value={selectedId ?? ""}
            onChange={(event) => void handleListChange(event.target.value)}
            disabled={savingList || listsLoading}
            className={cn(inputClassName(), "mt-1.5")}
          >
            {!hasSelectedInList && selectedId ? (
              <option value={selectedId}>Current task list</option>
            ) : null}
            {lists.map((list) => (
              <option key={list.id} value={list.id}>
                {list.title}
              </option>
            ))}
          </select>
        ) : listsLoading ? (
          <p className="mt-1.5 text-sm text-muted" role="status">
            Loading task lists...
          </p>
        ) : (
          <p className="mt-1.5 text-sm text-muted">
            No Google task lists were found.
          </p>
        )}
        <p className="mt-1.5 text-xs leading-relaxed text-muted">
          New tasks go to this list. The calendar shows tasks from it.
        </p>
        {selectedMissing && !listError && lists && lists.length > 0 ? (
          <p className="mt-1.5 text-xs text-error">
            The task list chosen earlier is not in your Google account. The
            first list is used until you choose another.
          </p>
        ) : null}
        {savingList ? (
          <p className="mt-1.5 text-xs text-muted" role="status">
            Saving task list...
          </p>
        ) : null}
        {listMessage ? (
          <InlineAlert tone={listMessage.tone} className="mt-2">
            {listMessage.message}
          </InlineAlert>
        ) : null}
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => void handleTest()}
          disabled={testing}
          className={testButtonClass}
        >
          {testing ? (
            <LoaderCircle aria-hidden="true" className="size-4 animate-spin" />
          ) : null}
          {testing ? "Checking..." : "Test connection"}
        </button>
        <Link href="/calendar" className={linkButtonClass}>
          Open calendar
        </Link>
        <RemoveConnectionButton provider="googleTasks" />
      </div>
      {testMessage ? (
        <InlineAlert tone={testMessage.tone} className="mt-3">
          {testMessage.message}
        </InlineAlert>
      ) : null}

      <div className="mt-4 flex items-center justify-between gap-3 rounded-xl border border-outline bg-surface px-4 py-3">
        <div className="min-w-0">
          <p
            id="google-tasks-calendar-label"
            className="text-sm font-medium text-on-surface"
          >
            Show Google Tasks on calendar
          </p>
          <p className="mt-0.5 text-xs text-muted">
            Turn this off to hide tasks without removing the connection.
          </p>
        </div>
        <ToggleSwitch
          labelledBy="google-tasks-calendar-label"
          checked={preferences.calendarShowGoogleTasks}
          onChange={(value) => setPreference({ calendarShowGoogleTasks: value })}
        />
      </div>
    </>
  );
}

function GoogleCalendarDisconnectDialog({
  onClose,
  onRemoved,
}: {
  onClose: () => void;
  onRemoved: (targetPath: string) => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const formId = useId();
  const [deleteCopies, setDeleteCopies] = useState(true);
  const [removing, setRemoving] = useState(false);
  const [error, setError] = useState<string | null>(null);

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

  function requestClose() {
    if (!removing) onClose();
  }

  async function handleRemove() {
    if (removing) return;
    setRemoving(true);
    setError(null);
    try {
      const data = await apiJson<{
        ok: true;
        googleCleanup?: { deletedCopies: number; deleteFailed: boolean };
      }>("/api/auth/connections", {
        method: "DELETE",
        body: JSON.stringify({
          provider: "googleCalendar",
          deleteGoogleCopies: deleteCopies,
        }),
      });
      const cleanup = data.googleCleanup;
      const params = new URLSearchParams();
      if (cleanup?.deleteFailed) params.set("googleCleanup", "partial");
      else if (cleanup && cleanup.deletedCopies > 0) {
        params.set("googleCleanup", "deleted");
      }
      const query = params.toString();
      onRemoved(`/settings${query ? `?${query}` : ""}`);
    } catch (caught) {
      setError(
        caught instanceof ApiClientError
          ? caught.message
          : "Could not remove Google Calendar. Try again.",
      );
      setRemoving(false);
    }
  }

  return (
    <dialog
      ref={dialogRef}
      className="sheet-dialog"
      aria-labelledby={`${formId}-title`}
      aria-describedby={`${formId}-description`}
      onCancel={(event) => {
        event.preventDefault();
        requestClose();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) requestClose();
      }}
    >
      <div className="pointer-events-none flex h-full w-full items-end justify-center sm:items-center sm:p-6">
        <div className="sheet-panel pointer-events-auto flex max-h-[88dvh] w-full max-w-[520px] flex-col overflow-hidden rounded-t-2xl bg-surface text-on-surface shadow-panel sm:rounded-2xl">
          <div className="flex items-start justify-between gap-4 border-b border-outline px-5 pb-4 pt-5 sm:px-6">
            <div className="min-w-0">
              <h2
                id={`${formId}-title`}
                className="display-title text-[clamp(1.3rem,4.5vw,1.5rem)] text-on-surface"
              >
                Remove Google Calendar?
              </h2>
              <p
                id={`${formId}-description`}
                className="mt-1 text-xs leading-relaxed text-muted"
              >
                Planned training stops copying to Google Calendar. Events from
                Google Calendar stop showing on your calendar. zone2.fyi also
                revokes its Google access.
              </p>
            </div>
            <button
              type="button"
              onClick={requestClose}
              disabled={removing}
              aria-label="Close remove connection dialog"
              className="grid size-10 shrink-0 place-items-center rounded-xl border border-outline-strong bg-surface text-muted transition-colors hover:bg-surface-muted hover:text-on-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:opacity-50"
            >
              <X aria-hidden="true" className="size-5" />
            </button>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-5 sm:px-6">
            {error ? (
              <div
                role="alert"
                className="mb-4 rounded-xl border border-error/35 bg-error-container/60 px-4 py-3 text-sm text-on-error-container"
              >
                {error}
              </div>
            ) : null}
            <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-outline bg-surface-muted/40 px-4 py-3">
              <input
                type="checkbox"
                checked={deleteCopies}
                onChange={(event) => setDeleteCopies(event.target.checked)}
                disabled={removing}
                className="mt-0.5 size-4 shrink-0 accent-[var(--primary)]"
              />
              <span className="min-w-0">
                <span className="block text-sm font-medium text-on-surface">
                  Delete planned training copies zone2.fyi added to Google
                  Calendar
                </span>
                <span className="mt-0.5 block text-xs leading-relaxed text-muted">
                  Copies for the next six months and the past week are removed.
                  Leave this off to keep them in Google Calendar.
                </span>
              </span>
            </label>
          </div>

          <div className="flex items-center justify-end gap-2.5 border-t border-outline bg-surface px-5 pb-[calc(1rem+env(safe-area-inset-bottom))] pt-4 sm:px-6">
            <button
              type="button"
              autoFocus
              onClick={requestClose}
              disabled={removing}
              className="inline-flex h-10 items-center justify-center rounded-xl border border-outline-strong bg-surface px-4 text-sm font-medium text-on-surface transition-colors hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => void handleRemove()}
              disabled={removing}
              className="inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-error/40 bg-surface px-4 text-sm font-medium text-error transition-colors hover:bg-error-container/50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:opacity-60"
            >
              {removing ? (
                <LoaderCircle
                  aria-hidden="true"
                  className="size-4 animate-spin"
                />
              ) : null}
              {removing ? "Removing..." : "Remove connection"}
            </button>
          </div>
        </div>
      </div>
    </dialog>
  );
}

/** Connected Google Calendar panel: calendar picker, sync status, test, visibility. */
export function GoogleCalendarConnectionSettings({
  keyStorage = "account",
}: {
  keyStorage?: "account" | "local";
}) {
  const queryClient = useQueryClient();
  const { preferences, setPreference } = usePreferences();

  const [calendars, setCalendars] = useState<CalendarOption[]>([]);
  const [selectedCalendarId, setSelectedCalendarId] = useState("");
  const [calendarsLoading, setCalendarsLoading] = useState(true);
  const [calendarError, setCalendarError] = useState<string | null>(null);
  const [needsReconnect, setNeedsReconnect] = useState(false);
  const [savingCalendar, setSavingCalendar] = useState(false);
  const [calendarMessage, setCalendarMessage] = useState<Notice | null>(null);

  const [statusData, setStatusData] = useState<SyncStatusResponse | null>(null);
  const [statusLoading, setStatusLoading] = useState(true);
  const [statusError, setStatusError] = useState<string | null>(null);

  const [syncing, setSyncing] = useState(false);
  const [syncMessage, setSyncMessage] = useState<Notice | null>(null);
  const [testing, setTesting] = useState(false);
  const [testMessage, setTestMessage] = useState<Notice | null>(null);
  const [removeOpen, setRemoveOpen] = useState(false);

  const loadCalendars = useCallback(async () => {
    setCalendarsLoading(true);
    setCalendarError(null);
    try {
      const data = await apiJson<CalendarListResponse>(
        "/api/google/calendar/calendars",
      );
      setCalendars(data.calendars);
      setSelectedCalendarId(data.selectedId);
      setNeedsReconnect(data.needsReconnect);
      setCalendarsLoading(false);
    } catch (error) {
      setCalendarError(
        error instanceof ApiClientError
          ? error.message
          : "Could not load your Google calendars. Reload the page to try again.",
      );
      setCalendarsLoading(false);
    }
  }, []);

  const loadStatus = useCallback(async () => {
    setStatusError(null);
    try {
      const data = await apiJson<SyncStatusResponse>(
        "/api/google/calendar/status",
      );
      setStatusData(data);
      setStatusLoading(false);
    } catch (error) {
      setStatusError(
        error instanceof ApiClientError
          ? error.message
          : "Could not load Google sync status. Try again.",
      );
      setStatusLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadCalendars();
      void loadStatus();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [loadCalendars, loadStatus]);

  async function handleCalendarChange(nextId: string) {
    if (savingCalendar || !nextId || nextId === selectedCalendarId) return;
    const previous = selectedCalendarId;
    setSavingCalendar(true);
    setCalendarMessage(null);
    setSelectedCalendarId(nextId);
    try {
      const data = await apiJson<{
        ok: true;
        calendar: CalendarOption;
        selectedId: string;
        removedCopies: number;
        cleanupFailed: boolean;
      }>("/api/google/calendar/calendars", {
        method: "POST",
        body: JSON.stringify({ calendarId: nextId }),
      });
      setSelectedCalendarId(data.selectedId);
      setCalendars((current) =>
        current.map((calendar) =>
          calendar.id === data.calendar.id ? data.calendar : calendar,
        ),
      );
      await queryClient.invalidateQueries({ queryKey: ["google-calendar"] });
      void loadStatus();
      const parts = [
        `Planned training now copies to ${data.calendar.name}.`,
      ];
      if (data.removedCopies > 0) {
        parts.push(
          `Removed ${data.removedCopies} old ${
            data.removedCopies === 1 ? "copy" : "copies"
          } from the previous calendar.`,
        );
      }
      if (data.cleanupFailed) {
        parts.push(
          "Some copies in the previous calendar could not be removed. You can delete them in Google Calendar.",
        );
      }
      setCalendarMessage({
        tone: data.cleanupFailed ? "error" : "success",
        message: parts.join(" "),
      });
    } catch (error) {
      setSelectedCalendarId(previous);
      setCalendarMessage({
        tone: "error",
        message:
          error instanceof ApiClientError
            ? error.message
            : "Could not change the calendar. Try again.",
      });
    } finally {
      setSavingCalendar(false);
    }
  }

  async function handleSyncNow() {
    if (syncing) return;
    setSyncing(true);
    setSyncMessage(null);
    const timeZone = browserTimeZone();
    const from = localTodayKey();
    const to = addDays(from, 30);
    try {
      const data = await apiJson<{
        ok: true;
        result: GoogleSyncCounts;
        lastSyncedAt: string;
      }>("/api/google/calendar/sync", {
        method: "POST",
        body: JSON.stringify({
          from,
          to,
          ...(timeZone ? { timeZone } : {}),
        }),
      });
      setSyncMessage({
        tone: "success",
        message: `Sync finished. ${formatGoogleSyncResult(data.result)}`,
      });
      await queryClient.invalidateQueries({ queryKey: ["google-calendar"] });
      void loadStatus();
    } catch (error) {
      setSyncMessage({
        tone: "error",
        message:
          error instanceof ApiClientError
            ? error.message
            : "Could not sync planned training. Try again.",
      });
      void loadStatus();
    } finally {
      setSyncing(false);
    }
  }

  async function handleTest() {
    if (testing) return;
    setTesting(true);
    setTestMessage(null);
    try {
      const data = await apiJson<{
        ok: boolean;
        message: string;
        needsReconnect: boolean;
      }>("/api/google/connection-check", {
        method: "POST",
        body: JSON.stringify({ kind: "calendar" }),
      });
      setTestMessage({ tone: "success", message: data.message });
      if (data.needsReconnect) {
        setNeedsReconnect(true);
        void loadCalendars();
      }
    } catch (error) {
      setTestMessage({
        tone: "error",
        message:
          error instanceof ApiClientError
            ? error.message
            : "Could not check the connection. Try again.",
      });
    } finally {
      setTesting(false);
    }
  }

  const hasSelectedInList = calendars.some(
    (calendar) => calendar.id === selectedCalendarId,
  );
  const lastStatus = statusData?.status ?? null;
  const storeReady = statusData?.storeReady !== false;

  return (
    <>
      <p className="max-w-xl text-sm leading-relaxed text-muted">
        Google Calendar is connected. Events from your chosen Google Calendar
        show as read-only entries. Planned training (workouts and races) copies
        to it when you view the calendar, when you sync, and once a day in the
        background.
      </p>

      <div className="mt-4 max-w-md">
        <label
          htmlFor="google-calendar-choice"
          className="block text-sm font-medium text-on-surface"
        >
          Calendar for planned training
        </label>
        {needsReconnect ? (
          <InlineAlert tone="info" className="mt-2">
            <p>
              Google Calendar still works for events and planned training.
              Connect Google Calendar again to allow choosing a calendar.
            </p>
            {/* OAuth start is a server redirect, so it needs a full page load. */}
            {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
            <a
              href="/api/google/oauth/start?kind=calendar&returnTo=/settings"
              className={buttonClassName({
                variant: "outline",
                size: "sm",
                className: "mt-2",
              })}
            >
              Reconnect Google Calendar
            </a>
          </InlineAlert>
        ) : calendarError ? (
          <InlineAlert tone="error" className="mt-2">
            <p>{calendarError}</p>
            <button
              type="button"
              onClick={() => void loadCalendars()}
              className="mt-1.5 text-xs font-medium underline decoration-outline-strong underline-offset-2 hover:decoration-primary"
            >
              Try again
            </button>
          </InlineAlert>
        ) : calendarsLoading ? (
          <p className="mt-1.5 text-sm text-muted" role="status">
            Loading calendars...
          </p>
        ) : calendars.length > 0 ? (
          <select
            id="google-calendar-choice"
            value={selectedCalendarId}
            onChange={(event) => void handleCalendarChange(event.target.value)}
            disabled={savingCalendar}
            className={cn(inputClassName(), "mt-1.5")}
          >
            {!hasSelectedInList && selectedCalendarId ? (
              <option value={selectedCalendarId}>
                Current calendar (not in your Google Calendar list)
              </option>
            ) : null}
            {calendars.map((calendar) => (
              <option key={calendar.id} value={calendar.id}>
                {calendar.name}
                {calendar.primary ? " (Primary)" : ""}
              </option>
            ))}
          </select>
        ) : (
          <p className="mt-1.5 text-sm text-muted">
            No Google calendars were found.
          </p>
        )}
        {!needsReconnect && !calendarError && !calendarsLoading && calendars.length > 0 ? (
          <p className="mt-1.5 text-xs leading-relaxed text-muted">
            Planned training copies to this calendar. Events from it show on
            your calendar. Changing calendars removes copies this account
            added to the previous calendar for the past week and next six
            months.
          </p>
        ) : null}
        {!needsReconnect &&
        !calendarsLoading &&
        calendars.length > 0 &&
        !hasSelectedInList &&
        selectedCalendarId ? (
          <p className="mt-1.5 text-xs text-error">
            The calendar chosen earlier is not in your Google Calendar list.
            Choose another calendar.
          </p>
        ) : null}
        {savingCalendar ? (
          <p className="mt-1.5 text-xs text-muted" role="status">
            Moving planned training...
          </p>
        ) : null}
        {calendarMessage ? (
          <InlineAlert tone={calendarMessage.tone} className="mt-2">
            {calendarMessage.message}
          </InlineAlert>
        ) : null}
      </div>

      <div className="mt-4 rounded-xl border border-outline bg-surface px-4 py-3.5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-sm font-medium text-on-surface">Sync status</p>
            <div className="mt-1 text-xs leading-relaxed text-muted">
              {statusLoading ? (
                <p role="status">Checking sync status...</p>
              ) : statusError ? (
                <p className="text-error">{statusError}</p>
              ) : statusData && !storeReady ? (
                <p>
                  Sync works, but this server does not keep sync history yet.
                  Run the Google sync database migration to see the last sync
                  time and counts.
                </p>
              ) : lastStatus?.lastSyncedAt ? (
                <>
                  <p className="text-sm text-on-surface">
                    Last sync:{" "}
                    <span className="font-medium">
                      {formatSyncTime(lastStatus.lastSyncedAt)}
                    </span>
                    {lastStatus.lastTrigger === "background"
                      ? " (background)"
                      : ""}
                  </p>
                  {lastStatus.lastResult ? (
                    <p className="mt-0.5">
                      {formatGoogleSyncResult(lastStatus.lastResult)}
                    </p>
                  ) : null}
                  {lastStatus.lastError ? (
                    <p className="mt-1 text-error">
                      Last attempt failed: {lastStatus.lastError}
                    </p>
                  ) : null}
                </>
              ) : lastStatus?.lastError ? (
                <p className="text-error">
                  No sync has finished yet. Last attempt failed:{" "}
                  {lastStatus.lastError}
                </p>
              ) : (
                <p>No sync has run yet.</p>
              )}
            </div>
            <p className="mt-2 text-xs leading-relaxed text-muted">
              {keyStorage === "local"
                ? "Background sync while the site is closed needs keys saved to your zone2 account. Change Key storage above to use it."
                : "Background sync runs once a day while your keys are saved to your zone2 account."}
            </p>
            {statusError ? (
              <button
                type="button"
                onClick={() => void loadStatus()}
                className="mt-1.5 text-xs font-medium text-on-surface underline decoration-outline-strong underline-offset-2 hover:decoration-primary"
              >
                Try again
              </button>
            ) : null}
          </div>
          <button
            type="button"
            onClick={() => void handleSyncNow()}
            disabled={syncing}
            className={buttonClassName({ size: "sm" })}
          >
            {syncing ? (
              <LoaderCircle
                aria-hidden="true"
                className="size-4 animate-spin"
              />
            ) : (
              <RefreshCw aria-hidden="true" className="size-4" />
            )}
            {syncing ? "Syncing..." : "Sync now"}
          </button>
        </div>
        {syncMessage ? (
          <InlineAlert tone={syncMessage.tone} className="mt-3">
            {syncMessage.message}
          </InlineAlert>
        ) : null}
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => void handleTest()}
          disabled={testing}
          className={testButtonClass}
        >
          {testing ? (
            <LoaderCircle aria-hidden="true" className="size-4 animate-spin" />
          ) : null}
          {testing ? "Checking..." : "Test connection"}
        </button>
        <Link href="/calendar" className={linkButtonClass}>
          Open calendar
        </Link>
        <button
          type="button"
          onClick={() => setRemoveOpen(true)}
          className={removeButtonClass}
        >
          Remove
        </button>
      </div>
      {testMessage ? (
        <InlineAlert tone={testMessage.tone} className="mt-3">
          {testMessage.message}
        </InlineAlert>
      ) : null}

      <div className="mt-4 flex items-center justify-between gap-3 rounded-xl border border-outline bg-surface px-4 py-3">
        <div className="min-w-0">
          <p
            id="google-calendar-events-label"
            className="text-sm font-medium text-on-surface"
          >
            Show Google Calendar events on calendar
          </p>
          <p className="mt-0.5 text-xs text-muted">
            Turn this off to hide Google events without removing the
            connection. Planned training still copies to Google Calendar.
          </p>
        </div>
        <ToggleSwitch
          labelledBy="google-calendar-events-label"
          checked={preferences.calendarShowGoogleCalendar}
          onChange={(value) =>
            setPreference({ calendarShowGoogleCalendar: value })
          }
        />
      </div>

      {removeOpen ? (
        <GoogleCalendarDisconnectDialog
          onClose={() => setRemoveOpen(false)}
          onRemoved={(targetPath) => {
            queryClient.clear();
            window.location.assign(targetPath);
          }}
        />
      ) : null}
    </>
  );
}
