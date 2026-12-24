"use client";

import Link from "next/link";
import { useSyncExternalStore, type ReactNode } from "react";
import { ArrowRightLeft, Users } from "lucide-react";
import { usePreferences } from "@/components/providers/preferences-provider";
import { Button, buttonClassName } from "@/components/ui/button";
import { MascotBadge } from "@/components/ui/mascot";
import { writeAccountModeCookie } from "@/lib/account-mode";
import type { AccountInfo } from "@/lib/account/rules";

function subscribeNoop() {
  return () => {};
}

/**
 * Guard for coach pages. Coach tools need a signed-in zone2 account and
 * Coach mode. Demo and wearable-only sessions get a sign-in note instead.
 */
export function CoachModeGate({
  account,
  children,
}: {
  account: AccountInfo | null;
  children: ReactNode;
}) {
  const { preferences, setPreference } = usePreferences();
  const hydrated = useSyncExternalStore(
    subscribeNoop,
    () => true,
    () => false,
  );

  if (!account) {
    return (
      <div className="mx-auto max-w-lg rounded-2xl border border-dashed border-outline bg-surface-muted/40 px-5 py-10 text-center">
        <MascotBadge pose="rest" size={64} className="mx-auto" />
        <p className="mt-4 text-[0.68rem] font-semibold uppercase tracking-[0.14em] text-muted">
          Coach mode
        </p>
        <h2 className="display-title mt-1 text-2xl text-on-surface">
          Coaching needs a zone2 account
        </h2>
        <p className="mt-2 text-sm leading-relaxed text-muted">
          Sign in or create a free zone2 account to add athletes, plan
          activities, and save workouts. Demo mode and wearable-only sessions
          cannot use coaching.
        </p>
        <div className="mt-5 flex flex-wrap justify-center gap-2">
          <Link href="/" className={buttonClassName()}>
            Go to sign in
          </Link>
          <Link
            href="/settings"
            className={buttonClassName({ variant: "outline" })}
          >
            Open settings
          </Link>
        </div>
      </div>
    );
  }

  if (!hydrated) {
    return (
      <div aria-busy="true" aria-label="Loading coach mode" className="space-y-3">
        <span className="skeleton block h-9 w-48 rounded-lg" />
        <span className="skeleton block h-40 w-full rounded-2xl" />
      </div>
    );
  }

  if (preferences.accountMode !== "coach") {
    return (
      <div className="mx-auto max-w-lg rounded-2xl surface-3d px-5 py-8 text-center shadow-panel">
        <span
          aria-hidden="true"
          className="mx-auto grid size-12 place-items-center rounded-2xl bg-surface-container text-muted"
        >
          <Users className="size-5" strokeWidth={1.8} />
        </span>
        <h2 className="display-title mt-3 text-2xl text-on-surface">
          You are in Athlete mode
        </h2>
        <p className="mt-2 text-sm leading-relaxed text-muted">
          Switch to Coach mode to manage athletes, plan their activities, and
          open the coach workout library.
        </p>
        <div className="mt-5 flex flex-wrap justify-center gap-2">
          <Button
            onClick={() => {
              setPreference({ accountMode: "coach" });
              writeAccountModeCookie("coach");
            }}
          >
            <ArrowRightLeft
              aria-hidden="true"
              className="size-4"
              strokeWidth={1.8}
            />
            Switch to Coach mode
          </Button>
          <Link
            href="/calendar"
            className={buttonClassName({ variant: "outline" })}
          >
            Back to calendar
          </Link>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}
