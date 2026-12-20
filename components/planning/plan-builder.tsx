"use client";

import { useMemo, useRef, useState, type FormEvent, type ReactNode } from "react";
import { CalendarClock, Sparkles } from "lucide-react";
import { PlanCalendarAction } from "@/components/planning/plan-calendar-action";
import { PlanPreview } from "@/components/planning/plan-preview";
import { usePlanCalendar } from "@/components/planning/use-plan-calendar";
import { Button } from "@/components/ui/button";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { inputClassName } from "@/components/ui/secret-input";
import { useTodayKey } from "@/hooks/use-today-key";
import { useUnitSystem } from "@/hooks/use-unit-system";
import { distanceUnitLabel } from "@/lib/units";
import {
  LONG_RUN_DAY_OPTIONS,
  PLAN_LEVEL_OPTIONS,
  PLAN_TEMPLATES,
  buildTrainingPlan,
  defaultPlanForm,
  getPlanTemplate,
  type PlanFormErrors,
  type PlanFormField,
  type PlanFormValues,
  type PlanTemplateId,
  type TrainingPlan,
} from "@/lib/plan-templates";
import { cn } from "@/lib/utils";

function Field({
  label,
  htmlFor,
  error,
  errorId,
  hint,
  optional = false,
  className,
  children,
}: {
  label: string;
  htmlFor?: string;
  error?: string;
  errorId?: string;
  hint?: string;
  optional?: boolean;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div className={className}>
      {htmlFor ? (
        <label
          htmlFor={htmlFor}
          className="flex items-baseline justify-between gap-2 text-xs font-semibold text-on-surface"
        >
          <span>{label}</span>
          {optional ? (
            <span className="text-[0.68rem] font-normal text-muted">
              Optional
            </span>
          ) : null}
        </label>
      ) : (
        <span className="flex items-baseline justify-between gap-2 text-xs font-semibold text-on-surface">
          <span>{label}</span>
          {optional ? (
            <span className="text-[0.68rem] font-normal text-muted">
              Optional
            </span>
          ) : null}
        </span>
      )}
      <div className="mt-1.5">{children}</div>
      {error ? (
        <p id={errorId} className="mt-1.5 text-xs font-medium text-error">
          {error}
        </p>
      ) : hint ? (
        <p id={errorId} className="mt-1.5 text-[0.68rem] leading-relaxed text-muted">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

const FIELD_IDS: Record<PlanFormField, string> = {
  raceDate: "plan-raceDate",
  daysPerWeek: "plan-daysPerWeek",
  weeklyDistance: "plan-weeklyDistance",
  level: "plan-level",
  targetTime: "plan-targetTime",
  longRunDay: "plan-longRunDay",
};

const FIELD_ORDER: readonly PlanFormField[] = [
  "raceDate",
  "daysPerWeek",
  "weeklyDistance",
  "level",
  "targetTime",
  "longRunDay",
];

function errorIdFor(field: PlanFormField): string {
  return `${FIELD_IDS[field]}-error`;
}

/**
 * Race plan templates (5K, 10K, half marathon, marathon) with a short form
 * that scales the schedule to the athlete's race date, mileage, and level.
 */
export function PlanBuilder({ canAddToCalendar }: { canAddToCalendar: boolean }) {
  const todayKey = useTodayKey();
  const unitSystem = useUnitSystem();
  const distanceUnit = distanceUnitLabel(unitSystem);
  const calendar = usePlanCalendar();
  const formRef = useRef<HTMLFormElement>(null);

  const [templateId, setTemplateId] = useState<PlanTemplateId>("10k");
  const [override, setOverride] = useState<PlanFormValues | null>(null);
  const [errors, setErrors] = useState<PlanFormErrors>({});
  const [plan, setPlan] = useState<TrainingPlan | null>(null);

  const template = getPlanTemplate(templateId);
  const baseForm = useMemo(
    () => defaultPlanForm(templateId, todayKey ?? "2000-01-01", unitSystem),
    [templateId, todayKey, unitSystem],
  );
  const form = override ?? baseForm;

  function clearResult() {
    setPlan(null);
    setErrors({});
    calendar.reset();
  }

  function selectTemplate(nextId: PlanTemplateId) {
    if (nextId === templateId) return;
    setTemplateId(nextId);
    setOverride(null);
    clearResult();
  }

  function update<K extends keyof PlanFormValues>(
    field: K,
    value: PlanFormValues[K],
  ) {
    setOverride({ ...form, [field]: value });
    setPlan(null);
    setErrors((previous) => {
      if (!(field in previous)) return previous;
      const next = { ...previous };
      delete next[field as PlanFormField];
      return next;
    });
    calendar.reset();
  }

  function focusField(field: PlanFormField) {
    window.requestAnimationFrame(() => {
      const element = formRef.current?.querySelector<HTMLElement>(
        `#${FIELD_IDS[field]}`,
      );
      const focusable =
        element instanceof HTMLInputElement ||
        element instanceof HTMLSelectElement
          ? element
          : element?.querySelector<HTMLElement>("input, select");
      focusable?.focus();
    });
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!todayKey) return;
    const result = buildTrainingPlan(
      { ...form, templateId },
      { today: todayKey, units: unitSystem },
    );
    if (!result.ok) {
      setErrors(result.errors);
      setPlan(null);
      calendar.reset();
      const firstField = FIELD_ORDER.find((field) => result.errors[field]);
      if (firstField) focusField(firstField);
      return;
    }
    setErrors({});
    setPlan(result.plan);
    calendar.reset();
  }

  const errorDescribedBy = (field: PlanFormField, hint?: string) =>
    errors[field] || hint ? errorIdFor(field) : undefined;

  return (
    <section aria-labelledby="race-plan-heading" className="space-y-4">
      <div className="overflow-hidden rounded-xl border border-outline bg-surface shadow-panel">
        <div className="space-y-5 px-5 py-5 sm:px-6 sm:py-6">
          <div className="flex items-start gap-3">
            <span
              aria-hidden="true"
              className="hidden size-10 shrink-0 place-items-center rounded-xl bg-primary-container text-on-primary-container sm:grid"
            >
              <CalendarClock className="size-5" strokeWidth={1.8} />
            </span>
            <div className="min-w-0">
              <h2
                id="race-plan-heading"
                className="display-title text-[1.3rem] text-on-surface"
              >
                Plan for a race
              </h2>
              <p className="mt-1 max-w-2xl text-sm leading-relaxed text-muted">
                Pick a distance, add your race date and training details, and
                get a week-by-week plan with quality days, long runs, cutback
                weeks, and a taper.
              </p>
            </div>
          </div>

          <div>
            <p
              id="plan-template-label"
              className="text-xs font-semibold text-on-surface"
            >
              Race distance
            </p>
            <div
              role="radiogroup"
              aria-labelledby="plan-template-label"
              className="mt-2 grid grid-cols-2 gap-2.5 lg:grid-cols-4"
            >
              {PLAN_TEMPLATES.map((option) => {
                const selected = option.id === templateId;
                return (
                  <button
                    key={option.id}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    onClick={() => selectTemplate(option.id)}
                    className={cn(
                      "flex flex-col items-start gap-1.5 rounded-xl border p-3.5 text-left transition-[border-color,background-color,box-shadow] duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary",
                      selected
                        ? "border-primary bg-primary-container/25 shadow-panel"
                        : "border-outline bg-surface hover:border-outline-strong hover:bg-surface-muted/60",
                    )}
                  >
                    <span className="flex w-full items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-on-surface">
                        {option.name}
                      </span>
                      <span
                        className={cn(
                          "tnum rounded-full px-2 py-0.5 text-[0.65rem] font-semibold",
                          selected
                            ? "bg-primary text-on-primary"
                            : "bg-surface-muted text-muted",
                        )}
                      >
                        {option.defaultWeeks} wk
                      </span>
                    </span>
                    <span className="text-xs leading-relaxed text-muted">
                      {option.tagline}
                    </span>
                  </button>
                );
              })}
            </div>
            <p className="mt-2 text-xs leading-relaxed text-muted">
              {template.description} From {template.minWeeks} weeks up to{" "}
              {template.maxWeeks} weeks.
            </p>
          </div>

          <form
            ref={formRef}
            onSubmit={handleSubmit}
            noValidate
            aria-label="Personalize your race plan"
            className="space-y-4 border-t border-outline pt-5"
          >
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              <Field
                label="Race date"
                htmlFor={FIELD_IDS.raceDate}
                error={errors.raceDate}
                errorId={errorIdFor("raceDate")}
                hint="Plan starts today and ends on race day."
              >
                <input
                  id={FIELD_IDS.raceDate}
                  name="raceDate"
                  type="date"
                  value={form.raceDate}
                  min={todayKey ?? undefined}
                  onChange={(event) => update("raceDate", event.target.value)}
                  aria-invalid={errors.raceDate ? true : undefined}
                  aria-describedby={errorDescribedBy(
                    "raceDate",
                    "Plan starts today and ends on race day.",
                  )}
                  className={cn(inputClassName(Boolean(errors.raceDate)), "tnum")}
                />
              </Field>

              <Field
                label="Days per week"
                htmlFor={FIELD_IDS.daysPerWeek}
                error={errors.daysPerWeek}
                errorId={errorIdFor("daysPerWeek")}
                hint="3 to 6 training days, including the long run."
              >
                <select
                  id={FIELD_IDS.daysPerWeek}
                  name="daysPerWeek"
                  value={form.daysPerWeek}
                  onChange={(event) => update("daysPerWeek", event.target.value)}
                  aria-invalid={errors.daysPerWeek ? true : undefined}
                  aria-describedby={errorDescribedBy(
                    "daysPerWeek",
                    "3 to 6 training days, including the long run.",
                  )}
                  className={inputClassName(Boolean(errors.daysPerWeek))}
                >
                  {["3", "4", "5", "6"].map((value) => (
                    <option key={value} value={value}>
                      {value} days
                    </option>
                  ))}
                </select>
              </Field>

              <Field
                label="Current weekly distance"
                htmlFor={FIELD_IDS.weeklyDistance}
                error={errors.weeklyDistance}
                errorId={errorIdFor("weeklyDistance")}
                hint="Roughly how far you run in a normal week."
              >
                <div className="relative">
                  <input
                    id={FIELD_IDS.weeklyDistance}
                    name="weeklyDistance"
                    type="number"
                    inputMode="decimal"
                    min="1"
                    max="500"
                    step="any"
                    value={form.weeklyDistance}
                    onChange={(event) =>
                      update("weeklyDistance", event.target.value)
                    }
                    aria-invalid={errors.weeklyDistance ? true : undefined}
                    aria-describedby={errorDescribedBy(
                      "weeklyDistance",
                      "Roughly how far you run in a normal week.",
                    )}
                    className={cn(
                      inputClassName(Boolean(errors.weeklyDistance)),
                      "tnum pr-12",
                    )}
                  />
                  <span className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-xs font-medium text-muted">
                    {distanceUnit}
                  </span>
                </div>
              </Field>

              <Field label="Training level" error={errors.level}>
                <SegmentedControl
                  name="plan-level"
                  labelledBy={`${FIELD_IDS.level}-label`}
                  value={form.level}
                  options={PLAN_LEVEL_OPTIONS}
                  onChange={(value) => update("level", value)}
                />
                <span id={`${FIELD_IDS.level}-label`} className="sr-only">
                  Training level
                </span>
              </Field>

              <Field
                label="Goal time"
                htmlFor={FIELD_IDS.targetTime}
                error={errors.targetTime}
                errorId={errorIdFor("targetTime")}
                hint={`For example ${template.targetTimeExample}. Adds a race-day target to your plan.`}
                optional
              >
                <input
                  id={FIELD_IDS.targetTime}
                  name="targetTime"
                  type="text"
                  inputMode="numeric"
                  value={form.targetTime}
                  onChange={(event) => update("targetTime", event.target.value)}
                  placeholder={template.targetTimeExample}
                  autoComplete="off"
                  aria-invalid={errors.targetTime ? true : undefined}
                  aria-describedby={errorDescribedBy(
                    "targetTime",
                    `For example ${template.targetTimeExample}. Adds a race-day target to your plan.`,
                  )}
                  className={cn(
                    inputClassName(Boolean(errors.targetTime)),
                    "tnum",
                  )}
                />
              </Field>

              <Field
                label="Long-run day"
                htmlFor={FIELD_IDS.longRunDay}
                error={errors.longRunDay}
                errorId={errorIdFor("longRunDay")}
              >
                <select
                  id={FIELD_IDS.longRunDay}
                  name="longRunDay"
                  value={form.longRunDay}
                  onChange={(event) => update("longRunDay", event.target.value)}
                  aria-invalid={errors.longRunDay ? true : undefined}
                  aria-describedby={errorDescribedBy("longRunDay")}
                  className={inputClassName(Boolean(errors.longRunDay))}
                >
                  {LONG_RUN_DAY_OPTIONS.map((option) => (
                    <option key={option.value} value={String(option.value)}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </Field>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <Button type="submit" disabled={!todayKey} className="h-10 px-5">
                <Sparkles aria-hidden="true" className="size-4" strokeWidth={1.8} />
                Build my plan
              </Button>
              <p className="text-xs text-muted">
                Plans are a guide. Skip or swap a session when you feel run
                down.
              </p>
            </div>
          </form>
        </div>
      </div>

      {plan ? (
        <PlanPreview
          plan={{
            title: plan.title,
            raceDate: plan.raceDate,
            weeks: plan.weeks,
            notes: plan.notes,
          }}
          unitSystem={unitSystem}
          footer={
            <PlanCalendarAction
              canAdd={canAddToCalendar}
              weeks={plan.weeks}
              planTitle={plan.title}
              calendar={calendar}
            />
          }
        />
      ) : null}
    </section>
  );
}
