"use client";

import { usePathname } from "next/navigation";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

/**
 * Page-aware loading skeleton for the signed-in app shell.
 *
 * `app/(app)/loading.tsx` renders this small client component while a route
 * loads. It reads the pathname and draws placeholders that follow the real
 * layout of that page, then rearranges them with the same breakpoints as the
 * page itself (phone, tablet, desktop). Every shape uses the shared Skeleton
 * shimmer, which respects prefers-reduced-motion.
 */

export type AppLoadingVariant =
  | "messages"
  | "calendar"
  | "activities"
  | "activity-panel"
  | "settings"
  | "chat"
  | "canvas"
  | "workspace";

/** Pages the app shell renders edge to edge in a fixed-height frame. */
const FULL_HEIGHT_VARIANTS: ReadonlySet<AppLoadingVariant> = new Set([
  "messages",
  "calendar",
  "chat",
  "canvas",
]);

function normalizePath(pathname: string | null): string {
  if (!pathname) return "/";
  const trimmed =
    pathname.length > 1 && pathname.endsWith("/")
      ? pathname.slice(0, -1)
      : pathname;
  return trimmed || "/";
}

/** Pick the skeleton that matches the page for a pathname. */
export function loadingVariantForPath(
  pathname: string | null,
): AppLoadingVariant {
  const path = normalizePath(pathname);
  if (path === "/messages" || path.startsWith("/messages/")) return "messages";
  if (path === "/calendar") return "calendar";
  if (path === "/ai") return "chat";
  if (path === "/brain") return "canvas";
  if (
    path === "/activities" ||
    path === "/activities/saved" ||
    path === "/activities/files"
  ) {
    return "activities";
  }
  if (path === "/activities/overlay" || path === "/activities/metrics") {
    return "activity-panel";
  }
  if (path === "/settings" || path.startsWith("/settings/")) return "settings";
  return "workspace";
}

const TAB_WIDTHS = [
  "w-[6.6rem]",
  "w-[7.3rem]",
  "w-[6.5rem]",
  "w-[5.2rem]",
  "w-[7.4rem]",
] as const;

/** Tab bar shared by the activity pages: one scrolling pill row. */
function ActivityTabsSkeleton() {
  return (
    <div className="flex gap-1 overflow-hidden rounded-2xl surface-3d p-1 shadow-panel">
      {TAB_WIDTHS.map((width, index) => (
        <Skeleton
          key={index}
          className={cn("h-9 shrink-0 sm:h-8", width)}
          rounded="lg"
        />
      ))}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Activities list (/activities, /activities/saved, /activities/files)        */
/* -------------------------------------------------------------------------- */

const ACTIVITY_TITLE_WIDTHS = [
  "w-56",
  "w-44",
  "w-64",
  "w-48",
  "w-60",
] as const;

const DATE_CHIP_WIDTHS = ["w-14", "w-16", "w-14", "w-16", "w-20"] as const;
const SPORT_CHIP_WIDTHS = [
  "w-16",
  "w-20",
  "w-16",
  "w-20",
  "w-24",
  "w-16",
] as const;

function ActivityListSkeleton() {
  return (
    <div className="space-y-5 sm:space-y-6">
      <ActivityTabsSkeleton />

      {/* Sticky header group: tabs sit above the filter card on this page. */}
      <section className="rounded-2xl surface-3d p-3 shadow-panel sm:p-4">
        <div className="grid items-center gap-2 sm:grid-cols-[minmax(0,1fr)_13rem_auto]">
          <Skeleton className="h-11 w-full sm:h-9" rounded="lg" />
          <Skeleton className="h-11 w-full sm:h-9" rounded="lg" />
          <Skeleton className="hidden size-10 sm:block" rounded="lg" />
        </div>
        {/* Phones fold date and sport behind one toggle button. */}
        <Skeleton className="mt-3 h-11 w-full sm:hidden" rounded="xl" />
        {/* Tablets and desktops show date range and sport chips inline. */}
        <div className="mt-3 hidden flex-col gap-3 sm:flex">
          <div>
            <div className="flex items-center justify-between gap-3">
              <Skeleton className="h-3 w-16" rounded="md" />
              <Skeleton className="h-3 w-24" rounded="md" />
            </div>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {DATE_CHIP_WIDTHS.map((width, index) => (
                <Skeleton
                  key={index}
                  className={cn("h-8", width)}
                  rounded="lg"
                />
              ))}
            </div>
          </div>
          <div>
            <Skeleton className="h-3 w-20" rounded="md" />
            <div className="mt-2 flex flex-wrap gap-1.5">
              {SPORT_CHIP_WIDTHS.map((width, index) => (
                <Skeleton
                  key={index}
                  className={cn("h-8", width)}
                  rounded="lg"
                />
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* "Showing X of Y activities" and the Export CSV button. */}
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <Skeleton className="h-4 w-56 max-w-[65%]" rounded="md" />
        <Skeleton className="h-9 w-28 sm:h-8" rounded="lg" />
      </div>

      <ul className="divide-y divide-outline overflow-hidden rounded-2xl surface-3d shadow-panel">
        {ACTIVITY_TITLE_WIDTHS.map((titleWidth, row) => (
          <li
            key={row}
            className={cn(
              "flex items-start gap-3 px-4 py-4 sm:gap-4 sm:px-5",
              row >= 3 && "hidden sm:flex",
            )}
          >
            <Skeleton className="size-9 shrink-0" rounded="lg" />
            <div className="min-w-0 flex-1">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <Skeleton
                    className={cn("h-4 max-w-full", titleWidth)}
                    rounded="md"
                  />
                  <Skeleton
                    className="mt-2 h-3 w-36 max-w-full"
                    rounded="md"
                  />
                </div>
                <div className="flex shrink-0 flex-col items-end">
                  <Skeleton className="h-2.5 w-7" rounded="md" />
                  <Skeleton className="mt-1.5 h-4 w-8" rounded="md" />
                </div>
              </div>
              <div className="mt-3 grid grid-cols-2 gap-2 border-t border-outline/70 pt-3 sm:grid-cols-4 sm:gap-3">
                {Array.from({ length: 4 }, (_, cell) => (
                  <div key={cell} className="min-w-0">
                    <Skeleton className="h-2.5 w-12" rounded="md" />
                    <Skeleton
                      className="mt-1.5 h-3.5 w-16 max-w-full sm:h-4"
                      rounded="md"
                    />
                  </div>
                ))}
              </div>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Overlay and Custom metrics: tabs, intro card, picker column, main column   */
/* -------------------------------------------------------------------------- */

function ActivityPanelSkeleton() {
  return (
    <div className="space-y-5 sm:space-y-6">
      <ActivityTabsSkeleton />

      <section className="rounded-2xl surface-3d p-5 shadow-panel sm:p-7">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <Skeleton
              className="h-8 w-48 max-w-[70%] sm:h-9 sm:w-64"
              rounded="md"
            />
            <Skeleton
              className="mt-3 h-4 w-full max-w-2xl"
              rounded="md"
            />
            <Skeleton
              className="mt-2 h-4 w-3/4 max-w-xl"
              rounded="md"
            />
            <div className="mt-5 flex flex-wrap gap-2">
              <Skeleton className="h-9 w-36 sm:h-8" rounded="lg" />
              <Skeleton className="h-9 w-28 sm:h-8" rounded="lg" />
            </div>
          </div>
          <Skeleton className="hidden size-10 shrink-0 sm:block" rounded="lg" />
        </div>
      </section>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,20rem)_minmax(0,1fr)]">
        {/* Left: saved list or source picker. */}
        <section className="rounded-2xl surface-3d p-4 shadow-panel sm:p-6">
          <div className="flex items-center justify-between gap-3">
            <Skeleton className="h-6 w-32" rounded="md" />
            <Skeleton className="h-8 w-16" rounded="lg" />
          </div>
          <Skeleton className="mt-3 h-3 w-40 max-w-full" rounded="md" />
          <div className="mt-4 space-y-2">
            {Array.from({ length: 4 }, (_, item) => (
              <div
                key={item}
                className="flex items-center gap-2.5 rounded-xl border border-outline px-3 py-3"
              >
                <Skeleton className="size-4 shrink-0" rounded="md" />
                <div className="min-w-0 flex-1">
                  <Skeleton className="h-3.5 w-2/3 max-w-full" rounded="md" />
                  <Skeleton className="mt-1.5 h-3 w-full" rounded="md" />
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Right: editor and results, or the chart panel. */}
        <div className="min-w-0 space-y-5">
          <section className="rounded-2xl surface-3d p-4 shadow-panel sm:p-6">
            <div className="flex items-center justify-between gap-3">
              <Skeleton className="h-6 w-36" rounded="md" />
              <Skeleton className="h-8 w-16" rounded="lg" />
            </div>
            <Skeleton className="mt-4 h-9 w-full" rounded="lg" />
            <div className="mt-3 grid gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,10rem)]">
              <div>
                <Skeleton className="h-3 w-12" rounded="md" />
                <Skeleton className="mt-1.5 h-9 w-full" rounded="lg" />
              </div>
              <div>
                <Skeleton className="h-3 w-20" rounded="md" />
                <Skeleton className="mt-1.5 h-9 w-full" rounded="lg" />
              </div>
            </div>
            <Skeleton className="mt-3 h-3 w-16" rounded="md" />
            <Skeleton className="mt-1.5 h-40 w-full" rounded="xl" />
            <div className="mt-4 flex flex-wrap gap-2">
              <Skeleton className="h-10 w-28 sm:h-9" rounded="lg" />
              <Skeleton className="h-10 w-20 sm:h-9" rounded="lg" />
            </div>
          </section>
          <section className="rounded-2xl surface-3d p-4 shadow-panel sm:p-6">
            <Skeleton className="h-6 w-40" rounded="md" />
            <Skeleton className="mt-2 h-3 w-64 max-w-full" rounded="md" />
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <Skeleton className="h-24 w-full" rounded="xl" />
              <Skeleton className="h-24 w-full" rounded="xl" />
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Settings: phone tab strip, tablet/desktop nav column, form panels          */
/* -------------------------------------------------------------------------- */

const SETTINGS_GROUPS = [
  { rows: 3, controls: ["w-16", "w-24", "w-16"] },
  { rows: 2, controls: ["w-24", "w-16"] },
  { rows: 3, controls: ["w-16", "w-20", "w-24"] },
] as const;

const SETTINGS_NAV_GROUPS = [3, 4, 3] as const;

function SettingsSkeleton() {
  return (
    <div className="relative flex min-h-0 w-full flex-col overflow-hidden rounded-[1.75rem] surface-3d text-on-surface shadow-panel md:h-[min(52rem,calc(100dvh-8rem))] md:flex-row">
      <aside className="flex shrink-0 flex-col border-b border-outline md:w-64 md:border-b-0 md:border-r lg:w-72">
        <div className="px-4 pb-3 pt-4 md:pt-5">
          <Skeleton className="mb-3 h-6 w-24 md:hidden" rounded="md" />
          <Skeleton className="h-11 w-full" rounded="xl" />
        </div>
        {/* Phone: sections scroll sideways as one row of tabs. */}
        <div className="flex gap-1 overflow-hidden px-3 pb-3 md:hidden">
          {["w-24", "w-24", "w-20", "w-24"].map((width, index) => (
            <Skeleton
              key={index}
              className={cn("h-10 shrink-0", width)}
              rounded="xl"
            />
          ))}
        </div>
        {/* Tablet and desktop: grouped vertical navigation. */}
        <div className="hidden space-y-5 px-3 pb-5 md:block">
          {SETTINGS_NAV_GROUPS.map((count, group) => (
            <div key={group}>
              <Skeleton className="ml-3 h-3 w-16" rounded="md" />
              <div className="mt-2 space-y-1">
                {Array.from({ length: count }, (_, row) => (
                  <div
                    key={row}
                    className={cn(
                      "flex h-10 items-center gap-3 rounded-xl px-3",
                      group === 0 && row === 0 && "bg-surface-strong",
                    )}
                  >
                    <Skeleton className="size-4 shrink-0" rounded="md" />
                    <Skeleton
                      className="h-3.5 w-24 max-w-full"
                      rounded="md"
                    />
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </aside>

      <div className="min-h-0 min-w-0 flex-1">
        <div className="mx-auto max-w-3xl px-4 pb-10 pt-6 sm:px-6 md:px-10 md:pt-9">
          <Skeleton className="mb-7 h-7 w-40" rounded="md" />
          <div className="space-y-8">
            {SETTINGS_GROUPS.map((group, index) => (
              <div key={index}>
                <div className="mb-3 px-1">
                  <Skeleton className="h-4 w-28" rounded="md" />
                  <Skeleton
                    className="mt-2 h-3 w-64 max-w-full"
                    rounded="md"
                  />
                </div>
                <div className="divide-y divide-outline overflow-hidden rounded-2xl surface-3d">
                  {Array.from({ length: group.rows }, (_, row) => (
                    <div
                      key={row}
                      className="flex items-center justify-between gap-4 px-4 py-3.5 sm:px-5"
                    >
                      <div className="min-w-0 flex-1">
                        <Skeleton
                          className="h-4 w-36 max-w-full"
                          rounded="md"
                        />
                        <Skeleton
                          className="mt-2 h-3 w-60 max-w-full"
                          rounded="md"
                        />
                      </div>
                      <Skeleton
                        className={cn(
                          "h-8 shrink-0",
                          group.controls[row],
                        )}
                        rounded="lg"
                      />
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Messages: top bar, chat list (all sizes), thread and composer (md and up)  */
/* -------------------------------------------------------------------------- */

const CONVERSATION_ROWS = [
  { name: "w-[68%]", preview: "w-full", group: false },
  { name: "w-[52%]", preview: "w-[86%]", group: true },
  { name: "w-[74%]", preview: "w-[64%]", group: false },
  { name: "w-[46%]", preview: "w-[92%]", group: false },
  { name: "w-[62%]", preview: "w-[58%]", group: true },
] as const;

const THREAD_BUBBLES = [
  "h-16 w-60 max-w-[80%] sm:w-80",
  "h-10 w-40 max-w-[70%] self-end sm:w-48",
  "h-10 w-52 max-w-[75%] sm:w-64",
  "h-24 w-64 max-w-[85%] sm:w-96",
  "h-10 w-44 max-w-[70%] self-end sm:w-52",
  "h-10 w-56 max-w-[75%] sm:w-64",
  "h-14 w-48 max-w-[70%] self-end sm:w-56",
] as const;

function ConversationRowSkeleton({
  name,
  preview,
  group,
}: {
  name: string;
  preview: string;
  group: boolean;
}) {
  return (
    <div className="flex items-center gap-3 rounded-2xl px-2.5 py-2.5">
      <Skeleton
        className={cn("size-10 shrink-0", group ? "rounded-xl" : "rounded-full")}
      />
      <div className="min-w-0 flex-1">
        <div className="flex items-center justify-between gap-2">
          <Skeleton className={cn("h-3.5 max-w-full", name)} rounded="md" />
          <Skeleton className="h-2.5 w-8 shrink-0" rounded="md" />
        </div>
        <Skeleton className={cn("mt-2 h-3", preview)} rounded="md" />
      </div>
    </div>
  );
}

function MessagesSkeleton() {
  return (
    <div className="flex h-full min-h-0 flex-1 flex-col overflow-hidden bg-surface">
      {/* Top bar: Chats and count on the left, source switch and actions right. */}
      <div className="flex shrink-0 items-center gap-2 border-b border-outline bg-surface px-2.5 py-2.5 sm:gap-2.5 sm:px-5 sm:py-3.5">
        <div className="flex min-w-0 items-center gap-2">
          <Skeleton className="h-5 w-16" rounded="md" />
          <Skeleton className="h-[1.15rem] w-6" rounded="full" />
        </div>
        <div className="ml-auto flex shrink-0 items-center gap-1 sm:gap-1.5">
          <Skeleton className="h-8 w-24 sm:h-9 sm:w-28" rounded="full" />
          <Skeleton className="size-8 sm:size-9" rounded="full" />
          <Skeleton className="h-8 w-20 sm:h-9 sm:w-24" rounded="full" />
        </div>
      </div>

      <div className="flex min-h-0 flex-1 overflow-hidden bg-surface">
        <aside className="flex w-full flex-col border-outline md:w-[20.5rem] md:border-r lg:w-[22.5rem]">
          <div className="shrink-0 border-b border-outline px-3.5 pb-3.5 pt-4 sm:px-4">
            <Skeleton className="h-9 w-full" rounded="xl" />
          </div>
          <div className="min-h-0 flex-1 space-y-4 overflow-hidden p-2.5">
            <div>
              <div className="flex items-center gap-2 px-2 pb-1.5">
                <Skeleton className="h-3 w-28" rounded="md" />
                <Skeleton className="h-4 w-5" rounded="full" />
              </div>
              <div className="space-y-1">
                {CONVERSATION_ROWS.map((row, index) => (
                  <ConversationRowSkeleton key={index} {...row} />
                ))}
              </div>
            </div>
          </div>
        </aside>

        {/* Thread pane: only from md up, like the real inbox. */}
        <section className="hidden min-w-0 flex-1 flex-col md:flex">
          <div className="flex shrink-0 items-center gap-3 border-b border-outline px-4 py-3 sm:px-5">
            <Skeleton className="size-10 shrink-0" rounded="full" />
            <div className="min-w-0 flex-1">
              <Skeleton className="h-4 w-40 max-w-full" rounded="md" />
              <Skeleton className="mt-2 h-3 w-24" rounded="md" />
            </div>
            <Skeleton className="size-8 shrink-0 sm:size-9" rounded="full" />
          </div>
          <div className="flex min-h-0 flex-1 flex-col justify-end overflow-hidden px-4 py-5 sm:px-5">
            <div className="mx-auto flex w-full max-w-2xl flex-col gap-4">
              {THREAD_BUBBLES.map((bubble, index) => (
                <Skeleton key={index} className={bubble} rounded="2xl" />
              ))}
            </div>
          </div>
          <div className="shrink-0 border-t border-outline px-3 py-3 sm:px-4 sm:py-3.5">
            <div className="mx-auto flex max-w-2xl items-end gap-2">
              <Skeleton className="h-11 min-w-0 flex-1" rounded="xl" />
              <Skeleton className="size-11 shrink-0" rounded="full" />
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Calendar: phone toolbar row, desktop toolbar row, weekday header, month    */
/* -------------------------------------------------------------------------- */

function CalendarSkeleton() {
  return (
    <div className="flex h-full min-h-0 flex-1 flex-col overflow-hidden bg-surface">
      <div className="shrink-0 border-b border-outline">
        <div className="flex items-center gap-2 px-2 py-1.5 md:hidden">
          <Skeleton className="size-9" rounded="lg" />
          <Skeleton className="h-9 w-32" rounded="lg" />
          <Skeleton className="size-9" rounded="lg" />
          <Skeleton className="ml-auto h-9 w-16" rounded="lg" />
          <Skeleton className="size-9" rounded="lg" />
        </div>
        <div className="hidden flex-wrap items-center gap-2 px-4 py-2 md:flex">
          <Skeleton className="size-9" rounded="lg" />
          <Skeleton className="size-9" rounded="lg" />
          <Skeleton className="h-9 w-16" rounded="lg" />
          <Skeleton className="h-9 w-40" rounded="lg" />
          <div className="ml-auto flex items-center gap-2">
            <Skeleton className="h-9 w-24" rounded="full" />
            <Skeleton className="h-9 w-24" rounded="lg" />
            <Skeleton className="h-9 w-20" rounded="lg" />
            <Skeleton className="size-9" rounded="lg" />
          </div>
        </div>
      </div>

      <div className="grid shrink-0 grid-cols-7 gap-[3px] px-1 pb-1 pt-2 sm:gap-1.5 sm:px-2">
        {Array.from({ length: 7 }, (_, day) => (
          <Skeleton
            key={day}
            className="mx-auto h-3 w-6 sm:w-8"
            rounded="md"
          />
        ))}
      </div>
      <div className="min-h-0 flex-1 overflow-hidden px-1 pb-1.5 sm:px-2 sm:pb-2">
        <div className="grid h-full grid-cols-7 grid-rows-5 gap-[3px] sm:gap-1.5">
          {Array.from({ length: 35 }, (_, cell) => (
            <Skeleton key={cell} className="h-full" rounded="lg" />
          ))}
        </div>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* AI Coach: full-height chat with a centred welcome and a composer           */
/* -------------------------------------------------------------------------- */

function ChatSkeleton() {
  return (
    <div className="flex h-full min-h-0 flex-1 flex-col overflow-hidden bg-background">
      <div className="flex shrink-0 items-center justify-between gap-3 border-b border-outline/70 px-4 py-2.5 sm:px-6 sm:py-3">
        <Skeleton className="h-4 w-28" rounded="md" />
        <div className="flex items-center gap-1.5">
          <Skeleton className="size-9" rounded="full" />
          <Skeleton className="h-9 w-24" rounded="full" />
        </div>
      </div>
      <div className="min-h-0 flex-1 overflow-hidden">
        <div className="mx-auto flex h-full w-full max-w-3xl flex-col px-4 sm:px-6">
          <div className="flex flex-1 flex-col items-center justify-center py-8 text-center sm:py-10">
            <Skeleton className="size-16" rounded="full" />
            <Skeleton
              className="mt-5 h-7 w-56 max-w-full sm:h-8 sm:w-72"
              rounded="md"
            />
            <Skeleton className="mt-3 h-4 w-64 max-w-full" rounded="md" />
            <div className="mt-6 grid w-full max-w-2xl gap-2.5 sm:grid-cols-2">
              {Array.from({ length: 4 }, (_, card) => (
                <Skeleton key={card} className="h-16 w-full" rounded="xl" />
              ))}
            </div>
          </div>
          <div className="shrink-0 pb-3 sm:pb-4">
            <Skeleton className="h-16 w-full" rounded="2xl" />
          </div>
        </div>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Athlete Brain: dark full-height canvas with floating controls              */
/* -------------------------------------------------------------------------- */

function CanvasSkeleton() {
  return (
    <div className="relative flex h-full min-h-0 w-full flex-1 flex-col overflow-hidden bg-black">
      <div className="absolute left-3 top-3 sm:left-4 sm:top-4">
        <Skeleton className="h-10 w-28 opacity-30" rounded="full" />
      </div>
      <div className="absolute right-3 top-3 flex items-center gap-2 sm:right-4 sm:top-4">
        <Skeleton className="size-10 opacity-30" rounded="full" />
        <Skeleton className="size-10 opacity-30" rounded="full" />
      </div>
      <div className="flex flex-1 items-center justify-center p-6">
        <Skeleton
          className="size-44 rounded-full opacity-20 sm:size-56"
          rounded="full"
        />
      </div>
      <div className="absolute inset-x-0 bottom-4 flex justify-center px-4 sm:bottom-6">
        <Skeleton className="h-12 w-full max-w-md opacity-30" rounded="full" />
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Everything else: page title, stat tiles, chart panel, two list panels      */
/* -------------------------------------------------------------------------- */

const LIST_ROW_WIDTHS = ["w-44", "w-56", "w-40", "w-52"] as const;

function WorkspaceSkeleton() {
  return (
    <div className="space-y-5 sm:space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Skeleton className="h-8 w-44 sm:h-9 sm:w-52" rounded="md" />
        <Skeleton className="h-9 w-36 sm:w-44" rounded="lg" />
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {Array.from({ length: 4 }, (_, tile) => (
          <div
            key={tile}
            className="min-w-0 rounded-2xl surface-3d p-4 shadow-panel"
          >
            <Skeleton className="h-3 w-16" rounded="md" />
            <Skeleton
              className="mt-2.5 h-6 w-20 max-w-full sm:h-7"
              rounded="md"
            />
            <Skeleton className="mt-2.5 h-3 w-24 max-w-full" rounded="md" />
          </div>
        ))}
      </div>

      <section className="rounded-2xl surface-3d p-4 shadow-panel sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <Skeleton className="h-5 w-36 max-w-full" rounded="md" />
            <Skeleton className="mt-2 h-3 w-48 max-w-full" rounded="md" />
          </div>
          <Skeleton className="h-8 w-28 sm:h-9" rounded="lg" />
        </div>
        <Skeleton className="mt-4 h-56 w-full sm:h-72" rounded="xl" />
      </section>

      <div className="grid gap-4 md:grid-cols-2">
        {Array.from({ length: 2 }, (_, card) => (
          <section
            key={card}
            className="rounded-2xl surface-3d p-4 shadow-panel sm:p-6"
          >
            <Skeleton className="h-5 w-32" rounded="md" />
            <div className="mt-4 space-y-3">
              {LIST_ROW_WIDTHS.map((width, row) => (
                <div key={row} className="flex items-center gap-3">
                  <Skeleton className="size-9 shrink-0" rounded="lg" />
                  <div className="min-w-0 flex-1">
                    <Skeleton
                      className={cn("h-3.5 max-w-full", width)}
                      rounded="md"
                    />
                    <Skeleton className="mt-1.5 h-3 w-24" rounded="md" />
                  </div>
                  <Skeleton className="h-3 w-10 shrink-0" rounded="md" />
                </div>
              ))}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}

export function AppLoadingSkeleton() {
  const pathname = usePathname();
  const variant = loadingVariantForPath(pathname);
  const fullHeight = FULL_HEIGHT_VARIANTS.has(variant);

  return (
    <div
      aria-busy="true"
      aria-label="Loading page"
      className={cn(
        "page-loading-enter",
        fullHeight && "flex h-full min-h-0 flex-1 flex-col",
      )}
    >
      <span role="status" className="sr-only">
        Loading page
      </span>
      <div
        aria-hidden="true"
        className={cn(
          fullHeight && "flex h-full min-h-0 flex-1 flex-col",
        )}
      >
        {variant === "messages" ? (
          <MessagesSkeleton />
        ) : variant === "calendar" ? (
          <CalendarSkeleton />
        ) : variant === "activities" ? (
          <ActivityListSkeleton />
        ) : variant === "activity-panel" ? (
          <ActivityPanelSkeleton />
        ) : variant === "settings" ? (
          <SettingsSkeleton />
        ) : variant === "chat" ? (
          <ChatSkeleton />
        ) : variant === "canvas" ? (
          <CanvasSkeleton />
        ) : (
          <WorkspaceSkeleton />
        )}
      </div>
    </div>
  );
}
