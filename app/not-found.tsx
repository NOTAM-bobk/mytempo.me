import Link from "next/link";
import { Brand } from "@/components/ui/brand";
import { buttonClassName } from "@/components/ui/button";

export default function NotFound() {
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="mx-auto flex w-full max-w-3xl items-center px-4 py-5 sm:px-6">
        <Brand href="/" size={34} />
      </header>
      <main
        id="main"
        className="mx-auto flex w-full max-w-3xl flex-1 items-start px-4 pt-10 sm:px-6 sm:pt-16"
      >
        <section className="w-full rounded-[2rem] border border-outline bg-surface p-6 shadow-lift sm:p-8">
          <p className="tnum text-sm font-semibold text-secondary">404</p>
          <h1 className="display-title mt-3 text-[2.1rem] text-on-surface">
            This page is off the route.
          </h1>
          <p className="mt-2 max-w-lg text-[0.95rem] leading-relaxed text-muted">
            The address does not match a page in Splitline. Head back to the
            calendar to keep going.
          </p>
          <Link href="/" className={buttonClassName({ className: "mt-6" })}>
            Back to Splitline
          </Link>
        </section>
      </main>
    </div>
  );
}
