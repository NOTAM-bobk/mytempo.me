"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import {
  Activity,
  ArrowLeftRight,
  BatteryMedium,
  Bot,
  CalendarClock,
  Gauge,
  HeartPulse,
  ListOrdered,
  MoreHorizontal,
  Timer,
  type LucideIcon,
} from "lucide-react";
import { getScreenToolIds, type TopBarToolId } from "@/lib/top-bar-tools";
import { cn } from "@/lib/utils";

export type TopBarTool = {
  id: TopBarToolId;
  href: string;
  label: string;
  shortLabel: string;
  icon: LucideIcon;
  intervalsOnly: boolean;
};

/**
 * Quick tools shown in the top bar. The bar measures the free width and keeps
 * as many tools as fit; the rest move into a More menu, so phones and wide
 * screens both show the right number of tools.
 */
export const TOP_BAR_TOOLS: readonly TopBarTool[] = [
  {
    id: "plan",
    href: "/planning",
    label: "Plan workout",
    shortLabel: "Plan",
    icon: CalendarClock,
    intervalsOnly: false,
  },
  {
    id: "ai",
    href: "/ai",
    label: "Ask AI",
    shortLabel: "AI",
    icon: Bot,
    intervalsOnly: false,
  },
  {
    id: "predictor",
    href: "/tools?tool=predictor",
    label: "Race predictor",
    shortLabel: "Predictor",
    icon: Timer,
    intervalsOnly: true,
  },
  {
    id: "splits",
    href: "/tools?tool=splits",
    label: "Splits calculator",
    shortLabel: "Splits",
    icon: ListOrdered,
    intervalsOnly: true,
  },
  {
    id: "convert",
    href: "/tools?tool=convert",
    label: "Distance converter",
    shortLabel: "Convert",
    icon: ArrowLeftRight,
    intervalsOnly: true,
  },
  {
    id: "form",
    href: "/tools?tool=form",
    label: "Training form",
    shortLabel: "Form",
    icon: Activity,
    intervalsOnly: true,
  },
  {
    id: "zones",
    href: "/tools?tool=zones",
    label: "Training zones",
    shortLabel: "Zones",
    icon: Gauge,
    intervalsOnly: true,
  },
  {
    id: "stamina",
    href: "/tools?tool=stamina",
    label: "Stamina calculator",
    shortLabel: "Stamina",
    icon: BatteryMedium,
    intervalsOnly: true,
  },
  {
    id: "age",
    href: "/tools?tool=age",
    label: "Heart rate by age",
    shortLabel: "Age",
    icon: HeartPulse,
    intervalsOnly: true,
  },
];

const CHIP_CLASS =
  "inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg px-2 text-xs font-medium transition-[background-color,color,transform] duration-150 active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary sm:px-2.5";

function ToolChipContent({
  tool,
  active,
}: {
  tool: TopBarTool;
  active: boolean;
}) {
  const Icon = tool.icon;
  return (
    <>
      <Icon
        aria-hidden="true"
        className={cn("size-4 shrink-0", active && "text-primary")}
        strokeWidth={1.75}
      />
      <span className="hidden lg:inline">{tool.shortLabel}</span>
    </>
  );
}

function isToolActive(
  tool: TopBarTool,
  pathname: string,
  query: string,
): boolean {
  const [path, search = ""] = tool.href.split("?");
  if (!path) return false;
  if (!search) return pathname === path || pathname.startsWith(`${path}/`);
  return pathname === path && query === search;
}

export function TopBarTools({
  intervalsConnected,
}: {
  intervalsConnected: boolean;
}) {
  const pathname = usePathname();
  const query = useSearchParams().toString();
  const allowedToolIds = new Set(getScreenToolIds(pathname));
  const tools = TOP_BAR_TOOLS.filter(
    (tool) =>
      allowedToolIds.has(tool.id) &&
      (!tool.intervalsOnly || intervalsConnected),
  );
  const containerRef = useRef<HTMLDivElement>(null);
  const rulerRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const panelId = useId();
  const [fitCount, setFitCount] = useState(tools.length);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const container = containerRef.current;
    const ruler = rulerRef.current;
    if (!container || !ruler) return;

    const measure = () => {
      const available = container.clientWidth;
      if (available <= 0) return;
      const toolEls = Array.from(
        ruler.querySelectorAll<HTMLElement>("[data-ruler-tool]"),
      );
      const widths = toolEls.map((element) => element.getBoundingClientRect().width);
      const moreWidth =
        ruler
          .querySelector<HTMLElement>("[data-ruler-more]")
          ?.getBoundingClientRect().width ?? 0;
      const gapValue = parseFloat(getComputedStyle(ruler).columnGap || "4");
      const gap = Number.isFinite(gapValue) ? gapValue : 4;
      const total = widths.reduce((sum, width) => sum + width, 0) +
        Math.max(0, widths.length - 1) * gap;

      if (total <= available + 0.5) {
        setFitCount(widths.length);
        return;
      }

      let count = 0;
      let used = 0;
      for (let index = 0; index < widths.length; index += 1) {
        const nextUsed =
          used + (count > 0 ? gap : 0) + (widths[index] ?? 0);
        if (nextUsed + gap + moreWidth > available + 0.5) break;
        used = nextUsed;
        count = index + 1;
      }
      setFitCount(count);
    };

    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(container);
    observer.observe(ruler);
    window.addEventListener("resize", measure);
    let cancelled = false;
    if (typeof document !== "undefined" && "fonts" in document) {
      void document.fonts.ready.then(() => {
        if (!cancelled) measure();
      });
    }
    return () => {
      cancelled = true;
      observer.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [pathname, tools.length]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!containerRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setOpen(false);
      buttonRef.current?.focus();
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  if (tools.length === 0) return null;

  const fit = Math.min(fitCount, tools.length);
  const overflows = fit < tools.length;
  const visibleTools = overflows ? tools.slice(0, fit) : tools;
  const overflowTools = overflows ? tools.slice(fit) : [];

  return (
    <div
      ref={containerRef}
      className="flex min-w-0 flex-1 items-center justify-end"
    >
      <div className="relative flex items-center gap-0.5 sm:gap-1">
        <nav aria-label="Quick tools" className="flex items-center gap-0.5 sm:gap-1">
          {visibleTools.map((tool) => {
            const active = isToolActive(tool, pathname, query);
            return (
              <Link
                key={tool.href}
                href={tool.href}
                aria-label={tool.label}
                title={tool.label}
                aria-current={active ? "page" : undefined}
                className={cn(
                  CHIP_CLASS,
                  active
                    ? "bg-surface-muted text-on-surface"
                    : "text-muted hover:bg-surface-muted hover:text-on-surface",
                )}
              >
                <ToolChipContent tool={tool} active={active} />
              </Link>
            );
          })}
        </nav>

        {overflows && overflowTools.length > 0 ? (
          <button
            ref={buttonRef}
            type="button"
            onClick={() => setOpen((value) => !value)}
            aria-label={`More tools (${overflowTools.length})`}
            aria-haspopup="true"
            aria-expanded={open}
            aria-controls={panelId}
            title="More tools"
            className={cn(
              CHIP_CLASS,
              "text-muted hover:bg-surface-muted hover:text-on-surface",
              open && "bg-surface-muted text-on-surface",
            )}
          >
            <MoreHorizontal
              aria-hidden="true"
              className="size-4 shrink-0"
              strokeWidth={1.75}
            />
            <span className="hidden lg:inline">More</span>
          </button>
        ) : null}

        {open && overflowTools.length > 0 ? (
          <div
            id={panelId}
            aria-label="More tools"
            className="menu-enter absolute right-0 top-[calc(100%+0.375rem)] z-50 w-64 max-w-[calc(100vw-2rem)] rounded-xl border border-outline bg-[color-mix(in_oklab,var(--surface)_92%,transparent)] p-1.5 shadow-panel backdrop-blur-xl"
          >
            <ul>
              {overflowTools.map((tool) => {
                const Icon = tool.icon;
                const active = isToolActive(tool, pathname, query);
                return (
                  <li key={tool.href}>
                    <Link
                      href={tool.href}
                      onClick={() => setOpen(false)}
                      aria-current={active ? "page" : undefined}
                      className={cn(
                        "flex h-9 items-center gap-2.5 rounded-lg px-2.5 text-[0.8125rem] font-medium transition-colors duration-150 hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary",
                        active
                          ? "bg-surface-muted text-on-surface"
                          : "text-on-surface",
                      )}
                    >
                      <Icon
                        aria-hidden="true"
                        className={cn(
                          "size-4 shrink-0",
                          active ? "text-primary" : "text-muted",
                        )}
                        strokeWidth={1.75}
                      />
                      <span className="min-w-0 truncate">{tool.label}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ) : null}

        {/* Hidden ruler that mirrors chip widths at the current breakpoint.
            It sits in a zero-size clipped box so it never widens the page. */}
        <div
          aria-hidden="true"
          className="pointer-events-none invisible absolute left-0 top-0 h-0 w-0 overflow-hidden"
        >
          <div
            ref={rulerRef}
            className="flex w-max items-center gap-0.5 sm:gap-1"
          >
            {tools.map((tool) => (
              <span key={tool.href} data-ruler-tool className={CHIP_CLASS}>
                <ToolChipContent tool={tool} active={false} />
              </span>
            ))}
            <span data-ruler-more className={CHIP_CLASS}>
              <MoreHorizontal aria-hidden="true" className="size-4 shrink-0" strokeWidth={1.75} />
              <span className="hidden lg:inline">More</span>
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
