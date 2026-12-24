"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, Check, MessagesSquare, UsersRound } from "lucide-react";
import { IntervalsInbox } from "@/components/messages/intervals-inbox";
import { MyTempoInbox } from "@/components/messages/mytempo-inbox";
import { InlineAlert } from "@/components/ui/inline-alert";
import { MascotBadge } from "@/components/ui/mascot";
import type { MessageSource } from "@/lib/messages/types";
import { cn } from "@/lib/utils";

const SOURCE_OPTIONS = [
  {
    id: "mytempo",
    label: "Group chat",
    title: "Zone2 Group",
    description:
      "Group chats hosted by zone2.fyi. Make a group, add people by public ID or public name, and talk with your crew.",
    points: [
      "Create groups for runs and crews",
      "Find people by public ID, or by display name when public",
      "Shared with everyone in the group",
    ],
    action: "Open Zone2 Group",
    icon: UsersRound,
    iconClass: "bg-primary-container text-on-primary-container",
    actionClass: "text-primary",
  },
  {
    id: "intervals",
    label: "Your chats",
    title: "intervals.icu",
    description:
      "Use the chat in your intervals.icu account. Read, reply, and start new chats.",
    points: [
      "Private, group, and activity chats",
      "Reply, or start a chat with someone new",
      "Uses your connected intervals.icu account",
    ],
    action: "Open intervals.icu",
    icon: MessagesSquare,
    iconClass: "bg-data-soft text-data",
    actionClass: "text-data",
  },
] as const;

/**
 * Messaging entry. `/messages` opens Zone2 Group by default. `?source=` opens
 * a source directly: `?source=intervals` for intervals.icu, `?source=mytempo`
 * for Zone2 Group. intervals.icu appears only when that account is connected.
 * The source lives in the URL so refresh and back work.
 */
export function MessagesView({
  initialSource,
  initialContact = null,
  intervalsConnected,
  demo = false,
}: {
  initialSource: MessageSource | null;
  /** Public ID of a coach or athlete to open in Zone2 Group. */
  initialContact?: string | null;
  intervalsConnected: boolean;
  demo?: boolean;
}) {
  const router = useRouter();
  // Zone2 Group is the default inbox. Without intervals.icu it is also the
  // only source, so there is nothing to pick.
  const effectiveInitial: MessageSource = intervalsConnected
    ? (initialSource ?? "mytempo")
    : "mytempo";
  const [previousInitial, setPreviousInitial] = useState(effectiveInitial);
  const [source, setSource] = useState<MessageSource | null>(effectiveInitial);

  // Follow URL changes from back/forward navigation without an effect.
  if (effectiveInitial !== previousInitial) {
    setPreviousInitial(effectiveInitial);
    setSource(effectiveInitial);
  }

  function goTo(next: MessageSource | null) {
    if (next === source) return;
    // Zone2 Group is the only source until intervals.icu is connected.
    if (!intervalsConnected) return;
    setSource(next);
    router.push(next ? `/messages?source=${next}` : "/messages", {
      scroll: false,
    });
  }

  if (!intervalsConnected) {
    return (
      <MyTempoInbox
        key={initialContact ?? "inbox"}
        initialContact={initialContact}
        onBack={() => {}}
        onSwitch={(next) => goTo(next)}
        intervalsConnected={intervalsConnected}
        showRootBack={false}
      />
    );
  }

  if (source === "mytempo") {
    return (
      <MyTempoInbox
        key={initialContact ?? "inbox"}
        initialContact={initialContact}
        onBack={() => goTo(null)}
        onSwitch={(next) => goTo(next)}
        intervalsConnected={intervalsConnected}
      />
    );
  }

  if (source === "intervals") {
    return (
      <IntervalsInbox
        onBack={() => goTo(null)}
        onSwitch={(next) => goTo(next)}
      />
    );
  }

  return (
    <div className="h-full min-h-0 overflow-y-auto bg-surface">
      <div className="mx-auto flex min-h-full w-full max-w-3xl flex-col justify-center px-4 py-7 sm:px-6 sm:py-10">
        <div className="flex items-center gap-4">
          <MascotBadge pose="wave" size={64} className="shrink-0" />
          <div className="min-w-0">
            <p className="text-xs font-medium text-muted">Messages</p>
            <h1 className="display-title mt-0.5 text-2xl text-on-surface sm:text-[1.75rem]">
              Pick where you chat
            </h1>
            <p className="mt-1 max-w-xl text-sm leading-relaxed text-muted">
              Read messages, reply, and start new chats. Choose Zone2 Group or
              your intervals.icu chats.
            </p>
          </div>
        </div>

        {demo ? (
          <InlineAlert
            tone="info"
            role="note"
            className="mt-5 w-full text-left text-xs"
          >
            Demo mode is read-only. Sample chats are shown and sending is off.
          </InlineAlert>
        ) : null}

        <div className="mt-6 grid gap-3.5 sm:grid-cols-2">
          {SOURCE_OPTIONS.map((option) => {
            const Icon = option.icon;
            return (
              <button
                key={option.id}
                type="button"
                onClick={() => goTo(option.id)}
                className="group flex h-full flex-col rounded-2xl surface-3d p-5 text-left shadow-panel transition-[border-color,box-shadow] duration-150 hover:border-outline-strong hover:shadow-[0_10px_28px_-16px_rgb(0_0_0/0.35)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
              >
                <span className="flex items-start gap-3">
                  <span
                    className={cn(
                      "grid size-11 shrink-0 place-items-center rounded-2xl",
                      option.iconClass,
                    )}
                  >
                    <Icon
                      aria-hidden="true"
                      className="size-5"
                      strokeWidth={1.75}
                    />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-base font-semibold leading-tight text-on-surface">
                      {option.title}
                    </span>
                    <span className="mt-1 block text-xs font-medium leading-none text-muted">
                      {option.label}
                    </span>
                  </span>
                  <span
                    aria-hidden="true"
                    className="grid size-8 shrink-0 place-items-center rounded-full border border-outline bg-surface text-muted transition-colors duration-150 group-hover:border-[color-mix(in_oklab,var(--primary)_35%,transparent)] group-hover:bg-primary-container group-hover:text-on-primary-container"
                  >
                    <ArrowRight
                      className="size-4 transition-transform duration-150 group-hover:translate-x-0.5"
                      strokeWidth={1.9}
                    />
                  </span>
                </span>

                <span className="mt-3.5 block text-sm leading-relaxed text-muted sm:min-h-[4.25rem]">
                  {option.description}
                </span>

                <span className="mt-4 block text-[0.7rem] font-semibold text-muted">
                  What you can do
                </span>
                <span className="mt-2 flex flex-1 flex-col gap-2">
                  {option.points.map((point) => (
                    <span
                      key={point}
                      className="flex items-start gap-2.5 text-sm leading-snug text-on-surface"
                    >
                      <span
                        className={cn(
                          "mt-0.5 grid size-4 shrink-0 place-items-center rounded-full",
                          option.iconClass,
                        )}
                      >
                        <Check
                          aria-hidden="true"
                          className="size-2.5"
                          strokeWidth={2.4}
                        />
                      </span>
                      {point}
                    </span>
                  ))}
                </span>

                <span
                  className={cn(
                    "mt-5 inline-flex items-center gap-1.5 border-t border-outline pt-3.5 text-sm font-semibold",
                    option.actionClass,
                  )}
                >
                  {option.action}
                </span>
              </button>
            );
          })}
        </div>

        <p className="mt-5 text-xs leading-relaxed text-muted">
          Zone2 Group uses a small chat database on the server. intervals.icu
          chats stay in your intervals.icu account.
        </p>
      </div>
    </div>
  );
}
