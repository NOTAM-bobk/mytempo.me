"use client";

import Link from "next/link";
import { RefreshCw, TriangleAlert } from "lucide-react";
import { Brand } from "@/components/ui/brand";
import { Button, buttonClassName } from "@/components/ui/button";

export default function RootError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="mx-auto flex w-full max-w-3xl items-center px-4 py-5 sm:px-6">
        <Brand href="/" size={34} />
      </header>
      <main
        id="main"
        className="mx-auto flex w-full max-w-3xl flex-1 items-start px-4 pt-8 sm:px-6 sm:pt-14"
      >
        <section className="w-full rounded-[2rem] border border-outline bg-surface p-6 shadow-lift sm:p-8">
          <div className="grid size-12 place-items-center rounded-2xl bg-error-container text-on-error-container">
            <TriangleAlert aria-hidden="true" className="size-5" />
          </div>
          <h1 className="display-title mt-5 text-[2rem] text-on-surface">
            This page hit a snag.
          </h1>
          <p className="mt-2 max-w-lg text-[0.95rem] leading-relaxed text-muted">
            Try loading the page again. If the problem stays, go back to the
            start. Nothing in your intervals.icu account was changed.
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Button onClick={reset}>
              <RefreshCw aria-hidden="true" className="size-4" />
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
