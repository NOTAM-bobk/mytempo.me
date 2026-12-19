"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { CalendarDays, Flag, Target, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { getEventStartKey } from "@/lib/calendar";
import { formatDateRange, formatDayShort } from "@/lib/calendar-format";
import type { DateKey } from "@/lib/date-keys";
import type { CalendarEventSummary } from "@/lib/intervals/types";
import {
  buildQuestRecord,
  QUEST_PRESET_OPTIONS,
  type QuestPresetOption,
} from "@/lib/progress/quests";
import type { QuestPresetId, QuestRecord } from "@/lib/progress/types";
import { cn } from "@/lib/utils";

function PresetCard({
  preset,
  selected,
  onSelect,
}: {
  preset: QuestPresetOption;
  selected: boolean;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      onClick={onSelect}
      className={cn(
        "w-full rounded-xl border px-3.5 py-3 text-left transition-[border-color,background-color] duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary",
        selected
          ? "border-primary bg-primary-container/50"
          : "border-outline bg-surface hover:bg-surface-muted",
      )}
    >
      <span className="flex flex-wrap items-baseline justify-between gap-2">
        <span className="text-sm font-semibold text-on-surface">
          {preset.name}
        </span>
        <span className="tnum text-[0.7rem] font-medium text-muted">
          {preset.weeks} weeks · {preset.tagline}
        </span>
      </span>
      <span className="mt-1 block text-xs leading-relaxed text-muted">
        {preset.description}
      </span>
      <span className="mt-1.5 block text-[0.7rem] leading-relaxed text-faint">
        {preset.milestoneSummary}
      </span>
    </button>
  );
}

export function QuestDialog({
  today,
  upcomingRaces,
  activeQuest,
  onStart,
  onClose,
}: {
  today: DateKey;
  upcomingRaces: readonly CalendarEventSummary[];
  activeQuest: QuestRecord | null;
  onStart: (presetId: QuestPresetId, race: CalendarEventSummary | null) => void;
  onClose: () => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const raceSelectId = useId();
  const [presetId, setPresetId] = useState<QuestPresetId>(
    activeQuest?.presetId ?? "base-8",
  );
  const [raceId, setRaceId] = useState<string | null>(
    () => upcomingRaces[0]?.id ?? null,
  );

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

  const selectedRace = useMemo(
    () => upcomingRaces.find((race) => race.id === raceId) ?? null,
    [raceId, upcomingRaces],
  );
  const preview = useMemo(
    () => buildQuestRecord(presetId, today, selectedRace),
    [presetId, today, selectedRace],
  );
  const preset = QUEST_PRESET_OPTIONS.find((item) => item.id === presetId);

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
                Training quest
              </p>
              <h2
                id={titleId}
                className="display-title mt-0.5 text-[clamp(1.35rem,5vw,1.65rem)] text-on-surface"
              >
                {activeQuest ? "Change quest" : "Start a Quest"}
              </h2>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close quest dialog"
              className="grid size-10 shrink-0 place-items-center rounded-xl border border-outline-strong bg-surface text-muted transition-colors hover:bg-surface-muted hover:text-on-surface"
            >
              <X aria-hidden="true" className="size-5" />
            </button>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-4 sm:px-6">
            <div
              role="radiogroup"
              aria-label="Quest presets"
              className="grid gap-2"
            >
              {QUEST_PRESET_OPTIONS.map((option) => (
                <PresetCard
                  key={option.id}
                  preset={option}
                  selected={option.id === presetId}
                  onSelect={() => setPresetId(option.id)}
                />
              ))}
            </div>

            <div className="mt-4">
              {upcomingRaces.length > 0 ? (
                <>
                  <label
                    htmlFor={raceSelectId}
                    className="text-xs font-medium text-muted"
                  >
                    {presetId === "race-taper"
                      ? "Race to taper for"
                      : "Build toward a race (optional)"}
                  </label>
                  <select
                    id={raceSelectId}
                    value={raceId ?? ""}
                    onChange={(event) =>
                      setRaceId(event.target.value === "" ? null : event.target.value)
                    }
                    className="mt-1.5 h-10 w-full rounded-lg border border-outline bg-surface px-3 text-sm text-on-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                  >
                    <option value="">No race</option>
                    {upcomingRaces.map((race) => {
                      const day = getEventStartKey(race);
                      const dateLabel = day
                        ? formatDayShort(day, true)
                        : "Date not set";
                      return (
                        <option key={race.id} value={race.id}>
                          {race.name} · {dateLabel}
                        </option>
                      );
                    })}
                  </select>
                  {upcomingRaces[0]?.id === raceId ? (
                    <p className="mt-1 text-[0.7rem] text-muted">
                      Your next race is selected automatically.
                    </p>
                  ) : null}
                </>
              ) : presetId === "race-taper" ? (
                <p className="rounded-lg bg-surface-muted/60 px-3 py-2 text-xs leading-relaxed text-muted">
                  No upcoming race found in the calendar. Race Taper will start
                  on Monday and run for 3 weeks.
                </p>
              ) : null}
            </div>

            <div className="mt-4 rounded-xl border border-outline bg-surface-muted/40 px-3.5 py-3">
              <p className="flex items-center gap-1.5 text-xs font-semibold text-on-surface">
                <CalendarDays
                  aria-hidden="true"
                  className="size-3.5 text-muted"
                  strokeWidth={1.8}
                />
                {preset?.name ?? preview.name}
              </p>
              <p className="mt-1 text-sm text-on-surface">
                {formatDateRange(preview.startDateIso, preview.endDateIso)}
              </p>
              <p className="mt-0.5 flex items-center gap-1.5 text-xs text-muted">
                {preview.raceName ? (
                  <>
                    <Flag
                      aria-hidden="true"
                      className="size-3.5 shrink-0"
                      strokeWidth={1.8}
                    />
                    Race day: {preview.raceName}
                  </>
                ) : (
                  <>
                    <Target
                      aria-hidden="true"
                      className="size-3.5 shrink-0"
                      strokeWidth={1.8}
                    />
                    Built for consistency, not volume.
                  </>
                )}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2 border-t border-outline px-5 py-4 sm:px-6">
            <Button variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button onClick={() => onStart(presetId, selectedRace)}>
              {activeQuest ? "Replace quest" : "Start quest"}
            </Button>
          </div>
        </div>
      </div>
    </dialog>
  );
}
