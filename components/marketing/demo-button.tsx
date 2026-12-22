"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, LoaderCircle } from "lucide-react";
import { demoErrorMessage, startDemoSession } from "@/lib/start-demo";
import { cn } from "@/lib/utils";

/** One-click entry to the read-only demo session. */
export function DemoButton({ className }: { className?: string }) {
  const router = useRouter();
  const [isPending, setIsPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function startDemo() {
    if (isPending) return;
    setError(null);
    setIsPending(true);
    try {
      await startDemoSession();
      router.replace("/calendar");
      router.refresh();
    } catch (cause) {
      setError(demoErrorMessage(cause));
      setIsPending(false);
    }
  }

  return (
    <span className="lp-demo">
      <button
        type="button"
        className={cn("lp-btn", className ?? "lp-btn-light")}
        onClick={() => void startDemo()}
        disabled={isPending}
        aria-busy={isPending || undefined}
      >
        {isPending ? (
          <LoaderCircle aria-hidden="true" className="lp-btn-icon lp-spin" />
        ) : null}
        {isPending ? "Opening the demo…" : "Open the live demo"}
        {isPending ? null : (
          <ArrowRight aria-hidden="true" className="lp-btn-icon" />
        )}
      </button>
      <span role="status" aria-live="polite" className="lp-demo-error">
        {error}
      </span>
    </span>
  );
}
