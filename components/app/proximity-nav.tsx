/* Adapted from React Bits LineSidebar — https://reactbits.dev — Copyright (c) 2026 David Haz. MIT + Commons Clause. See components/reactbits/LICENSE.md. */
"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  type CSSProperties,
} from "react";
import type { LucideIcon } from "lucide-react";

export type ProximityNavItem = {
  href: string;
  label: string;
  icon: LucideIcon;
};

type Falloff = "linear" | "smooth" | "sharp";

const FALLOFF_CURVES: Record<Falloff, (p: number) => number> = {
  linear: (p) => p,
  smooth: (p) => p * p * (3 - 2 * p),
  sharp: (p) => p * p * p,
};

export function isActivePath(pathname: string, href: string): boolean {
  return pathname === href || pathname.startsWith(`${href}/`);
}

/**
 * Sidebar navigation with the React Bits LineSidebar proximity effect.
 * Hovering near an item shifts and tints it toward the accent colour. The
 * current route stays pinned at full strength. Every item is a real link.
 */
export function ProximityNav({
  items,
  className = "",
  proximityRadius = 96,
  maxShift = 4,
  smoothing = 110,
}: {
  items: readonly ProximityNavItem[];
  className?: string;
  proximityRadius?: number;
  maxShift?: number;
  smoothing?: number;
}) {
  const pathname = usePathname();
  const listRef = useRef<HTMLUListElement>(null);
  const itemRefs = useRef<(HTMLLIElement | null)[]>([]);
  const targetsRef = useRef<number[]>([]);
  const currentRef = useRef<number[]>([]);
  const activeRef = useRef(-1);
  const reduceRef = useRef(false);
  const kickRef = useRef<() => void>(() => {});

  const activeIndex = useMemo(() => {
    const index = items.findIndex((item) => isActivePath(pathname, item.href));
    return index >= 0 ? index : -1;
  }, [items, pathname]);

  useEffect(() => {
    const query = window.matchMedia?.("(prefers-reduced-motion: reduce)");
    reduceRef.current = Boolean(query?.matches);
    const onChange = () => {
      reduceRef.current = Boolean(query?.matches);
    };
    query?.addEventListener("change", onChange);
    return () => query?.removeEventListener("change", onChange);
  }, []);

  useEffect(() => {
    let raf: number | null = null;
    let last = 0;
    const tau = Math.max(smoothing, 1) / 1000;

    const step = (now: number) => {
      const dt = Math.min((now - last) / 1000, 0.05);
      last = now;
      const k = 1 - Math.exp(-dt / tau);
      let moving = false;
      const list = itemRefs.current;
      for (let i = 0; i < list.length; i++) {
        const el = list[i];
        if (!el) continue;
        const target = Math.max(
          targetsRef.current[i] ?? 0,
          activeRef.current === i ? 1 : 0,
        );
        const cur = currentRef.current[i] ?? 0;
        const next = cur + (target - cur) * k;
        const settled = Math.abs(target - next) < 0.0015;
        const value = settled ? target : next;
        currentRef.current[i] = value;
        el.style.setProperty("--effect", value.toFixed(4));
        if (!settled) moving = true;
      }
      raf = moving ? requestAnimationFrame(step) : null;
    };

    kickRef.current = () => {
      if (reduceRef.current) return;
      if (raf != null) cancelAnimationFrame(raf);
      last = performance.now();
      raf = requestAnimationFrame(step);
    };

    return () => {
      if (raf != null) cancelAnimationFrame(raf);
      raf = null;
      kickRef.current = () => {};
    };
  }, [smoothing]);

  useEffect(() => {
    activeRef.current = activeIndex;
    targetsRef.current = targetsRef.current.map(() => 0);
    if (reduceRef.current) {
      itemRefs.current.forEach((el, i) => {
        if (!el) return;
        const value = i === activeIndex ? 1 : 0;
        currentRef.current[i] = value;
        el.style.setProperty("--effect", value.toFixed(4));
      });
      return;
    }
    kickRef.current();
  }, [activeIndex, items, pathname]);

  const handlePointerMove = useCallback(
    (event: React.PointerEvent<HTMLUListElement>) => {
      if (reduceRef.current) return;
      const list = listRef.current;
      if (!list) return;
      const rect = list.getBoundingClientRect();
      const pointerY = event.clientY - rect.top;
      itemRefs.current.forEach((el, i) => {
        if (!el) return;
        const center = el.offsetTop + el.offsetHeight / 2;
        const distance = Math.abs(pointerY - center);
        targetsRef.current[i] = FALLOFF_CURVES.smooth(
          Math.max(0, 1 - distance / proximityRadius),
        );
      });
      kickRef.current();
    },
    [proximityRadius],
  );

  const handlePointerLeave = useCallback(() => {
    if (reduceRef.current) return;
    targetsRef.current = targetsRef.current.map(() => 0);
    kickRef.current();
  }, []);

  return (
    <nav
      aria-label="Primary"
      className={`proximity-nav ${className}`.trim()}
      style={{ "--proximity-shift": `${maxShift}px` } as CSSProperties}
    >
      <ul
        ref={listRef}
        onPointerMove={handlePointerMove}
        onPointerLeave={handlePointerLeave}
        className="flex list-none flex-col gap-1"
      >
        {items.map((item, index) => {
          const active = isActivePath(pathname, item.href);
          const Icon = item.icon;
          return (
            <li
              key={item.href}
              ref={(el) => {
                itemRefs.current[index] = el;
              }}
              className="proximity-item"
            >
              <Link
                href={item.href}
                aria-current={active ? "page" : undefined}
                onFocus={() => {
                  targetsRef.current[index] = 1;
                  kickRef.current();
                }}
                onBlur={() => {
                  targetsRef.current[index] = 0;
                  kickRef.current();
                }}
                className="proximity-link group relative flex h-10 items-center gap-3 rounded-xl px-3 text-sm font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              >
                <span
                  aria-hidden="true"
                  className="proximity-pill pointer-events-none absolute inset-0 rounded-xl bg-[color-mix(in_oklab,var(--primary)_11%,transparent)]"
                />
                <span
                  aria-hidden="true"
                  className="proximity-marker pointer-events-none absolute left-0 top-1/2 h-5 w-[3px] -translate-y-1/2 rounded-full bg-primary"
                />
                <span className="relative inline-flex items-center gap-3">
                  <Icon
                    aria-hidden="true"
                    className="size-[18px] shrink-0"
                    strokeWidth={1.8}
                  />
                  <span>{item.label}</span>
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
