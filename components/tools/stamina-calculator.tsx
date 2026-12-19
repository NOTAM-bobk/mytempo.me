"use client";

import { useState } from "react";
import { BatteryMedium } from "lucide-react";
import { inputClassName } from "@/components/ui/secret-input";
import {
  analyzeStamina,
  formatRaceTime,
  parseDurationInput,
} from "@/lib/tools";
import { cn } from "@/lib/utils";

export function StaminaCalculator() {
  const [firstHalf, setFirstHalf] = useState("20:00");
  const [secondHalf, setSecondHalf] = useState("20:30");

  const firstSeconds = parseDurationInput(firstHalf);
  const secondSeconds = parseDurationInput(secondHalf);
  const result =
    firstSeconds !== null && secondSeconds !== null
      ? analyzeStamina(firstSeconds, secondSeconds)
      : null;

  const splitLabel =
    result?.splitType === "negative"
      ? "Negative split — you got faster"
      : result?.splitType === "even"
        ? "Even split — you held your pace"
        : "Positive split — you slowed down";

  return (
    <section
      aria-labelledby="stamina-heading"
      className="rounded-xl border border-outline bg-surface p-4 shadow-panel sm:p-6"
    >
      <div className="flex items-start gap-3">
        <span
          aria-hidden="true"
          className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary-container text-on-primary-container"
        >
          <BatteryMedium className="size-5" strokeWidth={1.75} />
        </span>
        <div className="min-w-0">
          <h2
            id="stamina-heading"
            className="display-title text-[1.35rem] text-on-surface"
          >
            Stamina (fade) calculator
          </h2>
          <p className="mt-0.5 text-sm text-muted">
            Compare the two halves of a run or race to see how well you held
            your pace.
          </p>
        </div>
      </div>

      <div className="mt-5 grid gap-4 sm:grid-cols-2">
        <div>
          <label
            htmlFor="stamina-first"
            className="block text-sm font-medium text-on-surface"
          >
            First half time
          </label>
          <input
            id="stamina-first"
            type="text"
            inputMode="decimal"
            autoComplete="off"
            spellCheck={false}
            placeholder="20:00"
            value={firstHalf}
            onChange={(event) => setFirstHalf(event.target.value)}
            aria-invalid={firstSeconds === null ? true : undefined}
            className={inputClassName(firstSeconds === null, "mt-1.5 tnum")}
          />
        </div>
        <div>
          <label
            htmlFor="stamina-second"
            className="block text-sm font-medium text-on-surface"
          >
            Second half time
          </label>
          <input
            id="stamina-second"
            type="text"
            inputMode="decimal"
            autoComplete="off"
            spellCheck={false}
            placeholder="20:30"
            value={secondHalf}
            onChange={(event) => setSecondHalf(event.target.value)}
            aria-invalid={secondSeconds === null ? true : undefined}
            className={inputClassName(secondSeconds === null, "mt-1.5 tnum")}
          />
        </div>
      </div>
      <p className="mt-2 text-xs text-muted">
        Use any two equal halves, like 5 km and 5 km, or 20 minutes and 20
        minutes. Enter times as h:mm:ss, mm:ss, or minutes.
      </p>

      {result === null ? (
        <p role="status" className="mt-5 border-t border-outline pt-4 text-sm text-muted">
          Enter both half times, like 20:00 and 20:30.
        </p>
      ) : (
        <div className="mt-5 border-t border-outline pt-5">
          <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
            <div>
              <p className="text-xs font-medium text-muted">Stamina score</p>
              <p className="display-number tnum mt-1 text-[clamp(2.4rem,8vw,3.25rem)] leading-none text-on-surface">
                {result.score}
                <span className="ml-1 text-sm font-medium text-muted">/ 100</span>
              </p>
            </div>
            <span
              className={cn(
                "inline-flex rounded-full px-2.5 py-1 text-xs font-medium leading-none",
                result.score >= 85
                  ? "bg-secondary-container text-on-secondary-container"
                  : result.score >= 70
                    ? "bg-primary-container text-on-primary-container"
                    : result.score >= 50
                      ? "bg-tertiary-container text-on-tertiary-container"
                      : "bg-error-container text-on-error-container",
              )}
            >
              {result.label}
            </span>
          </div>

          <div className="mt-4">
            <div
              role="meter"
              aria-label="Stamina score"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={result.score}
              className="h-2.5 overflow-hidden rounded-full bg-surface-high"
            >
              <span
                className={cn(
                  "block h-full rounded-full",
                  result.score >= 85
                    ? "bg-secondary"
                    : result.score >= 70
                      ? "bg-primary"
                      : result.score >= 50
                        ? "bg-tertiary"
                        : "bg-error",
                )}
                style={{ width: `${result.score}%` }}
              />
            </div>
          </div>

          <dl className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3">
            <div className="min-w-0 rounded-xl border border-outline bg-surface-muted/45 px-3.5 py-3">
              <dt className="text-xs font-medium text-muted">Second half</dt>
              <dd className="tnum mt-1 text-sm font-semibold text-on-surface">
                {formatRaceTime(secondSeconds ?? 0)}
              </dd>
            </div>
            <div className="min-w-0 rounded-xl border border-outline bg-surface-muted/45 px-3.5 py-3">
              <dt className="text-xs font-medium text-muted">Fade</dt>
              <dd className="tnum mt-1 text-sm font-semibold text-on-surface">
                {result.fadeSeconds > 0 ? "+" : ""}
                {formatRaceTime(Math.abs(result.fadeSeconds))}
                {result.fadeSeconds < 0 ? " faster" : ""}
              </dd>
            </div>
            <div className="min-w-0 rounded-xl border border-outline bg-surface-muted/45 px-3.5 py-3">
              <dt className="text-xs font-medium text-muted">Fade percent</dt>
              <dd className="tnum mt-1 text-sm font-semibold text-on-surface">
                {result.fadePercent > 0 ? "+" : ""}
                {result.fadePercent.toFixed(1)}%
              </dd>
            </div>
          </dl>

          <p className="mt-4 text-sm font-medium text-on-surface">
            {splitLabel}
          </p>
          <p className="mt-1 text-sm leading-relaxed text-muted">
            {result.advice}
          </p>
        </div>
      )}
    </section>
  );
}
