import Link from "next/link";
import { Brand } from "@/components/ui/brand";
import { buttonClassName } from "@/components/ui/button";
import { MascotBadge } from "@/components/ui/mascot";

export default function NotFound() {
  return (
    <div className="page-enter flex min-h-dvh flex-col">
      <header className="mx-auto flex w-full max-w-2xl items-center px-5 py-4 sm:px-6">
        <Brand href="/" size={30} />
      </header>
      <main
        id="main"
        className="mx-auto flex w-full max-w-2xl flex-1 items-start px-5 pt-10 sm:px-6 sm:pt-14"
      >
        <section className="w-full rounded-xl border border-outline bg-surface p-5 shadow-panel sm:p-6">
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0">
              <p className="tnum text-sm text-muted">404</p>
              <h1 className="display-title mt-2 text-3xl text-on-surface">
                This page does not exist
              </h1>
            </div>
            <MascotBadge pose="oops" size={56} className="mt-0.5" />
          </div>
          <p className="mt-1.5 max-w-lg text-sm leading-relaxed text-muted">
            The address does not match a page in mytempo.me. Go back to the
            start to keep going.
          </p>
          <Link
            href="/"
            className={buttonClassName({ className: "mt-5" })}
          >
            Back to mytempo.me
          </Link>
        </section>
      </main>
    </div>
  );
}
