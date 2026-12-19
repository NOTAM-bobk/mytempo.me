"use client";

export default function GlobalError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang="en">
      <body className="min-h-dvh bg-[#051317] font-sans text-[#edf6f3] antialiased">
        <main className="mx-auto flex min-h-dvh w-full max-w-xl flex-col justify-center px-5 py-12">
          <p className="wordmark text-xl leading-none">mytempo.me</p>
          <h1 className="mt-4 text-3xl font-semibold tracking-[-0.02em]">
            The app could not start
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-[#9badaa]">
            Reload the page to try again.
          </p>
          <div className="mt-6">
            <button
              type="button"
              onClick={reset}
              className="inline-flex h-10 items-center justify-center rounded-lg bg-[#ff9a70] px-4 text-sm font-medium text-[#3a1200]"
            >
              Try again
            </button>
          </div>
        </main>
      </body>
    </html>
  );
}
