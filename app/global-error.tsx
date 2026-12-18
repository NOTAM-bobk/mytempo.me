"use client";

export default function GlobalError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang="en">
      <body className="min-h-dvh bg-[#071418] font-sans text-[#eaf3f0] antialiased">
        <main className="mx-auto flex min-h-dvh w-full max-w-xl flex-col justify-center px-5 py-12">
          <p className="text-sm font-semibold text-[#ff9a70]">Splitline</p>
          <h1 className="mt-3 text-4xl font-bold tracking-tight">
            The app could not start.
          </h1>
          <p className="mt-3 text-base leading-relaxed text-[#9bb2b0]">
            Reload the page to try again. If the problem stays, check that
            SESSION_SECRET is set in your hosting dashboard, then redeploy.
          </p>
          <div className="mt-6">
            <button
              type="button"
              onClick={reset}
              className="inline-flex h-11 items-center justify-center rounded-full bg-[#ff9a70] px-5 text-sm font-semibold text-[#3b1200]"
            >
              Try again
            </button>
          </div>
        </main>
      </body>
    </html>
  );
}
