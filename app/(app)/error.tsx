"use client";

import Link from "next/link";
import { RefreshCw, TriangleAlert } from "lucide-react";
import { PageHeading } from "@/components/app/page-heading";
import { Button, buttonClassName } from "@/components/ui/button";
import { MascotBadge } from "@/components/ui/mascot";

export default function AppError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="space-y-6">
      <PageHeading title="Something went wrong" icon={TriangleAlert}>
        <MascotBadge pose="oops" size={48} />
      </PageHeading>
      <section className="rounded-xl border border-outline bg-surface p-5 shadow-panel sm:p-6">
        <div className="flex items-start gap-3.5">
          <TriangleAlert
            aria-hidden="true"
            className="mt-0.5 size-[18px] shrink-0 text-error"
            strokeWidth={1.75}
          />
          <div className="min-w-0">
            <h2 className="text-lg font-semibold leading-snug text-on-surface">
              The page hit an unexpected error
            </h2>
            <p className="mt-1.5 max-w-xl text-sm leading-relaxed text-muted">
              Try this screen again. If it keeps failing, reload the page or go
              back to the start. Nothing in your connected accounts was
              changed.
            </p>
            <div className="mt-4 flex flex-wrap gap-2.5">
              <Button onClick={reset}>
                <RefreshCw aria-hidden="true" className="size-4" strokeWidth={1.75} />
                Try again
              </Button>
              <Link
                href="/"
                className={buttonClassName({ variant: "outline" })}
              >
                Go to start
              </Link>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
