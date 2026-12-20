"use client";

import { useEffect, useId, useRef } from "react";
import { Award, Check, Lock, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { RankProgress } from "@/lib/progress/types";
import { getRankTierStates, type RankTierState } from "@/lib/progress/xp";
import { cn } from "@/lib/utils";

function RankStateRow({ state }: { state: RankTierState }) {
  const { tier } = state;
  const statusLabel = state.isCurrent
    ? "Current rank"
    : state.reached
      ? "Unlocked"
      : state.isNext
        ? "Next rank"
        : "Locked";
  const progressPercent = Math.round(state.progressRatio * 100);
  const requirement =
    tier.minXp === 0 && tier.minConsistentWeeks === 0
      ? "Start here"
      : `${tier.minXp.toLocaleString("en-US")} XP · ${tier.minConsistentWeeks} consistent week${
          tier.minConsistentWeeks === 1 ? "" : "s"
        } at 80%+`;

  return (
    <li
      aria-current={state.isCurrent ? "true" : undefined}
      className={cn(
        "rounded-xl border px-3.5 py-3",
        state.isCurrent
          ? "border-primary bg-primary-container/35"
          : state.reached
            ? "border-outline bg-surface-muted/30"
            : state.isNext
              ? "border-secondary/45 bg-surface"
              : "border-outline bg-surface-muted/15",
      )}
    >
      <div className="flex items-start gap-3">
        <span
          aria-hidden="true"
          className={cn(
            "grid size-8 shrink-0 place-items-center rounded-full",
            state.isCurrent
              ? "bg-primary text-on-primary"
              : state.reached
                ? "bg-secondary-container text-on-secondary-container"
                : "bg-surface-muted text-muted",
          )}
        >
          {state.reached ? (
            <Check className="size-4" strokeWidth={2.4} />
          ) : state.isNext ? (
            <Award className="size-4" strokeWidth={1.9} />
          ) : (
            <Lock className="size-3.5" strokeWidth={1.9} />
          )}
        </span>

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <h3 className="text-sm font-semibold text-on-surface">
              {tier.name}
            </h3>
            <span
              className={cn(
                "rounded-full px-2 py-0.5 text-[0.65rem] font-semibold",
                state.isCurrent
                  ? "bg-primary text-on-primary"
                  : state.reached
                    ? "bg-surface-muted text-on-surface"
                    : state.isNext
                      ? "bg-secondary-container text-on-secondary-container"
                      : "bg-surface-muted text-muted",
              )}
            >
              {statusLabel}
            </span>
            <span className="tnum ml-auto shrink-0 rounded-full border border-outline bg-surface px-2 py-0.5 text-[0.7rem] font-semibold text-on-surface">
              ×{tier.xpMultiplier.toFixed(1)} XP
            </span>
          </div>

          <p className="tnum mt-0.5 text-xs text-muted">{requirement}</p>

          {state.isCurrent ? (
            <p className="mt-1.5 text-xs leading-relaxed text-muted">
              {state.xpInto > 0
                ? `${state.xpInto.toLocaleString("en-US")} XP into this rank.`
                : "You are at the start of this rank."}{" "}
              Every award you earn now gets the ×{tier.xpMultiplier.toFixed(1)}{" "}
              multiplier.
            </p>
          ) : state.reached ? (
            <p className="mt-1.5 text-xs leading-relaxed text-muted">
              Unlocked. You keep this rank and its history.
            </p>
          ) : (
            <>
              <div
                role="progressbar"
                aria-label={`Progress to ${tier.name}`}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={progressPercent}
                className="mt-2 h-1.5 overflow-hidden rounded-full bg-surface-muted"
              >
                <div
                  className="h-full rounded-full bg-primary"
                  style={{ width: `${progressPercent}%` }}
                />
              </div>
              <p className="tnum mt-1 text-xs leading-relaxed text-muted">
                {state.xpMissing > 0
                  ? `${state.xpMissing.toLocaleString("en-US")} more XP`
                  : "XP goal met"}
                {state.weeksMissing > 0
                  ? ` · ${state.weeksMissing} more consistent week${
                      state.weeksMissing === 1 ? "" : "s"
                    } needed`
                  : ""}
              </p>
            </>
          )}
        </div>
      </div>
    </li>
  );
}

/**
 * Dialog listing every rank tier in order, with the athlete's current rank,
 * reached ranks, the next rank, and locked ranks with their XP and
 * consistent-week requirements.
 */
export function RanksDialog({
  rank,
  onClose,
}: {
  rank: RankProgress;
  onClose: () => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const states = getRankTierStates(rank.totalXp, rank.consistentWeeks);
  const current = rank.current;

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
        <div className="sheet-panel pointer-events-auto flex max-h-[90dvh] w-full max-w-[560px] flex-col overflow-hidden rounded-xl border border-outline bg-surface text-on-surface shadow-panel">
          <div className="flex items-start justify-between gap-4 border-b border-outline px-5 pb-4 pt-5 sm:px-6">
            <div className="min-w-0">
              <p className="text-[0.68rem] font-semibold uppercase tracking-[0.14em] text-muted">
                Ranks
              </p>
              <h2
                id={titleId}
                className="display-title mt-0.5 text-[clamp(1.35rem,5vw,1.65rem)] text-on-surface"
              >
                Your rank path
              </h2>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close ranks dialog"
              className="grid size-10 shrink-0 place-items-center rounded-xl border border-outline-strong bg-surface text-muted transition-colors hover:bg-surface-muted hover:text-on-surface"
            >
              <X aria-hidden="true" className="size-5" />
            </button>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-4 sm:px-6">
            <div className="rounded-xl border border-outline bg-surface-muted/40 px-3.5 py-3">
              <p className="text-sm font-semibold text-on-surface">
                Current rank: {current.name}{" "}
                <span className="tnum font-medium text-muted">
                  · ×{current.xpMultiplier.toFixed(1)} XP
                </span>
              </p>
              <p className="tnum mt-0.5 text-xs text-muted">
                {rank.totalXp.toLocaleString("en-US")} lifetime XP ·{" "}
                {rank.consistentWeeks} consistent week
                {rank.consistentWeeks === 1 ? "" : "s"} at 80%+
              </p>
            </div>

            <p className="mt-3 text-xs leading-relaxed text-muted">
              Each rank is available when you reach both its XP target and its
              consistent-week target. Weeks count when they score 80% or
              higher. Ranks never go down: your rank uses lifetime XP, and
              spending XP in the badge shop does not lower it.
            </p>

            <ol className="mt-3 grid gap-2">
              {states.map((state) => (
                <RankStateRow key={state.tier.id} state={state} />
              ))}
            </ol>
          </div>

          <div className="flex items-center justify-end border-t border-outline px-5 py-4 sm:px-6">
            <Button variant="outline" onClick={onClose}>
              Close
            </Button>
          </div>
        </div>
      </div>
    </dialog>
  );
}
