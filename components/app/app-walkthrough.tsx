"use client";

import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { useSearchParams } from "next/navigation";
import type { LucideIcon } from "lucide-react";
import {
  ArrowLeft,
  ArrowRight,
  Bot,
  Brain,
  CalendarCheck,
  CalendarDays,
  Check,
  ClipboardList,
  Compass,
  Dumbbell,
  Footprints,
  MessagesSquare,
  Settings,
  TrendingUp,
  Trophy,
  Users,
  Workflow,
  Wrench,
} from "lucide-react";
import { usePreferences } from "@/components/providers/preferences-provider";
import { Button } from "@/components/ui/button";

type TourStep = {
  id: string;
  title: string;
  description: string;
  icon: LucideIcon;
  /** Selectors for the element to spotlight. No targets centers the card. */
  targets?: readonly string[];
};

type Hole = {
  top: number;
  left: number;
  right: number;
  bottom: number;
};

const TOUR_QUERY_PARAM = "tour";
const TOUR_DELAY_MS = 450;
const SPOTLIGHT_PAD = 6;
const CARD_GAP = 14;
const EDGE = 12;
const useIsomorphicLayoutEffect =
  typeof window === "undefined" ? useEffect : useLayoutEffect;

function welcomeStep(description: string): TourStep {
  return {
    id: "welcome",
    icon: Compass,
    title: "A quick tour",
    description,
  };
}

function doneStep(description: string): TourStep {
  return { id: "done", icon: Check, title: "You're all set", description };
}

/**
 * Walkthrough steps for the current mode and viewport. Desktop steps point at
 * sidebar rows; phone steps point at the bottom tab bar and the More button.
 * Steps whose target is hidden or absent are filtered out before the tour.
 */
function buildTourSteps(mode: "athlete" | "coach", mobile: boolean): TourStep[] {
  const nav = (id: string) => `[data-tour="nav-${id}"]`;
  const phoneNav = (id: string) => `[data-tour="phone-nav-${id}"]`;
  const more = `[data-tour="phone-more"]`;
  const account = `[data-tour="account-menu"]`;
  const target = (id: string, inPhoneBar = true) =>
    mobile ? (inPhoneBar ? phoneNav(id) : more) : nav(id);
  const where = (text: string) => (mobile ? `In More. ${text}` : text);

  if (mode === "coach") {
    return [
      welcomeStep(
        "A quick look at the coach workspace. You can skip the tour at any time.",
      ),
      {
        id: "coach-today",
        icon: CalendarCheck,
        title: "Today",
        description:
          "See every athlete's sessions for today, who still needs a plan, and pending requests.",
        targets: [target("coach-today")],
      },
      {
        id: "coach-calendar",
        icon: CalendarDays,
        title: "Coach calendar",
        description: "Plan sessions for one athlete or several at once.",
        targets: [target("coach-calendar")],
      },
      {
        id: "athletes",
        icon: Users,
        title: "Athletes",
        description:
          "Invite athletes, review requests, and open an athlete to see their training.",
        targets: [target("athletes")],
      },
      {
        id: "workout-library",
        icon: Dumbbell,
        title: "Workout library",
        description: where(
          "Save workouts once and reuse them when planning for any athlete.",
        ),
        targets: [target("workout-library", false)],
      },
      {
        id: "messages",
        icon: MessagesSquare,
        title: "Messages",
        description: where(
          "Message your athletes and join groups like Zone2 Community.",
        ),
        targets: [target("messages")],
      },
      {
        id: "account",
        icon: Settings,
        title: "Account & settings",
        description: mobile
          ? "Open More to switch between Coach and Athlete, change the theme, connect apps, and update units."
          : "Switch between Coach and Athlete, change the theme, connect apps, and update units.",
        targets: [mobile ? more : account],
      },
      doneStep(
        "Your coach workspace is ready. Open any section from the sidebar or the bottom bar.",
      ),
    ];
  }

  return [
    welcomeStep(
      "A quick look at the main parts of zone2.fyi, plus a few tools you might not know yet. You can skip the tour at any time.",
    ),
    {
      id: "calendar",
      icon: CalendarDays,
      title: "Calendar",
      description:
        "Your home base. Plan sessions, see today's workout, and check activities side by side.",
      targets: [target("calendar")],
    },
    {
      id: "activities",
      icon: Footprints,
      title: "Activities",
      description:
        "Every recorded session lands here with splits, notes, and AI summaries.",
      targets: [target("activities")],
    },
    {
      id: "planning",
      icon: ClipboardList,
      title: "Planning",
      description:
        "Build workouts and race plans, then put them on your calendar.",
      targets: [target("planning")],
    },
    {
      id: "fitness",
      icon: TrendingUp,
      title: "Fitness & wellness",
      description:
        "Track fitness, fatigue, and form alongside sleep, HRV, and recovery.",
      targets: [target("fitness")],
    },
    {
      id: "progress",
      icon: Trophy,
      title: "Progress",
      description:
        "Quests, achievements, and consistency badges. Turn Progress on in Settings first.",
      targets: [target("progress")],
    },
    {
      id: "messages",
      icon: MessagesSquare,
      title: "Messages",
      description: where(
        "Chat with your coach and athletes, and join groups like Zone2 Community.",
      ),
      targets: [target("messages", false)],
    },
    {
      id: "ai",
      icon: Bot,
      title: "AI Coach",
      description: where(
        "Ask questions about your own training data and turn answers into workouts.",
      ),
      targets: [target("ai", false)],
    },
    {
      id: "brain",
      icon: Brain,
      title: "Athlete Brain",
      description: where(
        "Facts and notes you, the site, and the AI keep about your training.",
      ),
      targets: [target("brain", false)],
    },
    {
      id: "automation",
      icon: Workflow,
      title: "Automation",
      description: where(
        "Rules that tidy new Strava and intervals.icu activities on their own.",
      ),
      targets: [target("automation", false)],
    },
    {
      id: "tools",
      icon: Wrench,
      title: "Tools",
      description: where(
        "HR zones, pace curves, race predictions, and more calculators.",
      ),
      targets: [target("tools", false)],
    },
    {
      id: "account",
      icon: Settings,
      title: "Account & settings",
      description: mobile
        ? "Open More to switch between Athlete and Coach, change the theme, connect apps, and update units."
        : "Switch between Athlete and Coach, change the theme, connect apps, and update units.",
      targets: [mobile ? more : account],
    },
    doneStep(
      "Your training home is ready. Open any section from the sidebar or the bottom bar.",
    ),
  ];
}

function resolveTarget(targets: readonly string[]): HTMLElement | null {
  for (const selector of targets) {
    const element = document.querySelector<HTMLElement>(selector);
    if (!element) continue;
    const rect = element.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) return element;
  }
  return null;
}

/**
 * In-app product walkthrough. Starts when the app opens with `?tour=1`, which
 * the onboarding finish link adds. It blurs the app around one highlighted
 * target at a time and shows a short description with Back, Next, and Skip.
 */
export function AppWalkthrough() {
  const searchParams = useSearchParams();
  const tourRequested = searchParams.get(TOUR_QUERY_PARAM) === "1";
  const { preferences } = usePreferences();
  const accountMode = preferences.accountMode;

  const [active, setActive] = useState(false);
  const [steps, setSteps] = useState<TourStep[]>([]);
  const [index, setIndex] = useState(0);
  const [hole, setHole] = useState<Hole | null>(null);
  const [cardPos, setCardPos] = useState<{ top: number; left: number } | null>(
    null,
  );
  const handledRef = useRef(false);
  const cardRef = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const descriptionId = useId();

  // Start once for `?tour=1`, clean the address bar, and let the app paint
  // before measuring where the sidebar and bottom bar live. The short delay
  // also lets the saved account mode load before the mode's steps are built.
  useEffect(() => {
    if (!tourRequested) {
      handledRef.current = false;
      return;
    }
    if (handledRef.current) return;
    const url = new URL(window.location.href);
    url.searchParams.delete(TOUR_QUERY_PARAM);
    window.history.replaceState(
      window.history.state,
      "",
      `${url.pathname}${url.search}${url.hash}`,
    );
    const timer = window.setTimeout(() => {
      handledRef.current = true;
      const mobile = window.matchMedia("(max-width: 767px)").matches;
      const next = buildTourSteps(
        accountMode === "coach" ? "coach" : "athlete",
        mobile,
      ).filter((step) => !step.targets || resolveTarget(step.targets) !== null);
      if (next.length === 0) return;
      setSteps(next);
      setIndex(0);
      setActive(true);
    }, TOUR_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [accountMode, tourRequested]);

  const closeTour = useCallback(() => {
    setActive(false);
    setSteps([]);
    setIndex(0);
    setHole(null);
    setCardPos(null);
  }, []);

  const nextStep = useCallback(() => {
    if (index >= steps.length - 1) closeTour();
    else setIndex(index + 1);
  }, [closeTour, index, steps.length]);

  const prevStep = useCallback(() => {
    setIndex((current) => Math.max(0, current - 1));
  }, []);

  // Measure the highlighted target. Sidebar rows live in a scrolling column,
  // so bring the row into view before taking its rectangle.
  useIsomorphicLayoutEffect(() => {
    if (!active) return;
    const step = steps[index];
    if (!step) return;
    const measure = () => {
      if (!step.targets) {
        setHole(null);
        return;
      }
      const target = resolveTarget(step.targets);
      if (!target) {
        setHole(null);
        return;
      }
      const rect = target.getBoundingClientRect();
      const left = Math.max(0, rect.left - SPOTLIGHT_PAD);
      const top = Math.max(0, rect.top - SPOTLIGHT_PAD);
      const right = Math.min(window.innerWidth, rect.right + SPOTLIGHT_PAD);
      const bottom = Math.min(window.innerHeight, rect.bottom + SPOTLIGHT_PAD);
      if (right <= left || bottom <= top) {
        setHole(null);
        return;
      }
      setHole((current) =>
        current &&
        current.top === top &&
        current.left === left &&
        current.right === right &&
        current.bottom === bottom
          ? current
          : { top, left, right, bottom },
      );
    };
    if (step.targets) {
      resolveTarget(step.targets)?.scrollIntoView({
        block: "nearest",
        inline: "nearest",
      });
    }
    measure();
    window.addEventListener("resize", measure);
    window.addEventListener("scroll", measure, true);
    return () => {
      window.removeEventListener("resize", measure);
      window.removeEventListener("scroll", measure, true);
    };
  }, [active, index, steps]);

  // Place the description card beside the spotlight: right of sidebar rows,
  // above the phone tab bar, and centered when a step has no target.
  useIsomorphicLayoutEffect(() => {
    if (!active) return;
    const place = () => {
      const card = cardRef.current;
      if (!card) return;
      const cardWidth = card.offsetWidth;
      const cardHeight = card.offsetHeight;
      const viewportWidth = window.innerWidth;
      const viewportHeight = window.innerHeight;
      let left: number;
      let top: number;
      if (!hole) {
        left = (viewportWidth - cardWidth) / 2;
        top = (viewportHeight - cardHeight) / 2;
      } else {
        const width = hole.right - hole.left;
        const height = hole.bottom - hole.top;
        const isSidebar =
          viewportWidth >= 768 && hole.left <= 24 && hole.right <= 280;
        if (isSidebar) {
          left = hole.right + CARD_GAP;
          top = hole.top + height / 2 - cardHeight / 2;
        } else if (hole.top > viewportHeight * 0.55) {
          left = hole.left + width / 2 - cardWidth / 2;
          top = hole.top - CARD_GAP - cardHeight;
        } else {
          left = hole.left;
          top = hole.bottom + CARD_GAP;
          if (top + cardHeight > viewportHeight - EDGE) {
            top = hole.top - CARD_GAP - cardHeight;
          }
        }
      }
      left = Math.min(
        Math.max(EDGE, left),
        Math.max(EDGE, viewportWidth - cardWidth - EDGE),
      );
      top = Math.min(
        Math.max(EDGE, top),
        Math.max(EDGE, viewportHeight - cardHeight - EDGE),
      );
      setCardPos((current) =>
        current && current.left === left && current.top === top
          ? current
          : { left, top },
      );
    };
    place();
    window.addEventListener("resize", place);
    return () => window.removeEventListener("resize", place);
  }, [active, hole, index]);

  // Focus the card on every step and keep keyboard navigation inside it.
  useEffect(() => {
    if (!active) return;
    cardRef.current?.focus({ preventScroll: true });
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        closeTour();
        return;
      }
      if (event.key === "ArrowRight") {
        event.preventDefault();
        nextStep();
        return;
      }
      if (event.key === "ArrowLeft") {
        event.preventDefault();
        prevStep();
        return;
      }
      if (event.key !== "Tab") return;
      const container = cardRef.current;
      if (!container) return;
      const focusable = Array.from(
        container.querySelectorAll<HTMLElement>(
          'button:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])',
        ),
      ).filter((element) => element.getClientRects().length > 0);
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (!first || !last) {
        event.preventDefault();
        return;
      }
      const current = document.activeElement;
      if (event.shiftKey) {
        if (
          current === first ||
          current === container ||
          !container.contains(current)
        ) {
          event.preventDefault();
          last.focus();
        }
      } else if (current === last) {
        event.preventDefault();
        first.focus();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [active, closeTour, index, nextStep, prevStep]);

  if (!active) return null;
  const step = steps[index];
  if (!step) return null;
  const Icon = step.icon;
  const isFirst = index === 0;
  const isLast = index === steps.length - 1;
  const holeStyle = hole
    ? {
        top: hole.top,
        left: hole.left,
        width: hole.right - hole.left,
        height: hole.bottom - hole.top,
      }
    : null;

  return (
    <div className="fixed inset-0 z-[80]">
      {hole ? (
        <>
          <div
            aria-hidden="true"
            className="fixed left-0 right-0 top-0 touch-none bg-black/45 backdrop-blur-[2px]"
            style={{ height: hole.top }}
          />
          <div
            aria-hidden="true"
            className="fixed bottom-0 left-0 right-0 touch-none bg-black/45 backdrop-blur-[2px]"
            style={{ top: hole.bottom }}
          />
          <div
            aria-hidden="true"
            className="fixed left-0 touch-none bg-black/45 backdrop-blur-[2px]"
            style={{
              top: hole.top,
              width: hole.left,
              height: hole.bottom - hole.top,
            }}
          />
          <div
            aria-hidden="true"
            className="fixed right-0 touch-none bg-black/45 backdrop-blur-[2px]"
            style={{
              top: hole.top,
              left: hole.right,
              height: hole.bottom - hole.top,
            }}
          />
          <div
            aria-hidden="true"
            className="pointer-events-none fixed z-[81] rounded-[0.875rem] ring-2 ring-primary"
            style={holeStyle ?? undefined}
          />
        </>
      ) : (
        <div
          aria-hidden="true"
          className="fixed inset-0 touch-none bg-black/45 backdrop-blur-[2px]"
        />
      )}

      <div
        ref={cardRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={descriptionId}
        tabIndex={-1}
        className="fixed z-[82] w-[min(22rem,calc(100vw-1.5rem))] rounded-2xl border border-outline bg-surface p-4 shadow-panel outline-none sm:p-5"
        style={{
          top: cardPos?.top ?? 0,
          left: cardPos?.left ?? 0,
          visibility: cardPos ? "visible" : "hidden",
        }}
      >
        <div className="flex items-start gap-3">
          <span
            aria-hidden="true"
            className="grid size-9 shrink-0 place-items-center rounded-xl bg-primary-container text-on-primary-container"
          >
            <Icon className="size-4" strokeWidth={1.8} />
          </span>
          <div className="min-w-0 flex-1 pt-1">
            <h2
              id={titleId}
              className="text-sm font-semibold leading-tight text-on-surface"
            >
              {step.title}
            </h2>
          </div>
        </div>
        <p
          id={descriptionId}
          className="mt-2.5 text-sm leading-relaxed text-muted"
        >
          {step.description}
        </p>
        <div className="mt-4 flex flex-wrap items-center justify-between gap-x-2 gap-y-2 border-t border-outline pt-3.5">
          <span className="tnum text-xs text-muted">
            {index + 1} of {steps.length}
          </span>
          <div className="flex items-center gap-1.5">
            <Button
              variant="ghost"
              size="sm"
              onClick={closeTour}
              className="px-2.5"
            >
              Skip tour
            </Button>
            {isFirst ? null : (
              <Button
                variant="outline"
                size="sm"
                onClick={prevStep}
                aria-label="Previous step"
              >
                <ArrowLeft
                  aria-hidden="true"
                  className="size-3.5"
                  strokeWidth={1.9}
                />
                Back
              </Button>
            )}
            <Button size="sm" onClick={nextStep}>
              {isLast ? "Done" : isFirst ? "Start tour" : "Next"}
              {isLast ? (
                <Check
                  aria-hidden="true"
                  className="size-3.5"
                  strokeWidth={2.2}
                />
              ) : (
                <ArrowRight
                  aria-hidden="true"
                  className="size-3.5"
                  strokeWidth={1.9}
                />
              )}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
