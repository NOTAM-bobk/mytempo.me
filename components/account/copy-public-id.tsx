"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Copy } from "lucide-react";
import { cn } from "@/lib/utils";

/** Copy a public account ID to the clipboard with a short confirmation. */
export function CopyPublicIdButton({
  publicId,
  showLabel = false,
  className,
}: {
  publicId: string;
  showLabel?: boolean;
  className?: string;
}) {
  const [copied, setCopied] = useState(false);
  const [failed, setFailed] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    },
    [],
  );

  function markCopied() {
    setFailed(false);
    setCopied(true);
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => setCopied(false), 1800);
  }

  async function handleCopy() {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(publicId);
      } else {
        const input = document.createElement("textarea");
        input.value = publicId;
        input.setAttribute("readonly", "");
        input.style.position = "fixed";
        input.style.opacity = "0";
        document.body.appendChild(input);
        input.select();
        const ok = document.execCommand("copy");
        document.body.removeChild(input);
        if (!ok) throw new Error("Copy failed");
      }
      markCopied();
    } catch {
      setFailed(true);
      setCopied(false);
    }
  }

  return (
    <button
      type="button"
      onClick={() => void handleCopy()}
      aria-label={`Copy public ID ${publicId}`}
      title={failed ? "Could not copy. Select the ID and copy it." : "Copy public ID"}
      className={cn(
        showLabel
          ? "inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg border border-outline-strong bg-surface px-2.5 text-xs font-medium text-on-surface transition-colors hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          : "grid size-7 shrink-0 place-items-center rounded-md text-muted transition-colors hover:bg-surface hover:text-on-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary",
        className,
      )}
    >
      {copied ? (
        <Check aria-hidden="true" className="size-3.5 text-secondary" strokeWidth={2.2} />
      ) : (
        <Copy aria-hidden="true" className="size-3.5" strokeWidth={1.8} />
      )}
      {showLabel ? <span>{copied ? "Copied" : "Copy"}</span> : null}
      <span role="status" aria-live="polite" className="sr-only">
        {copied ? "Public ID copied" : failed ? "Could not copy the public ID" : ""}
      </span>
    </button>
  );
}
