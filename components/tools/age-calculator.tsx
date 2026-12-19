"use client";

import { useState } from "react";
import { HeartPulse } from "lucide-react";
import { inputClassName } from "@/components/ui/secret-input";
import { getZoneColorClass, heartRateByAge } from "@/lib/tools";
import { cn } from "@/lib/utils";

function parseOptionalNumber(value: string): number | null | "invalid" {
  const trimmed = value.trim();
  if (!trimmed) return null;
  const parsed = Number(trimmed.replace(",", "."));
  return Number.isFinite(parsed) && parsed > 0 ? parsed : "invalid";
}

export function AgeCalculator() {
  const [ageInput, setAgeInput] = useState("35");
  const [restingInput, setRestingInput] = useState("");

  const parsedAge = parseOptionalNumber(ageInput);
  const age =
    typeof parsedAge === "number" ? Math.round(parsedAge) : null;
  const parsedResting = parseOptionalNumber(restingInput);
  const restingHr =
    typeof parsedResting === "number" ? Math.round(parsedResting) : null;
  const restingInvalid = parsedResting === "invalid";

  const result =
    age !== null && !restingInvalid
      ? heartRateByAge(age, restingHr)
      : null;

  return (
    <section
      aria-labelledby="age-heading"
      className="rounded-xl border border-outline bg-surface p-4 shadow-panel sm:p-6"
    >
      <div className="flex items-start gap-3">
        <span
          aria-hidden="true"
          className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary-container text-on-primary-container"
        >
          <HeartPulse className="size-5" strokeWidth={1.75} />
        </span>
        <div className="min-w-0">
          <h2
            id="age-heading"
            className="display-title text-[1.35rem] text-on-surface"
          >
            Max heart rate &amp; zones by age
          </h2>
          <p className="mt-0.5 text-sm text-muted">
            Estimate your max heart rate from your age and get five training
            zones. Add a resting heart rate to use the Karvonen method.
          </p>
        </div>
      </div>

      <div className="mt-5 grid gap-4 sm:grid-cols-2">
        <div>
          <label
            htmlFor="age-years"
            className="block text-sm font-medium text-on-surface"
          >
            Age
          </label>
          <input
            id="age-years"
            type="number"
            inputMode="numeric"
            min="5"
            max="100"
            step="1"
            value={ageInput}
            onChange={(event) => setAgeInput(event.target.value)}
            aria-invalid={age === null ? true : undefined}
            className={inputClassName(age === null, "mt-1.5")}
          />
          <p className="mt-1.5 text-xs text-muted">Between 5 and 100 years.</p>
        </div>
        <div>
          <label
            htmlFor="age-resting"
            className="block text-sm font-medium text-on-surface"
          >
            Resting heart rate (optional)
          </label>
          <input
            id="age-resting"
            type="number"
            inputMode="numeric"
            min="25"
            max="120"
            step="1"
            placeholder="e.g. 55"
            value={restingInput}
            onChange={(event) => setRestingInput(event.target.value)}
            aria-invalid={restingInvalid ? true : undefined}
            aria-describedby="age-resting-hint"
            className={inputClassName(
              restingInvalid || (restingHr !== null && result === null),
              "mt-1.5",
            )}
          />
          <p id="age-resting-hint" className="mt-1.5 text-xs text-muted">
            In beats per minute, taken after waking.
          </p>
        </div>
      </div>

      {result === null ? (
        <p role="status" className="mt-5 border-t border-outline pt-4 text-sm text-muted">
          Enter an age from 5 to 100. If you add a resting heart rate, keep it
          below your estimated max heart rate.
        </p>
      ) : (
        <>
          <div className="mt-5 flex flex-wrap items-end justify-between gap-x-8 gap-y-4 border-t border-outline pt-5">
            <div>
              <p className="text-xs font-medium text-muted">
                Estimated max heart rate
              </p>
              <p className="display-number tnum mt-1 text-[clamp(2.4rem,8vw,3.25rem)] leading-none text-on-surface">
                {result.maxHr}
                <span className="ml-1.5 text-sm font-medium text-muted">
                  bpm
                </span>
              </p>
              <p className="mt-1.5 text-xs text-muted">
                Tanaka formula at age {result.age}
              </p>
            </div>
            <dl className="flex flex-wrap gap-2">
              {result.estimates.map((estimate) => (
                <div
                  key={estimate.id}
                  className={cn(
                    "rounded-lg border px-3 py-2",
                    estimate.id === "tanaka"
                      ? "border-outline-strong bg-surface-muted/60"
                      : "border-outline bg-surface",
                  )}
                >
                  <dt className="text-[0.68rem] font-medium text-muted">
                    {estimate.label}
                  </dt>
                  <dd className="tnum mt-0.5 text-sm font-semibold text-on-surface">
                    {estimate.bpm} bpm
                  </dd>
                  <dd className="tnum text-[0.65rem] text-muted">
                    {estimate.detail}
                  </dd>
                </div>
              ))}
            </dl>
          </div>

          <div className="mt-5 border-t border-outline pt-4">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h3 className="text-sm font-semibold text-on-surface">
                Heart-rate zones
              </h3>
              <p className="text-xs text-muted">
                {result.method === "karvonen"
                  ? `Karvonen method with resting HR ${result.restingHr} bpm`
                  : "Percent of max heart rate"}
              </p>
            </div>
            <ol className="mt-3 space-y-2">
              {result.zones.map((zone) => (
                <li
                  key={zone.zone}
                  className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 rounded-lg border border-outline bg-surface-muted/30 px-3 py-2.5"
                >
                  <span className="flex items-center gap-2">
                    <span
                      aria-hidden="true"
                      className={cn(
                        "size-2.5 shrink-0 rounded-full",
                        getZoneColorClass(zone.zone),
                      )}
                    />
                    <span className="text-xs font-semibold text-on-surface">
                      Z{zone.zone}
                    </span>
                  </span>
                  <span className="min-w-0 truncate text-xs text-muted">
                    {zone.name}{" "}
                    <span className="tnum">
                      · {zone.lowerPercent}–{zone.upperPercent}%
                    </span>
                  </span>
                  <span className="tnum text-right text-xs font-semibold text-on-surface">
                    {zone.lowerBpm}–{zone.upperBpm} bpm
                  </span>
                </li>
              ))}
            </ol>
            <p className="mt-3 text-xs leading-relaxed text-muted">
              Estimates are a guide, not a lab test. A field test or a threshold
              test gives a more exact max heart rate.
            </p>
          </div>
        </>
      )}
    </section>
  );
}
