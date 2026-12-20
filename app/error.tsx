"use client";

import Link from "next/link";
import { RefreshCw, TriangleAlert } from "lucide-react";
import { Brand } from "@/components/ui/brand";
import { Button, buttonClassName } from "@/components/ui/button";
import { MascotBadge } from "@/components/ui/mascot";

export default function RootError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="page-enter flex min-h-dvh flex-col">
      <header className="mx-auto flex w-full max-w-2xl items-center px-5 py-4 sm:px-6">
        <Brand href="/" size={30} />
      </header>
      <main
        id="main"
        className="mx-auto flex w-full max-w-2xl flex-1 items-start px-5 pt-8 sm:px-6 sm:pt-12"
      >
        <section className="w-full rounded-xl border border-outline bg-surface p-5 shadow-panel sm:p-6">
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0">
              <TriangleAlert
                aria-hidden="true"
                className="size-5 text-error"
                strokeWidth={1.75}
              />
              <h1 className="display-title mt-3 text-3xl text-on-surface">
                This page hit a snag
              </h1>
            </div>
            <MascotBadge pose="oops" size={56} className="mt-0.5" />
          </div>
          <p className="mt-1.5 max-w-lg text-sm leading-relaxed text-muted">
            Try loading the page again. If the problem stays, go back to the
            start. Nothing in your connected accounts was changed.
          </p>
          <div className="mt-5 flex flex-wrap gap-2.5">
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
        </section>
      </main>
    </div>
  );
}
