"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import { Check, RotateCcw } from "lucide-react";
import { usePreferences } from "@/components/providers/preferences-provider";
import { Button } from "@/components/ui/button";

const DONE_MESSAGE_MS = 6_000;

/**
 * "Reset all settings" row in Settings → Account. The first click asks for
 * confirmation inline; the second puts every preference on this device (and
 * in the signed-in account) back to its default.
 */
export function ResetSettingsControl() {
  const { resetPreferences } = usePreferences();
  const [confirming, setConfirming] = useState(false);
  const [done, setDone] = useState(false);
  const resetButtonId = useId();
  const promptId = useId();
  const promptRef = useRef<HTMLDivElement>(null);
  const doneTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (doneTimerRef.current) clearTimeout(doneTimerRef.current);
    },
    [],
  );

  const focusResetButton = useCallback(() => {
    window.requestAnimationFrame(() => {
      document.getElementById(resetButtonId)?.focus();
    });
  }, [resetButtonId]);

  const cancelConfirm = useCallback(() => {
    setConfirming(false);
    focusResetButton();
  }, [focusResetButton]);

  useEffect(() => {
    if (!confirming) return;
    promptRef.current?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      cancelConfirm();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [cancelConfirm, confirming]);

  function handleReset() {
    resetPreferences();
    setConfirming(false);
    setDone(true);
    focusResetButton();
    if (doneTimerRef.current) clearTimeout(doneTimerRef.current);
    doneTimerRef.current = setTimeout(() => setDone(false), DONE_MESSAGE_MS);
  }

  return (
    <div className="px-5 py-4 sm:px-6">
      {confirming ? (
        <div
          ref={promptRef}
          role="group"
          tabIndex={-1}
          aria-labelledby={promptId}
          className="rounded-xl border border-[color-mix(in_oklab,var(--error)_28%,transparent)] bg-error-surface px-4 py-3.5 text-on-error-surface outline-none focus-visible:ring-[3px] focus-visible:ring-error/25"
        >
          <p id={promptId} className="text-sm font-semibold">
            Reset every setting to its default?
          </p>
          <p className="mt-1 max-w-xl text-xs leading-relaxed">
            Appearance, units, calendar, notifications, training zones, and
            sidebar choices go back to their defaults. Account, connections,
            and saved data are not changed. This cannot be undone.
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <Button
              type="button"
              size="sm"
              variant="danger"
              onClick={handleReset}
            >
              <RotateCcw aria-hidden="true" className="size-3.5" />
              Yes, reset all settings
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={cancelConfirm}
            >
              Cancel
            </Button>
          </div>
        </div>
      ) : (
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between sm:gap-6">
          <div className="min-w-0">
            <p className="text-sm font-medium text-on-surface">
              Reset all settings
            </p>
            <p className="mt-0.5 max-w-xl text-xs leading-relaxed text-muted">
              Put every preference back to its default: appearance, units,
              calendar, notifications, training zones, and sidebar choices.
              Account, connections, and saved data are not changed.
            </p>
          </div>
          <Button
            id={resetButtonId}
            type="button"
            variant="outline"
            size="sm"
            className="self-start sm:self-auto"
            onClick={() => {
              setDone(false);
              setConfirming(true);
            }}
          >
            <RotateCcw aria-hidden="true" className="size-3.5" />
            Reset all settings
          </Button>
        </div>
      )}
      <p
        role="status"
        aria-live="polite"
        className={
          done
            ? "mt-3 flex items-center gap-1.5 text-xs font-medium text-secondary"
            : "sr-only"
        }
      >
        {done ? (
          <>
            <Check aria-hidden="true" className="size-3.5" strokeWidth={2.2} />
            All settings were reset to defaults.
          </>
        ) : (
          ""
        )}
      </p>
    </div>
  );
}
