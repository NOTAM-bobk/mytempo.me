"use client";

import { useId, useState } from "react";
import Link from "next/link";
import { Check, FileUp, LoaderCircle } from "lucide-react";
import { buttonClassName } from "@/components/ui/button";
import {
  RECENT_ACTIVITY_DAYS,
  type ActivitySourceOption,
  type ActivitySourceTab,
} from "@/lib/activity-sources";
import { cn } from "@/lib/utils";

const NOTE_CLASS =
  "rounded-2xl border border-dashed border-outline px-4 py-4 text-xs leading-relaxed text-muted";

const LIST_CLASS = "max-h-[19rem] space-y-1.5 overflow-y-auto pr-1";

function OptionList({
  options,
  selectedKeys,
  onToggle,
  atLimit,
  disabled = false,
  selectedColor,
}: {
  options: readonly ActivitySourceOption[];
  selectedKeys: readonly string[];
  onToggle: (key: string) => void;
  atLimit: boolean;
  disabled?: boolean;
  selectedColor?: (key: string) => string | null;
}) {
  return (
    <ul className={LIST_CLASS}>
      {options.map((option) => {
        const selected = selectedKeys.includes(option.key);
        const color = selected ? (selectedColor?.(option.key) ?? null) : null;
        return (
          <li key={option.key}>
            <button
              type="button"
              onClick={() => onToggle(option.key)}
              aria-pressed={selected}
              disabled={disabled || (!selected && atLimit)}
              className={cn(
                "flex w-full items-center gap-3 rounded-xl border px-3 py-2.5 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-50",
                selected
                  ? "border-primary/40 bg-surface-muted"
                  : "border-outline bg-surface hover:bg-surface-muted/60",
              )}
            >
              <span
                aria-hidden="true"
                className={cn(
                  "grid size-5 shrink-0 place-items-center rounded-md border",
                  selected
                    ? "border-primary bg-primary text-on-primary"
                    : "border-outline-strong",
                )}
              >
                {selected ? (
                  <Check className="size-3.5" strokeWidth={2.5} />
                ) : null}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium text-on-surface">
                  {option.title}
                </span>
                {option.meta ? (
                  <span className="mt-0.5 block truncate text-xs text-muted">
                    {option.meta}
                  </span>
                ) : null}
              </span>
              {color ? (
                <span
                  aria-hidden="true"
                  className="size-2.5 shrink-0 rounded-full"
                  style={{ backgroundColor: color }}
                />
              ) : null}
            </button>
          </li>
        );
      })}
    </ul>
  );
}

/**
 * Workout picker shared by Overlay and Custom metrics. It switches between
 * recent provider activities, saved activities from this browser, and ready
 * files from the activity file library.
 */
export function ActivitySourcePicker({
  idPrefix,
  labelledBy,
  activities,
  saved,
  files,
  selectedKeys,
  onToggle,
  limit,
  disabled = false,
  activitiesEnabled,
  savedEnabled,
  activitiesPending = false,
  activitiesError = null,
  activitiesRetrying = false,
  onRetryActivities,
  filesPending = false,
  filesAvailable = true,
  filesUnavailableMessage = null,
  selectedColor,
  initialTab,
}: {
  idPrefix: string;
  labelledBy?: string;
  activities: readonly ActivitySourceOption[];
  saved: readonly ActivitySourceOption[];
  files: readonly ActivitySourceOption[];
  selectedKeys: readonly string[];
  onToggle: (key: string) => void;
  limit: number;
  disabled?: boolean;
  /** True when intervals.icu or Garmin is connected (both show as true in demo). */
  activitiesEnabled: boolean;
  /** Streams for saved activities need a connected provider too. */
  savedEnabled: boolean;
  activitiesPending?: boolean;
  activitiesError?: string | null;
  activitiesRetrying?: boolean;
  onRetryActivities?: () => void;
  filesPending?: boolean;
  filesAvailable?: boolean;
  filesUnavailableMessage?: string | null;
  selectedColor?: (key: string) => string | null;
  initialTab?: ActivitySourceTab;
}) {
  const baseId = useId();
  const labelId = labelledBy ?? `${baseId}-label`;
  const panelId = `${baseId}-panel`;
  const [tab, setTab] = useState<ActivitySourceTab>(
    initialTab ?? (activitiesEnabled ? "activities" : "saved"),
  );

  const tabs: { value: ActivitySourceTab; label: string }[] = [];
  if (activitiesEnabled) tabs.push({ value: "activities", label: "Activities" });
  tabs.push({ value: "saved", label: "Saved" });
  tabs.push({ value: "files", label: "Files" });

  const atLimit = selectedKeys.length >= limit;
  const retryButton = onRetryActivities ? (
    <button
      type="button"
      onClick={onRetryActivities}
      disabled={activitiesRetrying}
      className="ml-1 font-medium text-secondary underline-offset-4 hover:underline disabled:opacity-60"
    >
      {activitiesRetrying ? "Trying again..." : "Try again"}
    </button>
  ) : null;

  return (
    <div className="min-w-0">
      <div
        role="tablist"
        aria-labelledby={labelId}
        className="grid auto-cols-fr grid-flow-col gap-0.5 rounded-full bg-surface-container p-[3px]"
      >
        {tabs.map((item) => {
          const active = item.value === tab;
          return (
            <button
              key={item.value}
              id={`${idPrefix}-${item.value}-tab`}
              type="button"
              role="tab"
              aria-selected={active}
              aria-controls={panelId}
              onClick={() => setTab(item.value)}
              className={cn(
                "min-w-0 truncate rounded-full border border-transparent px-2 py-1.5 text-center text-xs font-medium leading-none transition-[background-color,color,box-shadow] duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
                active
                  ? "bg-[var(--seg-on)] text-on-surface shadow-sm dark:border-input"
                  : "text-muted hover:text-on-surface",
              )}
            >
              {item.label}
            </button>
          );
        })}
      </div>
      <div
        id={panelId}
        role="tabpanel"
        aria-labelledby={`${idPrefix}-${tab}-tab`}
        className="mt-2.5"
      >
        {tab === "activities" ? (
          activitiesPending ? (
            <p role="status" className={cn(NOTE_CLASS, "flex items-center gap-2")}>
              <LoaderCircle
                aria-hidden="true"
                className="size-3.5 animate-spin"
              />
              Loading activities...
            </p>
          ) : activitiesError ? (
            <p role="alert" className={NOTE_CLASS}>
              Could not load your activities.
              {retryButton}
            </p>
          ) : activities.length === 0 ? (
            <p className={NOTE_CLASS}>
              No activities in the last {RECENT_ACTIVITY_DAYS} days. Pick
              another tab to choose saved activities or files.
            </p>
          ) : (
            <OptionList
              options={activities}
              selectedKeys={selectedKeys}
              onToggle={onToggle}
              atLimit={atLimit}
              disabled={disabled}
              selectedColor={selectedColor}
            />
          )
        ) : tab === "saved" ? (
          saved.length === 0 ? (
            <p className={NOTE_CLASS}>
              No saved activities yet. Open any activity and press Save. It
              will show up here.
            </p>
          ) : (
            <>
              {!savedEnabled ? (
                <p className={cn(NOTE_CLASS, "mb-2")}>
                  Connect intervals.icu or Garmin to load streams for saved
                  activities.
                </p>
              ) : null}
              <OptionList
                options={saved}
                selectedKeys={selectedKeys}
                onToggle={onToggle}
                atLimit={atLimit}
                disabled={disabled || !savedEnabled}
                selectedColor={selectedColor}
              />
            </>
          )
        ) : !filesAvailable ? (
          <p className={NOTE_CLASS}>
            {filesUnavailableMessage ??
              "Your activity file library is not available on this deployment."}
          </p>
        ) : filesPending ? (
          <p role="status" className={cn(NOTE_CLASS, "flex items-center gap-2")}>
            <LoaderCircle aria-hidden="true" className="size-3.5 animate-spin" />
            Loading files...
          </p>
        ) : files.length === 0 ? (
          <div className={NOTE_CLASS}>
            <p>
              No ready activity files yet. Upload a FIT, GPX, or TCX file to
              the library, then pick it here.
            </p>
            <Link
              href="/activities/files"
              className={buttonClassName({
                variant: "outline",
                size: "sm",
                className: "mt-3",
              })}
            >
              <FileUp aria-hidden="true" className="size-4" />
              Upload a file
            </Link>
          </div>
        ) : (
          <OptionList
            options={files}
            selectedKeys={selectedKeys}
            onToggle={onToggle}
            atLimit={atLimit}
            disabled={disabled}
            selectedColor={selectedColor}
          />
        )}
      </div>
    </div>
  );
}
