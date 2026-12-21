import type { ReactNode } from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { LegalLinks } from "@/components/legal/legal-links";
import { Brand } from "@/components/ui/brand";
import { buttonClassName } from "@/components/ui/button";

const LAST_UPDATED = "December 19, 2026";

/** Stable anchor for deep links such as /privacy#ai-assistant-optional. */
function sectionId(title: string): string {
  return title
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function LegalSection({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <section
      id={sectionId(title)}
      className="scroll-mt-6 rounded-xl border border-outline bg-surface p-5 shadow-panel sm:p-6"
    >
      <h2 className="display-title text-xl text-on-surface">{title}</h2>
      <div className="mt-3 text-[0.95rem] leading-relaxed text-muted">
        {children}
      </div>
    </section>
  );
}

export function LegalPage({
  title,
  intro,
  currentPath,
  children,
}: {
  title: string;
  intro: ReactNode;
  currentPath: string;
  children: ReactNode;
}) {
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="mx-auto flex w-full max-w-3xl items-center justify-between px-4 py-5 sm:px-6">
        <Brand href="/" size={30} />
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium text-muted transition-colors duration-150 hover:bg-surface-muted hover:text-on-surface"
        >
          <ArrowLeft aria-hidden="true" className="size-4" />
          Home
        </Link>
      </header>

      <main
        id="main"
        className="page-enter mx-auto w-full max-w-3xl flex-1 px-4 pb-16 pt-4 sm:px-6 sm:pt-8"
      >
        <h1 className="display-title text-[clamp(2.2rem,7vw,3.2rem)] text-on-surface">
          {title}
        </h1>
        <p className="mt-3 max-w-2xl text-base leading-relaxed text-muted">
          {intro}
        </p>

        <div className="mt-8 space-y-4">{children}</div>

        <p className="mt-8 text-xs leading-relaxed text-muted">
          mytempo.me is an independent app. It is not affiliated with or
          endorsed by intervals.icu, Garmin, Strava, COROS, WHOOP, Apple,
          OpenAI, or any other provider. All product names and marks are the
          property of their respective owners. Last updated {LAST_UPDATED}.
        </p>

        <LegalLinks currentPath={currentPath} className="-mx-2.5 mt-4" />

        <Link
          href="/"
          className={buttonClassName({
            variant: "outline",
            className: "mt-6",
          })}
        >
          Back to mytempo.me
        </Link>
      </main>
    </div>
  );
}
