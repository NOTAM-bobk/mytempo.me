"use client";

import { useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { LoaderCircle, Sparkles, WandSparkles } from "lucide-react";
import { PlanCalendarAction } from "@/components/planning/plan-calendar-action";
import { PlanPreview } from "@/components/planning/plan-preview";
import { PlanningStep } from "@/components/planning/planning-step";
import { usePlanCalendar } from "@/components/planning/use-plan-calendar";
import { usePreferences } from "@/components/providers/preferences-provider";
import { Button } from "@/components/ui/button";
import { InlineAlert } from "@/components/ui/inline-alert";
import { MascotBadge } from "@/components/ui/mascot";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { inputClassName } from "@/components/ui/secret-input";
import { useTodayKey } from "@/hooks/use-today-key";
import { useUnitSystem } from "@/hooks/use-unit-system";
import { ApiClientError, apiJson } from "@/lib/api-client";
import {
  AI_PLAN_PROMPT_SUGGESTIONS,
  type AiTrainingPlan,
} from "@/lib/ai/plan";
import {
  PLAN_GOAL_OPTIONS,
  type PlanGoal,
} from "@/lib/plan-templates";
import { cn } from "@/lib/utils";

const PROMPT_MAX_LENGTH = 2_000;
const PROMPT_SUGGESTIONS = AI_PLAN_PROMPT_SUGGESTIONS.slice(0, 4);

/**
 * Prompt area where the athlete describes a plan in their own words. The
 * server route calls the configured AI provider, or returns a deterministic
 * demo plan when signed in with demo data.
 */
export function AiPlanBuilder({
  canAddToCalendar,
}: {
  canAddToCalendar: boolean;
}) {
  const todayKey = useTodayKey();
  const unitSystem = useUnitSystem();
  const { preferences } = usePreferences();
  const calendar = usePlanCalendar();
  const promptRef = useRef<HTMLTextAreaElement>(null);

  const [prompt, setPrompt] = useState("");
  const [raceDate, setRaceDate] = useState("");
  const [daysPerWeek, setDaysPerWeek] = useState("");
  const [goal, setGoal] = useState<PlanGoal>("race");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [needsAiKey, setNeedsAiKey] = useState(false);
  const [plan, setPlan] = useState<AiTrainingPlan | null>(null);
  const [demo, setDemo] = useState(false);

  function clearResult() {
    setPlan(null);
    setDemo(false);
    setError(null);
    setNeedsAiKey(false);
    calendar.reset();
  }

  function handlePromptChange(value: string) {
    setPrompt(value);
    if (error) setError(null);
    if (plan) clearResult();
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !todayKey) return;
    const trimmed = prompt.trim();
    if (trimmed.length < 5) {
      setError("Describe the plan you want in a few words.");
      promptRef.current?.focus();
      return;
    }

    setBusy(true);
    setError(null);
    setNeedsAiKey(false);
    setPlan(null);
    setDemo(false);
    calendar.reset();

    try {
      const data = await apiJson<{ plan: AiTrainingPlan; demo: boolean }>(
        "/api/ai/plan",
        {
          method: "POST",
          body: JSON.stringify({
            prompt: trimmed,
            today: todayKey,
            units: unitSystem,
            weekStartsOn: preferences.firstDayOfWeek,
            goal,
            ...(raceDate ? { raceDate } : {}),
            ...(daysPerWeek ? { daysPerWeek: Number(daysPerWeek) } : {}),
          }),
        },
      );
      setPlan(data.plan);
      setDemo(Boolean(data.demo));
    } catch (caught) {
      if (caught instanceof ApiClientError) {
        setError(caught.message);
        setNeedsAiKey(caught.code === "ai_not_configured");
      } else {
        setError("Could not build your AI plan. Try again.");
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="overflow-hidden rounded-2xl surface-3d shadow-panel">
        <form
          onSubmit={handleSubmit}
          noValidate
          aria-label="Plan with AI"
          className="space-y-6 px-5 py-5 sm:px-6 sm:py-6"
        >
          <div className="flex items-start gap-3">
            <span
              aria-hidden="true"
              className="hidden size-10 shrink-0 place-items-center rounded-xl bg-secondary-container/70 text-on-secondary-container sm:grid"
            >
              <WandSparkles className="size-5" strokeWidth={1.8} />
            </span>
            <div className="min-w-0">
              <h2
                id="ai-plan-heading"
                className="display-title text-[1.3rem] text-on-surface"
              >
                Plan with AI
              </h2>
              <p className="mt-1 max-w-2xl text-sm leading-relaxed text-muted">
                Describe your goal in your own words. AI turns it into a
                week-by-week plan.
              </p>
            </div>
            <MascotBadge
              pose="plan"
              size={52}
              className="ml-auto hidden shrink-0 sm:inline-grid"
            />
          </div>

          <PlanningStep step={1} title="Describe your plan">
            <label htmlFor="ai-plan-prompt" className="sr-only">
              What should the plan do for you?
            </label>
            <textarea
              ref={promptRef}
              id="ai-plan-prompt"
              name="prompt"
              rows={4}
              maxLength={PROMPT_MAX_LENGTH}
              value={prompt}
              disabled={busy}
              onChange={(event) => handlePromptChange(event.target.value)}
              placeholder="e.g. Build me an 8-week 10K plan with 4 runs a week, long run on Sunday, and a goal under 50 minutes."
              aria-invalid={error && prompt.trim().length < 5 ? true : undefined}
              aria-describedby={error ? "ai-plan-error" : undefined}
              className={inputClassName(
                Boolean(error && prompt.trim().length < 5),
                "h-auto min-h-[6.5rem] resize-y py-3 leading-relaxed",
              )}
            />
            <div className="mt-2.5 flex flex-wrap gap-1.5">
              {PROMPT_SUGGESTIONS.map((suggestion) => (
                <button
                  key={suggestion}
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    setPrompt(suggestion);
                    if (plan) clearResult();
                    else setError(null);
                  }}
                  className="rounded-full border border-outline bg-surface px-2.5 py-1 text-[0.7rem] font-medium text-muted transition-colors duration-150 hover:border-outline-strong hover:bg-surface-muted hover:text-on-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:opacity-60"
                >
                  {suggestion}
                </button>
              ))}
            </div>
          </PlanningStep>

          <PlanningStep
            step={2}
            title="Details"
            description="Optional"
            className="border-t border-outline pt-6"
          >
            <div className="grid gap-4 sm:grid-cols-2 lg:max-w-xl">
              <div className="sm:col-span-2">
                <span
                  id="ai-plan-goal-label"
                  className="block text-xs font-semibold text-on-surface"
                >
                  Main goal
                </span>
                <div className="mt-1.5">
                  <SegmentedControl
                    name="ai-plan-goal"
                    labelledBy="ai-plan-goal-label"
                    value={goal}
                    options={PLAN_GOAL_OPTIONS.map((option) => ({
                      value: option.value,
                      label: option.label,
                    }))}
                    onChange={(value) => {
                      setGoal(value);
                      if (plan) clearResult();
                    }}
                    disabled={busy}
                  />
                </div>
              </div>
              <div>
                <label
                  htmlFor="ai-plan-race-date"
                  className="block text-xs font-semibold text-on-surface"
                >
                  Race date
                </label>
                <input
                  id="ai-plan-race-date"
                  name="raceDate"
                  type="date"
                  value={raceDate}
                  min={todayKey ?? undefined}
                  disabled={busy}
                  onChange={(event) => {
                    setRaceDate(event.target.value);
                    if (plan) clearResult();
                  }}
                  className={cn(inputClassName(false), "tnum mt-1.5")}
                />
              </div>
              <div>
                <label
                  htmlFor="ai-plan-days"
                  className="block text-xs font-semibold text-on-surface"
                >
                  Days per week
                </label>
                <select
                  id="ai-plan-days"
                  name="daysPerWeek"
                  value={daysPerWeek}
                  disabled={busy}
                  onChange={(event) => {
                    setDaysPerWeek(event.target.value);
                    if (plan) clearResult();
                  }}
                  className={cn(inputClassName(false), "mt-1.5")}
                >
                  <option value="">Let AI decide</option>
                  {["3", "4", "5", "6"].map((value) => (
                    <option key={value} value={value}>
                      {value} days
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </PlanningStep>

          {error ? (
            <div id="ai-plan-error">
              <InlineAlert tone="error">
                {error}
                {needsAiKey ? (
                  <>
                    {" "}
                    <Link
                      href="/settings"
                      className="font-semibold underline underline-offset-2"
                    >
                      Open settings
                    </Link>
                  </>
                ) : null}
              </InlineAlert>
            </div>
          ) : null}

          <div className="border-t border-outline pt-5">
            <Button
              type="submit"
              disabled={busy || !todayKey || prompt.trim().length === 0}
              className="h-10 px-5"
            >
              {busy ? (
                <LoaderCircle
                  aria-hidden="true"
                  className="size-4 animate-spin motion-reduce:animate-none"
                  strokeWidth={1.75}
                />
              ) : (
                <Sparkles
                  aria-hidden="true"
                  className="size-4"
                  strokeWidth={1.8}
                />
              )}
              {busy ? "Building plan..." : "Generate plan"}
            </Button>
          </div>
        </form>
      </div>

      {plan ? (
        <PlanPreview
          plan={{
            title: plan.title,
            summary: plan.summary,
            raceDate: plan.raceDate,
            weeks: plan.weeks,
            notes: plan.notes,
          }}
          unitSystem={unitSystem}
          footer={
            <div className="space-y-2">
              {demo ? (
                <p className="text-xs leading-relaxed text-muted">
                  Demo plan: built from your prompt without calling an AI
                  provider.
                </p>
              ) : null}
              <PlanCalendarAction
                canAdd={canAddToCalendar}
                weeks={plan.weeks}
                planTitle={plan.title}
                calendar={calendar}
              />
            </div>
          }
        />
      ) : null}
    </div>
  );
}
