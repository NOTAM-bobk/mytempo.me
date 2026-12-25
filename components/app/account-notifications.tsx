"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowLeft,
  Check,
  ChevronRight,
  Clock,
  Footprints,
  MessageCircle,
  RefreshCw,
  UsersRound,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { useActivitiesRange } from "@/hooks/use-activities";
import {
  useCoachOverview,
  useCoachRemoveAthlete,
  useCoachRemoveCoach,
  useCoachRespondRequest,
} from "@/hooks/use-coach";
import { useTodayKey } from "@/hooks/use-today-key";
import { useUnitSystem } from "@/hooks/use-unit-system";
import {
  INTERVALS_OVERVIEW_KEY,
  MYTEMPO_OVERVIEW_KEY,
} from "@/hooks/use-unread";
import { apiJson } from "@/lib/api-client";
import type { AppUpdateStatus } from "@/lib/app-updates";
import { getActivityDateKey } from "@/lib/calendar";
import { formatDayShort } from "@/lib/calendar-format";
import { addDays } from "@/lib/date-keys";
import type { ActivitySummary } from "@/lib/intervals/types";
import type { IntervalsOverview, MyTempoOverview } from "@/lib/messages/types";
import { getSportLabel } from "@/lib/sports";
import { formatDistanceShort, formatDurationShort } from "@/lib/units";

type UpdateCheckResponse = AppUpdateStatus & { ok: boolean };

type UnreadItem = {
  key: string;
  name: string;
  count: number;
  source: string;
  href: string;
  updatedAt: string | null;
};

const ROW_CLASS =
  "flex items-center gap-2.5 rounded-lg px-2 py-2 transition-colors duration-150 hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring";
const SECTION_LINK_CLASS =
  "rounded text-[0.7rem] font-medium text-muted underline-offset-2 transition-colors duration-150 hover:text-on-surface hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring";

function activityLine(
  activity: ActivitySummary,
  units: "metric" | "imperial",
): string {
  const parts: string[] = [];
  const day = getActivityDateKey(activity);
  if (day) parts.push(formatDayShort(day));
  parts.push(getSportLabel(activity.type));
  if (
    typeof activity.distanceMeters === "number" &&
    activity.distanceMeters > 0
  ) {
    parts.push(formatDistanceShort(activity.distanceMeters, units));
  } else if (
    typeof activity.movingTimeSeconds === "number" &&
    activity.movingTimeSeconds > 0
  ) {
    parts.push(formatDurationShort(activity.movingTimeSeconds));
  }
  return parts.join(" · ");
}

/**
 * The notifications view inside the account menu. It shows recent activity,
 * unread messages, and the app update check, with a link to go to each area.
 */
export function AccountNotifications({
  intervalsConnected,
  coachEnabled = false,
  onBack,
  onNavigate,
}: {
  intervalsConnected: boolean;
  /** True for signed-in zone2 accounts: show coach requests and coaches. */
  coachEnabled?: boolean;
  onBack: () => void;
  onNavigate: () => void;
}) {
  const today = useTodayKey();
  const unitSystem = useUnitSystem(intervalsConnected);

  const range = useMemo(
    () => (today ? { from: addDays(today, -14), to: today } : null),
    [today],
  );
  const activitiesQuery = useActivitiesRange(range);
  const recentActivities = useMemo(() => {
    const list = activitiesQuery.data ?? [];
    return [...list]
      .sort((a, b) =>
        (b.startDateLocal ?? b.startDate ?? "").localeCompare(
          a.startDateLocal ?? a.startDate ?? "",
        ),
      )
      .slice(0, 3);
  }, [activitiesQuery.data]);

  const mytempoQuery = useQuery<MyTempoOverview, Error>({
    queryKey: MYTEMPO_OVERVIEW_KEY,
    queryFn: () => apiJson<MyTempoOverview>("/api/messages/mytempo"),
    staleTime: 30_000,
    retry: false,
  });
  const intervalsQuery = useQuery<IntervalsOverview, Error>({
    queryKey: INTERVALS_OVERVIEW_KEY,
    queryFn: () => apiJson<IntervalsOverview>("/api/messages/intervals"),
    enabled: intervalsConnected,
    staleTime: 30_000,
    retry: false,
  });

  const unreadTotal =
    (mytempoQuery.data?.groups.reduce(
      (sum, group) => sum + Math.max(0, group.unreadCount),
      0,
    ) ?? 0) +
    (intervalsQuery.data?.chats.reduce(
      (sum, chat) => sum + Math.max(0, chat.unreadCount),
      0,
    ) ?? 0);
  const unreadItems = useMemo<UnreadItem[]>(() => {
    const items: UnreadItem[] = [];
    for (const group of mytempoQuery.data?.groups ?? []) {
      if (group.unreadCount > 0) {
        items.push({
          key: `mytempo-${group.id}`,
          name: group.name,
          count: group.unreadCount,
          source: "Zone2 Group",
          href: "/messages?source=mytempo",
          updatedAt: group.updatedAt,
        });
      }
    }
    for (const chat of intervalsQuery.data?.chats ?? []) {
      if (chat.unreadCount > 0) {
        items.push({
          key: `intervals-${chat.id}`,
          name: chat.name,
          count: chat.unreadCount,
          source: "intervals.icu",
          href: "/messages?source=intervals",
          updatedAt: chat.updatedAt,
        });
      }
    }
    return items
      .sort((a, b) => (b.updatedAt ?? "").localeCompare(a.updatedAt ?? ""))
      .slice(0, 3);
  }, [mytempoQuery.data, intervalsQuery.data]);

  const messagesLoading =
    (mytempoQuery.isPending && !mytempoQuery.data) ||
    (intervalsConnected && intervalsQuery.isPending && !intervalsQuery.data);
  const messagesUnavailable =
    !messagesLoading &&
    !mytempoQuery.data &&
    !intervalsQuery.data &&
    (mytempoQuery.isError || intervalsQuery.isError);

  const updateQuery = useQuery<UpdateCheckResponse, Error>({
    queryKey: ["app-update"],
    queryFn: () => apiJson<UpdateCheckResponse>("/api/app-update"),
    staleTime: 60_000,
    retry: false,
  });
  const updateStatus = updateQuery.data;

  const coachQuery = useCoachOverview(coachEnabled);
  const respondCoach = useCoachRespondRequest();
  const removeCoach = useCoachRemoveCoach();
  const cancelCoachRequest = useCoachRemoveAthlete();
  const [coachError, setCoachError] = useState<string | null>(null);
  const [coachConfirmKey, setCoachConfirmKey] = useState<string | null>(null);
  const coachOverview = coachEnabled ? (coachQuery.data ?? null) : null;
  const pendingCoachRequests = coachOverview?.incomingRequests ?? [];
  const myCoaches = coachOverview?.coaches ?? [];
  const sentCoachRequests = (coachOverview?.athletes ?? []).filter(
    (athlete) => athlete.status === "pending",
  );
  const coachBusy =
    respondCoach.isPending ||
    removeCoach.isPending ||
    cancelCoachRequest.isPending;
  const coachLoading = coachEnabled && coachQuery.isPending && !coachQuery.data;
  const coachFailed = coachEnabled && coachQuery.isError && !coachQuery.data;
  const showCoaching =
    coachEnabled &&
    (coachLoading ||
      coachFailed ||
      pendingCoachRequests.length > 0 ||
      myCoaches.length > 0 ||
      sentCoachRequests.length > 0);

  async function handleCoachRespond(id: string, action: "accept" | "decline") {
    if (coachBusy) return;
    setCoachError(null);
    setCoachConfirmKey(null);
    try {
      await respondCoach.mutateAsync({ id, action });
    } catch (caught) {
      setCoachError(
        caught instanceof Error
          ? caught.message
          : "Could not answer the coach request. Try again.",
      );
    }
  }

  async function handleRemoveCoach(id: string) {
    if (coachBusy) return;
    setCoachError(null);
    try {
      await removeCoach.mutateAsync({ id });
      setCoachConfirmKey(null);
    } catch (caught) {
      setCoachError(
        caught instanceof Error
          ? caught.message
          : "Could not remove the coach. Try again.",
      );
    }
  }

  async function handleCancelCoachRequest(id: string) {
    if (coachBusy) return;
    setCoachError(null);
    try {
      await cancelCoachRequest.mutateAsync({ id });
      setCoachConfirmKey(null);
    } catch (caught) {
      setCoachError(
        caught instanceof Error
          ? caught.message
          : "Could not cancel the coach request. Try again.",
      );
    }
  }

  return (
    <div>
      <div className="flex items-center gap-2 border-b border-outline px-3.5 py-3">
        <button
          type="button"
          onClick={onBack}
          autoFocus
          aria-label="Back to account menu"
          className="grid size-8 shrink-0 place-items-center rounded-lg text-muted transition-colors duration-150 hover:bg-surface-muted hover:text-on-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        >
          <ArrowLeft aria-hidden="true" className="size-4" strokeWidth={1.9} />
        </button>
        <div className="min-w-0">
          <h2 className="text-sm font-semibold text-on-surface">
            Notifications
          </h2>
        </div>
      </div>

      <section aria-labelledby="account-notif-activity" className="px-2 py-3">
        <div className="flex items-center justify-between gap-2 px-2 pb-1">
          <h3
            id="account-notif-activity"
            className="flex items-center gap-1.5 text-xs font-semibold text-on-surface"
          >
            <Footprints
              aria-hidden="true"
              className="size-3.5 text-muted"
              strokeWidth={1.8}
            />
            Recent activity
          </h3>
          <Link
            href="/activities"
            onClick={onNavigate}
            className={SECTION_LINK_CLASS}
          >
            View all
          </Link>
        </div>
        {activitiesQuery.isPending && !activitiesQuery.data ? (
          <div aria-hidden="true" className="space-y-2.5 px-2 py-2">
            <div>
              <span className="skeleton block h-3.5 w-3/4 rounded-full" />
              <span className="skeleton mt-1.5 block h-2.5 w-1/2 rounded-full" />
            </div>
            <div>
              <span className="skeleton block h-3.5 w-2/3 rounded-full" />
              <span className="skeleton mt-1.5 block h-2.5 w-2/5 rounded-full" />
            </div>
          </div>
        ) : activitiesQuery.isError && !activitiesQuery.data ? (
          <p className="px-2 py-1.5 text-xs leading-relaxed text-muted">
            Could not load recent activity.
          </p>
        ) : recentActivities.length === 0 ? (
          <p className="px-2 py-1.5 text-xs leading-relaxed text-muted">
            No activities in the last 14 days.
          </p>
        ) : (
          <ul>
            {recentActivities.map((activity) => (
              <li key={activity.id}>
                <Link
                  href={`/activities/${encodeURIComponent(activity.id)}`}
                  onClick={onNavigate}
                  className={ROW_CLASS}
                >
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[0.8125rem] font-medium text-on-surface">
                      {activity.name || getSportLabel(activity.type)}
                    </span>
                    <span className="tnum mt-0.5 block truncate text-[0.7rem] text-muted">
                      {activityLine(activity, unitSystem)}
                    </span>
                  </span>
                  <ChevronRight
                    aria-hidden="true"
                    className="size-3.5 shrink-0 text-muted"
                    strokeWidth={1.75}
                  />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      {showCoaching ? (
        <section
          aria-labelledby="account-notif-coaching"
          className="border-t border-outline px-2 py-3"
        >
          <div className="flex items-center justify-between gap-2 px-2 pb-1">
            <h3
              id="account-notif-coaching"
              className="flex items-center gap-1.5 text-xs font-semibold text-on-surface"
            >
              <UsersRound
                aria-hidden="true"
                className="size-3.5 text-muted"
                strokeWidth={1.8}
              />
              Coaching
            </h3>
            {coachQuery.isFetching && coachOverview && !coachBusy ? (
              <span className="text-[0.68rem] text-muted">Updating...</span>
            ) : null}
          </div>

          {coachError ? (
            <p
              role="alert"
              className="mx-2 mb-2 rounded-lg border border-outline bg-surface-muted/50 px-2.5 py-2 text-xs leading-relaxed text-error"
            >
              {coachError}
            </p>
          ) : null}

          {coachLoading ? (
            <div aria-hidden="true" className="space-y-2.5 px-2 py-2">
              <div>
                <span className="skeleton block h-3.5 w-2/3 rounded-full" />
                <span className="skeleton mt-1.5 block h-2.5 w-1/2 rounded-full" />
              </div>
            </div>
          ) : coachFailed ? (
            <div className="flex items-center justify-between gap-2 px-2 py-1.5">
              <p className="text-xs leading-relaxed text-muted">
                Could not load coach requests.
              </p>
              <button
                type="button"
                onClick={() => void coachQuery.refetch()}
                className="shrink-0 rounded text-xs font-medium text-on-surface underline decoration-outline-strong underline-offset-4 hover:decoration-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
              >
                Try again
              </button>
            </div>
          ) : (
            <div className="space-y-1.5">
              {pendingCoachRequests.map((request) => (
                <div
                  key={request.id}
                  className="rounded-lg border border-outline bg-surface-muted/40 px-2.5 py-2.5"
                >
                  <p className="text-[0.8125rem] font-medium text-on-surface">
                    <span className="break-words">{request.coachName}</span>{" "}
                    <span className="font-normal text-muted">
                      wants to be your coach
                    </span>
                  </p>
                  <p className="mt-0.5 text-[0.7rem] leading-relaxed text-muted">
                    Accept to get planned activities and direct messages.
                  </p>
                  <div className="mt-2 flex flex-wrap items-center gap-1.5">
                    <Button
                      type="button"
                      size="sm"
                      disabled={coachBusy}
                      onClick={() =>
                        void handleCoachRespond(request.id, "accept")
                      }
                    >
                      Accept
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={coachBusy}
                      onClick={() =>
                        void handleCoachRespond(request.id, "decline")
                      }
                    >
                      Decline
                    </Button>
                  </div>
                </div>
              ))}

              {myCoaches.map((coach) => {
                const key = `coach:${coach.id}`;
                const confirming = coachConfirmKey === key;
                return (
                  <div key={coach.id}>
                    <div className="flex items-center gap-2 rounded-lg px-2 py-2">
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[0.8125rem] font-medium text-on-surface">
                          {coach.coachName}
                        </span>
                        <span className="mt-0.5 block truncate text-[0.7rem] text-muted">
                          Your coach
                        </span>
                      </span>
                      {confirming ? (
                        <span className="flex shrink-0 items-center gap-1">
                          <Button
                            type="button"
                            variant="danger"
                            size="sm"
                            disabled={coachBusy}
                            onClick={() => void handleRemoveCoach(coach.id)}
                          >
                            Remove
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            disabled={coachBusy}
                            onClick={() => setCoachConfirmKey(null)}
                          >
                            Keep
                          </Button>
                        </span>
                      ) : (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="h-8 shrink-0"
                          onClick={() => {
                            setCoachError(null);
                            setCoachConfirmKey(key);
                          }}
                        >
                          Remove
                        </Button>
                      )}
                    </div>
                    {confirming ? (
                      <p
                        role="status"
                        className="mx-2 mb-1.5 rounded-lg border border-outline bg-surface-muted/50 px-2.5 py-2 text-[0.7rem] leading-relaxed text-muted"
                      >
                        Remove {coach.coachName}? Planned activities they added
                        leave your calendar.
                      </p>
                    ) : null}
                  </div>
                );
              })}

              {sentCoachRequests.map((athlete) => {
                const key = `request:${athlete.id}`;
                const confirming = coachConfirmKey === key;
                return (
                  <div key={athlete.id}>
                    <div className="flex items-center gap-2 rounded-lg px-2 py-2">
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[0.8125rem] font-medium text-on-surface">
                          {athlete.name}
                        </span>
                        <span className="mt-0.5 flex items-center gap-1 text-[0.7rem] text-muted">
                          <Clock
                            aria-hidden="true"
                            className="size-3 shrink-0"
                            strokeWidth={1.8}
                          />
                          Request sent. Waiting to accept.
                        </span>
                      </span>
                      {confirming ? (
                        <span className="flex shrink-0 items-center gap-1">
                          <Button
                            type="button"
                            variant="danger"
                            size="sm"
                            disabled={coachBusy}
                            onClick={() =>
                              void handleCancelCoachRequest(athlete.id)
                            }
                          >
                            Cancel
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            disabled={coachBusy}
                            onClick={() => setCoachConfirmKey(null)}
                          >
                            Keep
                          </Button>
                        </span>
                      ) : (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="h-8 shrink-0"
                          onClick={() => {
                            setCoachError(null);
                            setCoachConfirmKey(key);
                          }}
                        >
                          Cancel
                        </Button>
                      )}
                    </div>
                    {confirming ? (
                      <p
                        role="status"
                        className="mx-2 mb-1.5 rounded-lg border border-outline bg-surface-muted/50 px-2.5 py-2 text-[0.7rem] leading-relaxed text-muted"
                      >
                        Cancel the coach request to {athlete.name}? They will no
                        longer see it.
                      </p>
                    ) : null}
                  </div>
                );
              })}
            </div>
          )}
        </section>
      ) : null}

      <section
        aria-labelledby="account-notif-messages"
        className="border-t border-outline px-2 py-3"
      >
        <div className="flex items-center justify-between gap-2 px-2 pb-1">
          <h3
            id="account-notif-messages"
            className="flex items-center gap-1.5 text-xs font-semibold text-on-surface"
          >
            <MessageCircle
              aria-hidden="true"
              className="size-3.5 text-muted"
              strokeWidth={1.8}
            />
            Messages
          </h3>
          <Link
            href="/messages"
            onClick={onNavigate}
            className={SECTION_LINK_CLASS}
          >
            {unreadTotal > 0 ? `Open · ${unreadTotal} unread` : "Open messages"}
          </Link>
        </div>
        {messagesLoading ? (
          <div aria-hidden="true" className="space-y-2.5 px-2 py-2">
            <div>
              <span className="skeleton block h-3.5 w-2/3 rounded-full" />
              <span className="skeleton mt-1.5 block h-2.5 w-1/3 rounded-full" />
            </div>
          </div>
        ) : messagesUnavailable ? (
          <p className="px-2 py-1.5 text-xs leading-relaxed text-muted">
            Could not load messages.
          </p>
        ) : unreadItems.length === 0 ? (
          <p className="px-2 py-1.5 text-xs leading-relaxed text-muted">
            No unread messages.
          </p>
        ) : (
          <ul>
            {unreadItems.map((item) => (
              <li key={item.key}>
                <Link href={item.href} onClick={onNavigate} className={ROW_CLASS}>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[0.8125rem] font-medium text-on-surface">
                      {item.name}
                    </span>
                    <span className="mt-0.5 block truncate text-[0.7rem] text-muted">
                      {item.source}
                    </span>
                  </span>
                  <span className="tnum rounded-full bg-primary px-1.5 py-0.5 text-[0.62rem] font-semibold leading-none text-on-primary">
                    {item.count}
                    <span className="sr-only">
                      {" "}
                      unread {item.count === 1 ? "message" : "messages"}
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section
        aria-labelledby="account-notif-updates"
        className="border-t border-outline px-2 py-3"
      >
        <div className="flex items-center justify-between gap-2 px-2 pb-1">
          <h3
            id="account-notif-updates"
            className="flex items-center gap-1.5 text-xs font-semibold text-on-surface"
          >
            <RefreshCw
              aria-hidden="true"
              className="size-3.5 text-muted"
              strokeWidth={1.8}
            />
            Updates
          </h3>
          <Link
            href="/settings"
            onClick={onNavigate}
            className={SECTION_LINK_CLASS}
          >
            Open Settings
          </Link>
        </div>
        {updateQuery.isPending && !updateStatus ? (
          <div aria-hidden="true" className="space-y-2 px-2 py-2">
            <span className="skeleton block h-3.5 w-3/4 rounded-full" />
            <span className="skeleton block h-2.5 w-1/3 rounded-full" />
          </div>
        ) : updateQuery.isError && !updateStatus ? (
          <div className="flex items-center justify-between gap-2 px-2 py-1.5">
            <p className="text-xs leading-relaxed text-muted">
              Could not check for updates.
            </p>
            <button
              type="button"
              onClick={() => void updateQuery.refetch()}
              className="shrink-0 rounded text-xs font-medium text-on-surface underline decoration-outline-strong underline-offset-4 hover:decoration-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              Try again
            </button>
          </div>
        ) : updateStatus ? (
          <div className="px-2 py-1.5">
            <p className="flex items-start gap-1.5 text-xs leading-relaxed text-on-surface">
              {updateStatus.updateAvailable === true ? (
                <>
                  <RefreshCw
                    aria-hidden="true"
                    className="mt-0.5 size-3.5 shrink-0 text-primary"
                    strokeWidth={1.9}
                  />
                  <span>
                    A new version is available. Update it from Settings.
                  </span>
                </>
              ) : updateStatus.updateAvailable === false ? (
                <>
                  <Check
                    aria-hidden="true"
                    className="mt-0.5 size-3.5 shrink-0 text-secondary"
                    strokeWidth={2.2}
                  />
                  <span>You are on the latest version.</span>
                </>
              ) : (
                <span>Could not compare this build with GitHub.</span>
              )}
            </p>
            <p className="tnum mt-1 text-[0.68rem] text-muted">
              Version {updateStatus.current.version}
              {updateStatus.current.shortCommit
                ? ` · ${updateStatus.current.shortCommit}`
                : ""}
            </p>
          </div>
        ) : null}
      </section>
    </div>
  );
}
