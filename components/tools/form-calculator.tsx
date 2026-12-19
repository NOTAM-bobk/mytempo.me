"use client";

import { useState } from "react";
import { Activity } from "lucide-react";
import { inputClassName } from "@/components/ui/secret-input";
import { trainingForm, type TrainingFormZone } from "@/lib/tools";
import { cn } from "@/lib/utils";

const ZONE_STYLES: Record<TrainingFormZone["id"], string> = {
  transition: "bg-secondary-container text-on-secondary-container",
  fresh: "bg-secondary-container text-on-secondary-container",
  neutral: "bg-primary-container text-on-primary-container",
  fatigued: "bg-tertiary-container text-on-tertiary-container",
  "high-risk": "bg-error-container text-on-error-container",
};

const ZONE_BANDS: readonly {
  label: string;
  range: string;
  tone: string;
}[] = [
  { label: "Very fresh", range: "+25 and above", tone: "bg-secondary" },
  { label: "Fresh", range: "+5 to +25", tone: "bg-secondary/70" },
  { label: "Neutral", range: "−10 to +5", tone: "bg-primary" },
  { label: "Fatigued", range: "−30 to −10", tone: "bg-tertiary" },
  { label: "High risk", range: "Below −30", tone: "bg-error" },
];

function parseNumber(value: string): number | null {
  const parsed = Number(value.trim().replace(",", "."));
  return value.trim() !== "" && Number.isFinite(parsed) && parsed >= 0
    ? parsed
    : null;
}

function formatSigned(value: number, digits = 1): string {
  const rounded = Number(value.toFixed(digits));
  return `${rounded > 0 ? "+" : ""}${rounded.toFixed(digits)}`;
}

export function FormCalculator() {
  const [ctl, setCtl] = useState("50");
  const [atl, setAtl] = useState("50");

  const fitness = parseNumber(ctl);
  const fatigue = parseNumber(atl);
  const result =
    fitness !== null && fatigue !== null
      ? trainingForm(fitness, fatigue)
      : null;

  const markerPercent =
    result !== null
      ? Math.min(100, Math.max(0, ((result.tsb + 40) / 80) * 100))
      : 50;

  return (
    <section
      aria-labelledby="form-heading"
      className="rounded-xl border border-outline bg-surface p-4 shadow-panel sm:p-6"
    >
      <div className="flex items-start gap-3">
        <span
          aria-hidden="true"
          className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary-container text-on-primary-container"
        >
          <Activity className="size-5" strokeWidth={1.75} />
        </span>
        <div className="min-w-0">
          <h2
            id="form-heading"
            className="display-title text-[1.35rem] text-on-surface"
          >
            Training form
          </h2>
          <p className="mt-0.5 text-sm text-muted">
            Form is fitness (CTL) minus fatigue (ATL). Find both on your
            intervals.icu fitness page or in the day details on your calendar.
          </p>
        </div>
      </div>

      <div className="mt-5 grid gap-4 sm:grid-cols-2">
        <div>
          <label
            htmlFor="form-ctl"
            className="block text-sm font-medium text-on-surface"
          >
            Fitness (CTL)
          </label>
          <input
            id="form-ctl"
            type="number"
            inputMode="decimal"
            min="0"
            step="0.1"
            value={ctl}
            onChange={(event) => setCtl(event.target.value)}
            aria-invalid={fitness === null ? true : undefined}
            className={inputClassName(fitness === null, "mt-1.5")}
          />
          <p className="mt-1.5 text-xs text-muted">
            Your 42-day training load.
          </p>
        </div>
        <div>
          <label
            htmlFor="form-atl"
            className="block text-sm font-medium text-on-surface"
          >
            Fatigue (ATL)
          </label>
          <input
            id="form-atl"
            type="number"
            inputMode="decimal"
            min="0"
            step="0.1"
            value={atl}
            onChange={(event) => setAtl(event.target.value)}
            aria-invalid={fatigue === null ? true : undefined}
            className={inputClassName(fatigue === null, "mt-1.5")}
          />
          <p className="mt-1.5 text-xs text-muted">Your 7-day training load.</p>
        </div>
      </div>

      {result === null ? (
        <p role="status" className="mt-5 border-t border-outline pt-4 text-sm text-muted">
          Enter fitness and fatigue as numbers of zero or more.
        </p>
      ) : (
        <>
          <div className="mt-5 grid gap-4 border-t border-outline pt-5 sm:grid-cols-[minmax(0,auto)_minmax(0,1fr)] sm:items-center sm:gap-8">
            <div>
              <p className="text-xs font-medium text-muted">Training form</p>
              <p className="display-number tnum mt-1 text-[clamp(2.4rem,8vw,3.25rem)] leading-none text-on-surface">
                {formatSigned(result.tsb)}
              </p>
              <span
                className={cn(
                  "mt-2.5 inline-flex rounded-full px-2.5 py-1 text-xs font-medium leading-none",
                  ZONE_STYLES[result.zone.id],
                )}
              >
                {result.zone.label}
              </span>
            </div>
            <div>
              <p className="text-sm leading-relaxed text-on-surface">
                {result.zone.advice}
              </p>
              {result.ratioPercent !== null ? (
                <p className="tnum mt-2 text-xs text-muted">
                  Form is {formatSigned(result.ratioPercent, 0)}% of fitness
                  (CTL).
                </p>
              ) : null}
            </div>
          </div>

          <div className="mt-5">
            <div
              aria-hidden="true"
              className="relative h-2.5 rounded-full bg-surface-high"
            >
              <span
                className={cn(
                  "absolute top-1/2 size-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-surface shadow-panel",
                  result.tsb >= 5
                    ? "bg-secondary"
                    : result.tsb >= -10
                      ? "bg-primary"
                      : result.tsb >= -30
                        ? "bg-tertiary"
                        : "bg-error",
                )}
                style={{ left: `${markerPercent}%` }}
              />
            </div>
            <div className="tnum mt-1.5 flex justify-between text-[0.68rem] text-muted">
              <span>−40</span>
              <span>0</span>
              <span>+40</span>
            </div>
          </div>

          <dl className="mt-5 grid gap-2 border-t border-outline pt-4 sm:grid-cols-2 lg:grid-cols-5">
            {ZONE_BANDS.map((band) => (
              <div key={band.label} className="flex items-start gap-2">
                <span
                  aria-hidden="true"
                  className={cn("mt-1 size-2 shrink-0 rounded-full", band.tone)}
                />
                <div className="min-w-0">
                  <dt className="text-xs font-medium text-on-surface">
                    {band.label}
                  </dt>
                  <dd className="tnum text-[0.68rem] text-muted">{band.range}</dd>
                </div>
              </div>
            ))}
          </dl>
        </>
      )}
    </section>
  );
}
