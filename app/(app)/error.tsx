"use client";

import Link from "next/link";
import { RefreshCw, TriangleAlert } from "lucide-react";
import { PageHeading } from "@/components/app/page-heading";
import { Button, buttonClassName } from "@/components/ui/button";

export default function AppError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="space-y-6 sm:space-y-8">
      <PageHeading
        title="Something went wrong"
        description="This screen could not load."
      />
      <section className="rounded-[2rem] border border-outline bg-surface p-6 sm:p-8">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-start sm:gap-6">
          <div className="grid size-12 shrink-0 place-items-center rounded-2xl bg-error-container text-on-error-container">
            <TriangleAlert aria-hidden="true" className="size-5" />
          </div>
          <div className="min-w-0">
            <h2 className="display-title text-[1.55rem] text-on-surface">
              The page hit an unexpected error.
            </h2>
            <p className="mt-2 max-w-xl text-[0.95rem] leading-relaxed text-muted">
              Try this screen again. If it keeps failing, reload the page or
              return to the calendar. Nothing in your intervals.icu account was
              changed.
            </p>
            <div className="mt-5 flex flex-wrap gap-3">
              <Button onClick={reset}>
                <RefreshCw aria-hidden="true" className="size-4" />
                Try again
              </Button>
              <Link
                href="/calendar"
                className={buttonClassName({ variant: "outline" })}
              >
                Go to calendar
              </Link>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
