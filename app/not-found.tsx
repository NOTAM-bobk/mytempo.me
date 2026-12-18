import Link from "next/link";
import { Brand } from "@/components/ui/brand";
import { buttonClassName } from "@/components/ui/button";

export default function NotFound() {
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="mx-auto flex w-full max-w-2xl items-center px-5 py-4 sm:px-6">
        <Brand href="/" size={30} />
      </header>
      <main
        id="main"
        className="mx-auto flex w-full max-w-2xl flex-1 items-start px-5 pt-10 sm:px-6 sm:pt-14"
      >
        <section className="w-full rounded-2xl border border-outline bg-surface p-5 sm:p-6">
          <p className="tnum text-sm text-muted">404</p>
          <h1 className="mt-1.5 text-2xl font-semibold tracking-[-0.02em] text-on-surface">
            This page does not exist
          </h1>
          <p className="mt-1.5 max-w-lg text-sm leading-relaxed text-muted">
            The address does not match a page in Splitline. Go back to the start
            to keep going.
          </p>
          <Link
            href="/"
            className={buttonClassName({ className: "mt-5" })}
          >
            Back to Splitline
          </Link>
        </section>
      </main>
    </div>
  );
}
