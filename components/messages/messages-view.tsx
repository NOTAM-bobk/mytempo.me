"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  Check,
  MessagesSquare,
  UsersRound,
} from "lucide-react";
import { IntervalsInbox } from "@/components/messages/intervals-inbox";
import { MyTempoInbox } from "@/components/messages/mytempo-inbox";
import { InlineAlert } from "@/components/ui/inline-alert";
import { MascotBadge } from "@/components/ui/mascot";
import type { MessageSource } from "@/lib/messages/types";
import { cn } from "@/lib/utils";

const SOURCE_OPTIONS = [
  {
    id: "mytempo",
    eyebrow: "Group chat",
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
    glowClass: "bg-gradient-to-b from-primary/15 to-transparent",
    hoverClass: "hover:border-primary/50",
    checkClass: "bg-primary-container text-primary",
    actionClass: "text-primary",
  },
  {
    id: "intervals",
    eyebrow: "Your chats",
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
    glowClass: "bg-gradient-to-b from-data/15 to-transparent",
    hoverClass: "hover:border-data/50",
    checkClass: "bg-data-soft text-data",
    actionClass: "text-data",
  },
] as const;

/**
 * Messaging entry. `/messages` shows the source options; `?source=` opens
 * that inbox directly. intervals.icu appears only when that account is
 * connected. The source lives in the URL so refresh and back work.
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
  // Without intervals.icu there is nothing to pick: open Zone2 Group right away.
  const effectiveInitial: MessageSource | null = intervalsConnected
    ? initialSource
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
    <div className="relative h-full min-h-0 overflow-y-auto">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-64 bg-[radial-gradient(60%_80%_at_50%_0%,color-mix(in_oklab,var(--primary)_14%,transparent),transparent_75%)]"
      />
      <div className="relative mx-auto flex min-h-full w-full max-w-4xl flex-col justify-center px-4 py-6 sm:px-6 sm:py-8">
        <div className="flex flex-col items-center text-center">
          <MascotBadge pose="wave" size={60} />
          <p className="mt-3 text-[0.68rem] font-semibold uppercase tracking-[0.16em] text-primary">
            Messages
          </p>
          <h1 className="display-hero mt-1.5 text-balance text-[clamp(2rem,4.6vw,2.85rem)] text-on-surface">
            Pick where you chat
          </h1>
          <p className="mt-2 max-w-lg text-sm leading-relaxed text-muted sm:text-[0.95rem]">
            {intervalsConnected
              ? "Read messages, reply, and start new chats. Choose Zone2 Group or your intervals.icu chats."
              : "Read messages, reply, and start new chats with Zone2 Group. Connect intervals.icu in Settings to open your intervals.icu chats here too."}
          </p>
        </div>

        {demo ? (
          <InlineAlert
            tone="info"
            role="note"
            className="mx-auto mt-4 w-full max-w-xl text-left text-xs"
          >
            Demo mode is read-only. Sample chats are shown and sending is off.
          </InlineAlert>
        ) : null}

        <div
          className={cn(
            "mt-5 grid gap-3.5 sm:gap-4",
            intervalsConnected
              ? "sm:grid-cols-2"
              : "mx-auto w-full max-w-md grid-cols-1",
          )}
        >
          {SOURCE_OPTIONS.map((option) => {
            const Icon = option.icon;
            return (
              <button
                key={option.id}
                type="button"
                onClick={() => goTo(option.id)}
                className={cn(
                  "group relative flex h-full flex-col overflow-hidden rounded-2xl border border-outline bg-surface p-4 text-left shadow-panel transition-[transform,border-color,box-shadow] duration-200 hover:-translate-y-0.5 hover:shadow-lift focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary sm:p-5",
                  option.hoverClass,
                )}
              >
                <span
                  aria-hidden="true"
                  className={cn(
                    "pointer-events-none absolute inset-x-0 top-0 h-24 opacity-80",
                    option.glowClass,
                  )}
                />
                <span className="relative flex items-center justify-between gap-3">
                  <span
                    className={cn(
                      "grid size-10 shrink-0 place-items-center rounded-2xl transition-transform duration-200 group-hover:-rotate-3 motion-reduce:transform-none",
                      option.iconClass,
                    )}
                  >
                    <Icon
                      aria-hidden="true"
                      className="size-5"
                      strokeWidth={1.9}
                    />
                  </span>
                  <span className="rounded-full border border-outline bg-surface/80 px-2.5 py-1 text-[0.65rem] font-semibold uppercase tracking-[0.1em] text-muted">
                    {option.eyebrow}
                  </span>
                </span>

                <span className="display-title relative mt-3.5 block text-[1.3rem] text-on-surface">
                  {option.title}
                </span>
                <span className="relative mt-1 block text-sm leading-relaxed text-muted">
                  {option.description}
                </span>

                <span className="relative mt-3.5 flex flex-1 flex-col">
                  <span className="block text-[0.68rem] font-semibold uppercase tracking-[0.14em] text-muted">
                    What you can do
                  </span>
                  <span className="mt-2 flex flex-1 flex-col gap-1.5">
                    {option.points.map((point) => (
                      <span
                        key={point}
                        className="flex items-start gap-2 text-[0.83rem] leading-snug text-on-surface"
                      >
                        <span
                          className={cn(
                            "mt-0.5 grid size-4 shrink-0 place-items-center rounded-full",
                            option.checkClass,
                          )}
                        >
                          <Check
                            aria-hidden="true"
                            className="size-2.5"
                            strokeWidth={2.6}
                          />
                        </span>
                        {point}
                      </span>
                    ))}
                  </span>
                </span>

                <span
                  className={cn(
                    "relative mt-4 inline-flex items-center gap-1.5 text-sm font-semibold",
                    option.actionClass,
                  )}
                >
                  {option.action}
                  <ArrowRight
                    aria-hidden="true"
                    className="size-4 transition-transform duration-200 group-hover:translate-x-0.5 motion-reduce:transform-none"
                    strokeWidth={2}
                  />
                </span>
              </button>
            );
          })}
        </div>

        <p className="mt-4 text-center text-xs leading-relaxed text-muted">
          {intervalsConnected
            ? "Zone2 Group uses a small chat database on the server. intervals.icu chats stay in your intervals.icu account."
            : "Zone2 Group uses a small chat database on the server."}
        </p>
      </div>
    </div>
  );
}
