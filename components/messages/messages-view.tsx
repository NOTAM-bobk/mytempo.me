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
    <div className="h-full min-h-0 overflow-y-auto">
      <div className="mx-auto flex min-h-full w-full max-w-4xl flex-col justify-center px-4 py-6 sm:px-6 sm:py-8">
        <div className="flex flex-col items-start">
          <MascotBadge pose="wave" size={56} />
          <h1 className="display-title mt-4 text-2xl text-on-surface">
            Pick where you chat
          </h1>
          <p className="mt-2 max-w-lg text-sm leading-relaxed text-muted">
            Read messages, reply, and start new chats. Choose Zone2 Group or
            your intervals.icu chats.
          </p>
        </div>

        {demo ? (
          <InlineAlert
            tone="info"
            role="note"
            className="mt-4 w-full max-w-xl text-left text-xs"
          >
            Demo mode is read-only. Sample chats are shown and sending is off.
          </InlineAlert>
        ) : null}

        <div className="mt-5 grid gap-3 sm:grid-cols-2">
          {SOURCE_OPTIONS.map((option) => {
            const Icon = option.icon;
            return (
              <button
                key={option.id}
                type="button"
                onClick={() => goTo(option.id)}
                className="flex h-full flex-col rounded-xl border border-outline bg-surface p-5 text-left transition-colors duration-150 hover:border-outline-strong focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              >
                <span className="flex items-center gap-3">
                  <span
                    className={cn(
                      "grid size-9 shrink-0 place-items-center rounded-lg",
                      option.iconClass,
                    )}
                  >
                    <Icon
                      aria-hidden="true"
                      className="size-[1.125rem]"
                      strokeWidth={1.75}
                    />
                  </span>
                  <span className="min-w-0">
                    <span className="block text-sm font-semibold text-on-surface">
                      {option.title}
                    </span>
                    <span className="block text-xs text-muted">
                      {option.label}
                    </span>
                  </span>
                </span>

                <span className="mt-3 block text-sm leading-relaxed text-muted">
                  {option.description}
                </span>

                <span className="mt-4 flex flex-1 flex-col">
                  <span className="block text-xs font-medium text-muted">
                    What you can do
                  </span>
                  <span className="mt-2 flex flex-1 flex-col gap-1.5">
                    {option.points.map((point) => (
                      <span
                        key={point}
                        className="flex items-start gap-2 text-sm leading-snug text-on-surface"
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
                </span>

                <span
                  className={cn(
                    "mt-4 inline-flex items-center gap-1.5 text-sm font-medium",
                    option.actionClass,
                  )}
                >
                  {option.action}
                  <ArrowRight
                    aria-hidden="true"
                    className="size-4"
                    strokeWidth={1.75}
                  />
                </span>
              </button>
            );
          })}
        </div>

        <p className="mt-4 text-xs leading-relaxed text-muted">
          Zone2 Group uses a small chat database on the server. intervals.icu
          chats stay in your intervals.icu account.
        </p>
      </div>
    </div>
  );
}
