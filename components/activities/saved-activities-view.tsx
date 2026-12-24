"use client";

import Link from "next/link";
import { Bookmark } from "lucide-react";
import { ActivityFilesTabs } from "@/components/activities/activity-files-tabs";
import { ActivityRow } from "@/components/activities/activity-row";
import { buttonClassName } from "@/components/ui/button";
import { MascotBadge } from "@/components/ui/mascot";
import { useSavedActivities } from "@/hooks/use-saved-activities";
import { useTodayKey } from "@/hooks/use-today-key";
import { useUnitSystem } from "@/hooks/use-unit-system";
import { savedActivityToSummary } from "@/lib/saved-activities";

export function SavedActivitiesView() {
  const unitSystem = useUnitSystem();
  const todayKey = useTodayKey();
  const { saved, remove } = useSavedActivities();

  return (
    <div className="space-y-5 sm:space-y-6">
      <ActivityFilesTabs />

      <section
        aria-labelledby="saved-activities-heading"
        className="rounded-2xl surface-3d p-5 shadow-panel sm:p-7"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h1
              id="saved-activities-heading"
              className="display-title text-[1.55rem] leading-tight text-on-surface sm:text-[1.85rem]"
            >
              Saved activities
            </h1>
            <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted">
              Activities you saved for later. Open one to see its charts,
              intervals, and overlays. Saved in this browser only.
            </p>
          </div>
          <MascotBadge
            pose="rest"
            size={40}
            className="hidden shrink-0 sm:inline-grid"
          />
        </div>
      </section>

      {saved.length === 0 ? (
        <section
          aria-label="No saved activities"
          className="flex flex-col items-center rounded-2xl surface-3d px-5 py-10 text-center shadow-panel sm:px-8 sm:py-12"
        >
          <MascotBadge pose="rest" size={64} className="mb-4" />
          <h2 className="display-title text-[1.45rem] text-on-surface">
            No saved activities yet
          </h2>
          <p className="mt-2 max-w-md text-sm leading-relaxed text-muted">
            Open any activity and press Save. It will show up here.
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-3">
            <Link href="/activities" className={buttonClassName()}>
              <Bookmark aria-hidden="true" className="size-4" />
              Browse activities
            </Link>
          </div>
        </section>
      ) : (
        <>
          <p role="status" className="text-sm text-muted">
            <span className="tnum font-semibold text-on-surface">
              {saved.length}
            </span>{" "}
            {saved.length === 1 ? "activity" : "activities"} saved
          </p>
          <ul
            aria-label="Saved activities"
            className="divide-y divide-outline overflow-hidden rounded-2xl surface-3d shadow-panel"
          >
            {saved.map((activity, index) => (
              <ActivityRow
                key={activity.id}
                activity={savedActivityToSummary(activity)}
                unitSystem={unitSystem}
                todayKey={todayKey ?? ""}
                index={index}
                onRemove={() => remove(activity.id)}
              />
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
