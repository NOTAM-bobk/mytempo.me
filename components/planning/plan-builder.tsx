"use client";

import { useMemo, useRef, useState, type FormEvent } from "react";
import {
  Bike,
  CalendarClock,
  CalendarRange,
  Footprints,
  Mountain,
  Sparkles,
  Trophy,
  Waves,
  type LucideIcon,
} from "lucide-react";
import { PlanCalendarAction } from "@/components/planning/plan-calendar-action";
import { PlanPreview } from "@/components/planning/plan-preview";
import { PlanningField } from "@/components/planning/planning-field";
import { PlanningStep } from "@/components/planning/planning-step";
import { usePlanCalendar } from "@/components/planning/use-plan-calendar";
import { Button } from "@/components/ui/button";
import { MascotBadge } from "@/components/ui/mascot";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { inputClassName } from "@/components/ui/secret-input";
import { useTodayKey } from "@/hooks/use-today-key";
import { useUnitSystem } from "@/hooks/use-unit-system";
import { distanceUnitLabel } from "@/lib/units";
import {
  LONG_RUN_DAY_OPTIONS,
  PLAN_GOAL_OPTIONS,
  PLAN_LEVEL_OPTIONS,
  PLAN_TEMPLATES,
  buildTrainingPlan,
  defaultPlanForm,
  getPlanTemplate,
  type PlanFormErrors,
  type PlanFormField,
  type PlanFormValues,
  type PlanGoal,
  type PlanTemplateId,
  type TrainingPlan,
} from "@/lib/plan-templates";
import { cn } from "@/lib/utils";

const FIELD_IDS: Record<PlanFormField, string> = {
  raceDate: "plan-raceDate",
  daysPerWeek: "plan-daysPerWeek",
  weeklyDistance: "plan-weeklyDistance",
  level: "plan-level",
  targetTime: "plan-targetTime",
  longRunDay: "plan-longRunDay",
  raceName: "plan-raceName",
};

const FIELD_ORDER: readonly PlanFormField[] = [
  "raceDate",
  "daysPerWeek",
  "weeklyDistance",
  "level",
  "targetTime",
  "longRunDay",
  "raceName",
];

function errorIdFor(field: PlanFormField): string {
  return `${FIELD_IDS[field]}-error`;
}

const TEMPLATE_ICONS: Record<PlanTemplateId, LucideIcon> = {
  mile: Footprints,
  "5k": Footprints,
  "10k": Footprints,
  "15k": Footprints,
  "10mile": Footprints,
  half: Footprints,
  marathon: Footprints,
  "50k": Mountain,
  cycling: Bike,
  century: Bike,
  swimming: Waves,
  "5k-swim": Waves,
  triathlon: Trophy,
  olympic: Trophy,
  "half-iron": Trophy,
  year: CalendarRange,
};

const WEEKLY_DISTANCE_HINTS: Partial<Record<PlanTemplateId, string>> = {
  cycling: "Average ride distance each week.",
  century: "Average ride distance each week.",
  swimming: "Average pool or open-water distance each week.",
  "5k-swim": "Average pool or open-water distance each week.",
  triathlon: "Total swim, bike, and run distance each week.",
  olympic: "Total swim, bike, and run distance each week.",
  "half-iron": "Total swim, bike, and run distance each week.",
};

/**
 * Race and event plan templates (1 mile to 50K trail, century rides, 1.5 km to
 * 5 km swims, and sprint to half-Ironman triathlons with bricks) with a short
 * form that scales the schedule to the athlete's date, weekly distance, and
 * level.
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
    // Keep the chosen goal when switching distance or sport.
    setOverride({
      ...defaultPlanForm(nextId, todayKey ?? "2000-01-01", unitSystem),
      goal: form.goal ?? "race",
    });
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

  const errorDescribedBy = (field: PlanFormField) =>
    errors[field] ? errorIdFor(field) : undefined;
  const isYearPlan = template.id === "year";
  const goal = form.goal ?? "race";
  const goalHint =
    PLAN_GOAL_OPTIONS.find((option) => option.value === goal)?.hint ?? "";

  return (
    <div className="space-y-4">
      <div className="overflow-hidden rounded-2xl surface-3d shadow-panel">
        <div className="space-y-6 px-5 py-5 sm:px-6 sm:py-6">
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
                Build a training plan
              </h2>
              <p className="mt-1 max-w-2xl text-sm leading-relaxed text-muted">
                Pick a sport, distance, and goal, then your date. We build the
                weeks, key sessions, cutback weeks, and taper.
              </p>
            </div>
            <MascotBadge
              pose="plan"
              size={52}
              className="ml-auto hidden shrink-0 sm:inline-grid"
            />
          </div>

          <PlanningStep step={1} title="Sport & distance">
            <div
              role="radiogroup"
              aria-labelledby="plan-template-label"
              className="grid grid-cols-2 gap-2.5 md:grid-cols-3 xl:grid-cols-4"
            >
              <span id="plan-template-label" className="sr-only">
                Sport and distance
              </span>
              {PLAN_TEMPLATES.map((option) => {
                const selected = option.id === templateId;
                const Icon = TEMPLATE_ICONS[option.id];
                return (
                  <button
                    key={option.id}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    onClick={() => selectTemplate(option.id)}
                    className={cn(
                      "flex flex-col items-start gap-1.5 rounded-xl border p-3 text-left transition-[border-color,background-color,box-shadow] duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring sm:p-3.5",
                      selected
                        ? "border-primary bg-primary-container/25 shadow-panel"
                        : "border-outline bg-surface hover:border-outline-strong hover:bg-surface-muted/60",
                    )}
                  >
                    <span className="flex w-full flex-wrap items-center justify-between gap-x-1.5 gap-y-1">
                      <span className="flex min-w-0 items-center gap-1.5">
                        <Icon
                          aria-hidden="true"
                          className={cn(
                            "size-3.5 shrink-0",
                            selected ? "text-primary" : "text-muted",
                          )}
                          strokeWidth={1.9}
                        />
                        <span className="min-w-0 break-words text-sm font-semibold leading-snug text-on-surface">
                          {option.name}
                        </span>
                      </span>
                      <span
                        className={cn(
                          "tnum shrink-0 whitespace-nowrap rounded-full px-1.5 py-0.5 text-[0.62rem] font-semibold",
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
            <p className="mt-2.5 text-xs leading-relaxed text-muted">
              {template.description} Plans run from {template.minWeeks} to{" "}
              {template.maxWeeks} weeks.
            </p>
          </PlanningStep>

          <PlanningStep step={2} title="Your goal">
            <span
              id="plan-goal-label"
              className="sr-only"
            >
              Main goal
            </span>
            <SegmentedControl
              name="plan-goal"
              labelledBy="plan-goal-label"
              value={goal}
              options={PLAN_GOAL_OPTIONS.map((option) => ({
                value: option.value,
                label: option.label,
              }))}
              onChange={(value) => update("goal", value as PlanGoal)}
            />
            <p className="mt-2 text-xs leading-relaxed text-muted">
              {goalHint}
            </p>
          </PlanningStep>

          <form
            ref={formRef}
            onSubmit={handleSubmit}
            noValidate
            aria-label="Personalize your training plan"
            className="border-t border-outline pt-6"
          >
            <PlanningStep
              step={3}
              title={isYearPlan ? "Plan details" : "Race details"}
            >
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                <PlanningField
                  label={isYearPlan ? "Goal date" : "Race date"}
                  htmlFor={FIELD_IDS.raceDate}
                  error={errors.raceDate}
                  errorId={errorIdFor("raceDate")}
                >
                  <input
                    id={FIELD_IDS.raceDate}
                    name="raceDate"
                    type="date"
                    value={form.raceDate}
                    min={todayKey ?? undefined}
                    onChange={(event) => update("raceDate", event.target.value)}
                    aria-invalid={errors.raceDate ? true : undefined}
                    aria-describedby={errorDescribedBy("raceDate")}
                    className={cn(
                      inputClassName(Boolean(errors.raceDate)),
                      "tnum",
                    )}
                  />
                </PlanningField>

                <PlanningField
                  label="Days per week"
                  htmlFor={FIELD_IDS.daysPerWeek}
                  error={errors.daysPerWeek}
                  errorId={errorIdFor("daysPerWeek")}
                >
                  <select
                    id={FIELD_IDS.daysPerWeek}
                    name="daysPerWeek"
                    value={form.daysPerWeek}
                    onChange={(event) =>
                      update("daysPerWeek", event.target.value)
                    }
                    aria-invalid={errors.daysPerWeek ? true : undefined}
                    aria-describedby={errorDescribedBy("daysPerWeek")}
                    className={inputClassName(Boolean(errors.daysPerWeek))}
                  >
                    {["3", "4", "5", "6"].map((value) => (
                      <option key={value} value={value}>
                        {value} days
                      </option>
                    ))}
                  </select>
                </PlanningField>

                <PlanningField
                  label={`${template.weeklyDistanceLabel} (${distanceUnit})`}
                  htmlFor={FIELD_IDS.weeklyDistance}
                  error={errors.weeklyDistance}
                  errorId={errorIdFor("weeklyDistance")}
                  hint={WEEKLY_DISTANCE_HINTS[template.id]}
                >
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
                    aria-describedby={errorDescribedBy("weeklyDistance")}
                    className={cn(
                      inputClassName(Boolean(errors.weeklyDistance)),
                      "tnum",
                    )}
                  />
                </PlanningField>

                <div>
                  <span
                    id={`${FIELD_IDS.level}-label`}
                    className="block text-xs font-semibold text-on-surface"
                  >
                    Training level
                  </span>
                  <div className="mt-1.5">
                    <SegmentedControl
                      name="plan-level"
                      labelledBy={`${FIELD_IDS.level}-label`}
                      value={form.level}
                      options={PLAN_LEVEL_OPTIONS}
                      onChange={(value) => update("level", value)}
                    />
                  </div>
                  {errors.level ? (
                    <p
                      id={errorIdFor("level")}
                      className="mt-1.5 text-xs font-medium text-error"
                    >
                      {errors.level}
                    </p>
                  ) : null}
                </div>

                <PlanningField
                  label="Goal time"
                  htmlFor={FIELD_IDS.targetTime}
                  error={errors.targetTime}
                  errorId={errorIdFor("targetTime")}
                  optional
                >
                  <input
                    id={FIELD_IDS.targetTime}
                    name="targetTime"
                    type="text"
                    inputMode="numeric"
                    value={form.targetTime}
                    onChange={(event) =>
                      update("targetTime", event.target.value)
                    }
                    placeholder={template.targetTimeExample}
                    autoComplete="off"
                    aria-invalid={errors.targetTime ? true : undefined}
                    aria-describedby={errorDescribedBy("targetTime")}
                    className={cn(
                      inputClassName(Boolean(errors.targetTime)),
                      "tnum",
                    )}
                  />
                </PlanningField>

                <PlanningField
                  label={template.longDayLabel}
                  htmlFor={FIELD_IDS.longRunDay}
                  error={errors.longRunDay}
                  errorId={errorIdFor("longRunDay")}
                >
                  <select
                    id={FIELD_IDS.longRunDay}
                    name="longRunDay"
                    value={form.longRunDay}
                    onChange={(event) =>
                      update("longRunDay", event.target.value)
                    }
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
                </PlanningField>

                <PlanningField
                  label={isYearPlan ? "Goal name" : "Race name"}
                  htmlFor={FIELD_IDS.raceName}
                  error={errors.raceName}
                  errorId={errorIdFor("raceName")}
                  hint="Optional. Used in the plan title."
                  optional
                >
                  <input
                    id={FIELD_IDS.raceName}
                    name="raceName"
                    type="text"
                    value={form.raceName ?? ""}
                    maxLength={80}
                    onChange={(event) =>
                      update("raceName", event.target.value)
                    }
                    placeholder={
                      isYearPlan ? "e.g. Spring 10K" : "e.g. Autumn half marathon"
                    }
                    autoComplete="off"
                    aria-invalid={errors.raceName ? true : undefined}
                    aria-describedby={errorDescribedBy("raceName")}
                    className={inputClassName(Boolean(errors.raceName))}
                  />
                </PlanningField>

                <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-outline bg-surface-muted/60 px-3.5 py-3 text-sm sm:col-span-2 xl:col-span-3">
                  <input
                    type="checkbox"
                    name="includeStrength"
                    checked={form.includeStrength === true}
                    onChange={(event) =>
                      update("includeStrength", event.target.checked)
                    }
                    className="mt-0.5 size-4 accent-[var(--primary)]"
                  />
                  <span>
                    <span className="block font-semibold text-on-surface">
                      Add strength & mobility sessions
                    </span>
                    <span className="mt-0.5 block text-xs leading-relaxed text-muted">
                      Adds one short 30 min general strength session each week.
                      It does not count toward your weekly distance.
                    </span>
                  </span>
                </label>
              </div>
            </PlanningStep>

            <div className="mt-6 border-t border-outline pt-5">
              <Button type="submit" disabled={!todayKey} className="h-10 px-5">
                <Sparkles
                  aria-hidden="true"
                  className="size-4"
                  strokeWidth={1.8}
                />
                Build my plan
              </Button>
            </div>
          </form>
        </div>
      </div>

      {plan ? (
        <PlanPreview
          plan={{
            title: plan.title,
            raceDate: plan.raceDate,
            endDateLabel: isYearPlan ? "Goal day" : "Race day",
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
    </div>
  );
}
