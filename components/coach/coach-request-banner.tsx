"use client";

import { useState } from "react";
import { LoaderCircle, UserPlus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  useCoachOverview,
  useCoachRespondRequest,
} from "@/hooks/use-coach";

/**
 * Athlete-side toast for pending coach requests. It shows one request at a
 * time until the athlete accepts or declines it.
 */
export function CoachRequestBanner({ enabled }: { enabled: boolean }) {
  const overview = useCoachOverview(enabled);
  const respond = useCoachRespondRequest();
  const [hiddenIds, setHiddenIds] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);

  const pending = (overview.data?.incomingRequests ?? []).filter(
    (request) => !hiddenIds.includes(request.id),
  );
  const current = pending[0];
  if (!enabled || !current) return null;

  const busy = respond.isPending;
  const extraCount = pending.length - 1;

  async function answer(action: "accept" | "decline") {
    if (!current) return;
    setError(null);
    try {
      await respond.mutateAsync({ id: current.id, action });
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Could not answer the coach request. Try again.",
      );
    }
  }

  return (
    <div
      role="region"
      aria-label="Coach request"
      className="pointer-events-none fixed inset-x-0 bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-50 flex justify-center px-4 md:bottom-6"
    >
      <div className="toast-enter pointer-events-auto w-full max-w-lg rounded-2xl border border-outline bg-surface p-3.5 shadow-panel">
        <div className="flex items-start gap-3">
          <span
            aria-hidden="true"
            className="mt-0.5 grid size-9 shrink-0 place-items-center rounded-full bg-primary-container text-on-primary-container"
          >
            <UserPlus className="size-4.5" strokeWidth={1.75} />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-on-surface">
              Pending coach request
            </p>
            <p className="mt-0.5 text-[0.8125rem] leading-snug text-muted">
              <span className="font-medium text-on-surface">
                {current.coachName}
              </span>{" "}
              wants to be your coach. Accept to get planned activities and
              direct messages.
              {extraCount > 0
                ? ` ${extraCount} more ${extraCount === 1 ? "request is" : "requests are"} waiting.`
                : ""}
            </p>
            {error ? (
              <p role="alert" className="mt-1.5 text-xs font-medium text-error">
                {error}
              </p>
            ) : null}
          </div>
          <button
            type="button"
            aria-label="Dismiss coach request"
            onClick={() => setHiddenIds((ids) => [...ids, current.id])}
            className="-mr-1 -mt-1 grid size-8 shrink-0 place-items-center rounded-lg text-muted transition-colors duration-150 hover:bg-surface-muted hover:text-on-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          >
            <X aria-hidden="true" className="size-4" strokeWidth={1.75} />
          </button>
        </div>
        <div className="mt-3 flex items-center gap-2 pl-12">
          <Button
            type="button"
            size="sm"
            disabled={busy}
            onClick={() => void answer("accept")}
          >
            {busy ? (
              <LoaderCircle
                aria-hidden="true"
                className="size-3.5 animate-spin motion-reduce:animate-none"
              />
            ) : null}
            Accept
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={busy}
            onClick={() => void answer("decline")}
          >
            Decline
          </Button>
        </div>
      </div>
    </div>
  );
}
