"use client";

import { useMemo, useState } from "react";
import { usePreferences } from "@/components/providers/preferences-provider";
import { buttonClassName } from "@/components/ui/button";
import { InlineAlert } from "@/components/ui/inline-alert";
import { useSportSettings } from "@/hooks/use-tools-data";
import {
  HR_ZONE_COUNT,
  HR_ZONE_UPPER_COUNT,
  formatHrZoneRange,
  hrZoneSettingsSchema,
  standardHrZoneUpper,
  suggestHrZones,
  type HrZoneSettings,
} from "@/lib/hr-zones";
import { cn } from "@/lib/utils";

const DEFAULT_MAX_HR = 185;

type Draft = {
  maxHr: string;
  restingHr: string;
  upper: string[];
};

type Feedback = { tone: "success" | "error"; text: string };

function draftFromSettings(settings: HrZoneSettings): Draft {
  return {
    maxHr: String(settings.maxHr),
    restingHr: settings.restingHr === null ? "" : String(settings.restingHr),
    upper: settings.upper.map(String),
  };
}

function parseDraftMaxHr(value: string): number | null {
  const parsed = Number(value.trim());
  if (!Number.isInteger(parsed) || parsed < 100 || parsed > 250) return null;
  return parsed;
}

function parseDraft(
  draft: Draft,
): { ok: true; settings: HrZoneSettings } | { ok: false; error: string } {
  const maxHrText = draft.maxHr.trim();
  const maxHr = Number(maxHrText);
  if (
    maxHrText === "" ||
    !Number.isInteger(maxHr) ||
    maxHr < 100 ||
    maxHr > 250
  ) {
    return {
      ok: false,
      error: "Max HR must be a whole number from 100 to 250 bpm.",
    };
  }
  const restingText = draft.restingHr.trim();
  const restingHr = restingText === "" ? null : Number(restingText);
  if (
    restingHr !== null &&
    (!Number.isInteger(restingHr) || restingHr < 30 || restingHr > 120)
  ) {
    return {
      ok: false,
      error:
        "Resting HR must be a whole number from 30 to 120 bpm, or leave it empty.",
    };
  }
  const upper: number[] = [];
  for (let index = 0; index < HR_ZONE_UPPER_COUNT; index += 1) {
    const text = draft.upper[index]?.trim() ?? "";
    const value = Number(text);
    if (
      text === "" ||
      !Number.isInteger(value) ||
      value < 60 ||
      value > 249
    ) {
      return {
        ok: false,
        error: `Enter the top of Zone ${index + 1} as a whole number from 60 to 249 bpm.`,
      };
    }
    if (index > 0 && value <= upper[index - 1]!) {
      return {
        ok: false,
        error: `Zone ${index + 1} must end above Zone ${index}.`,
      };
    }
    upper.push(value);
  }
  const parsed = hrZoneSettingsSchema.safeParse({ maxHr, restingHr, upper });
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Check your heart-rate zones.",
    };
  }
  return { ok: true, settings: parsed.data };
}

const INPUT_CLASS =
  "tnum mt-1.5 h-10 w-full rounded-xl border border-outline bg-surface px-3 text-sm text-on-surface outline-none transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary";

function HrZonesEditor({
  settings,
  customActive,
  feedback,
  onFeedback,
  onSave,
  onReset,
}: {
  settings: HrZoneSettings;
  customActive: boolean;
  feedback: Feedback | null;
  onFeedback: (feedback: Feedback | null) => void;
  onSave: (settings: HrZoneSettings) => void;
  onReset: () => void;
}) {
  const [draft, setDraft] = useState<Draft>(() => draftFromSettings(settings));
  const parsedDraft = parseDraft(draft);
  const previewUpper = parsedDraft.ok ? parsedDraft.settings.upper : settings.upper;

  function updateDraft(patch: Partial<Draft>) {
    setDraft((previous) => ({ ...previous, ...patch }));
    onFeedback(null);
  }

  function updateUpper(index: number, value: string) {
    setDraft((previous) => {
      const upper = [...previous.upper];
      upper[index] = value;
      return { ...previous, upper };
    });
    onFeedback(null);
  }

  function handleStandard() {
    const maxHrValue = parseDraftMaxHr(draft.maxHr) ?? settings.maxHr;
    setDraft((previous) => ({
      ...previous,
      maxHr: String(maxHrValue),
      upper: standardHrZoneUpper(maxHrValue).map(String),
    }));
    onFeedback(null);
  }

  function handleSave() {
    const result = parseDraft(draft);
    if (!result.ok) {
      onFeedback({ tone: "error", text: result.error });
      return;
    }
    onSave(result.settings);
  }

  return (
    <div className="mt-4 space-y-4 border-t border-outline px-5 py-5 sm:px-6">
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block text-xs font-semibold text-on-surface">
          Max HR (bpm)
          <input
            type="number"
            inputMode="numeric"
            min={100}
            max={250}
            step={1}
            value={draft.maxHr}
            onChange={(event) => updateDraft({ maxHr: event.target.value })}
            className={INPUT_CLASS}
          />
        </label>
        <label className="block text-xs font-semibold text-on-surface">
          <span className="flex items-baseline justify-between gap-2">
            <span>Resting HR (bpm)</span>
            <span className="text-[0.68rem] font-normal text-muted">
              Optional
            </span>
          </span>
          <input
            type="number"
            inputMode="numeric"
            min={30}
            max={120}
            step={1}
            placeholder="Not set"
            value={draft.restingHr}
            onChange={(event) => updateDraft({ restingHr: event.target.value })}
            className={cn(INPUT_CLASS, "placeholder:text-muted/70")}
          />
        </label>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        {Array.from({ length: HR_ZONE_COUNT }, (_, index) => {
          const zone = index + 1;
          const range = formatHrZoneRange(zone, previewUpper);
          if (index >= HR_ZONE_UPPER_COUNT) {
            return (
              <div
                key={zone}
                className="rounded-xl border border-dashed border-outline bg-surface-muted/40 px-3 py-2.5"
              >
                <p className="text-xs font-semibold text-on-surface">
                  Zone {zone}
                </p>
                <p className="tnum mt-1.5 text-sm font-semibold text-on-surface">
                  {range}
                </p>
                <p className="mt-1 text-[0.68rem] text-muted">
                  Above Zone {zone - 1}
                </p>
              </div>
            );
          }
          return (
            <label
              key={zone}
              className="block text-xs font-semibold text-on-surface"
            >
              Zone {zone} top (bpm)
              <input
                type="number"
                inputMode="numeric"
                min={60}
                max={249}
                step={1}
                value={draft.upper[index] ?? ""}
                onChange={(event) => updateUpper(index, event.target.value)}
                className={INPUT_CLASS}
              />
              <span className="tnum mt-1.5 block text-[0.68rem] font-normal text-muted">
                {range}
              </span>
            </label>
          );
        })}
      </div>

      {feedback ? (
        <InlineAlert tone={feedback.tone}>{feedback.text}</InlineAlert>
      ) : null}

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={handleSave}
          className={buttonClassName({ size: "sm" })}
        >
          Save zones
        </button>
        <button
          type="button"
          onClick={handleStandard}
          className={buttonClassName({ variant: "outline", size: "sm" })}
        >
          Use 60–90% of max HR
        </button>
        {customActive ? (
          <button
            type="button"
            onClick={onReset}
            className={buttonClassName({ variant: "ghost", size: "sm" })}
          >
            Reset to intervals.icu
          </button>
        ) : null}
      </div>
    </div>
  );
}

export function HrZonesSettings({
  intervalsConnected,
}: {
  intervalsConnected: boolean;
}) {
  const { preferences, setPreference } = usePreferences();
  const groupsQuery = useSportSettings(intervalsConnected);
  const groups = useMemo(() => groupsQuery.data ?? [], [groupsQuery.data]);
  const custom = preferences.hrZones;
  const [feedback, setFeedback] = useState<Feedback | null>(null);

  const suggestion = useMemo<{
    settings: HrZoneSettings;
    source: "custom" | "profile" | "standard";
  }>(() => {
    if (custom) return { settings: custom, source: "custom" };
    const fromProfile = suggestHrZones(groups);
    if (fromProfile) return { settings: fromProfile, source: "profile" };
    return {
      settings: {
        maxHr: DEFAULT_MAX_HR,
        restingHr: null,
        upper: standardHrZoneUpper(DEFAULT_MAX_HR),
      },
      source: "standard",
    };
  }, [custom, groups]);

  const suggestionKey = JSON.stringify(suggestion.settings);

  function handleSave(settings: HrZoneSettings) {
    setPreference({ hrZones: settings });
    setFeedback({
      tone: "success",
      text: "Heart-rate zones saved. They now replace the intervals.icu zones.",
    });
  }

  function handleReset() {
    setPreference({ hrZones: null });
    setFeedback({
      tone: "success",
      text: "Using the heart-rate zones from intervals.icu again.",
    });
  }

  const sourceText =
    suggestion.source === "custom"
      ? "Custom zones are active. They replace the heart-rate zones from intervals.icu in the Zones tool and on activity zone charts."
      : suggestion.source === "profile"
        ? "These values come from your intervals.icu sport settings. Change them and save to use your own zones."
        : "These starting zones use 60 to 90 percent of max HR. Change them and save to use your own zones.";

  return (
    <section
      aria-labelledby="hr-zones-heading"
      className="overflow-hidden rounded-xl border border-outline bg-surface shadow-panel"
    >
      <div className="px-5 pt-5 sm:px-6 sm:pt-6">
        <h2
          id="hr-zones-heading"
          className="text-base font-semibold text-on-surface"
        >
          Heart rate zones
        </h2>
        <p className="mt-1 max-w-2xl text-sm leading-relaxed text-muted">
          Set your five heart-rate zones in beats per minute. Saved zones apply
          in the Zones tool and on activity zone charts.
        </p>
        <p className="mt-2 max-w-2xl text-xs leading-relaxed text-muted">
          {sourceText}
        </p>
      </div>

      <HrZonesEditor
        key={suggestionKey}
        settings={suggestion.settings}
        customActive={custom !== null}
        feedback={feedback}
        onFeedback={setFeedback}
        onSave={handleSave}
        onReset={handleReset}
      />
    </section>
  );
}
