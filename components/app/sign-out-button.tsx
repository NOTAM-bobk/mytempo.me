"use client";

import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { LoaderCircle, LogOut } from "lucide-react";
import {
  Button,
  type ButtonSize,
  type ButtonVariant,
} from "@/components/ui/button";
import { ApiClientError, apiJson } from "@/lib/api-client";
import { clearOfflineSnapshot } from "@/lib/offline-snapshot";
import { cn } from "@/lib/utils";

export function SignOutButton({
  variant = "outline",
  size = "md",
  className,
  buttonClassName,
}: {
  variant?: ButtonVariant;
  size?: ButtonSize;
  className?: string;
  buttonClassName?: string;
}) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [isPending, setIsPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSignOut() {
    if (isPending) return;
    setIsPending(true);
    setError(null);

    try {
      await apiJson<{ ok: true }>("/api/auth/disconnect", {
        method: "POST",
      });
      await clearOfflineSnapshot();
      queryClient.clear();
      router.replace("/");
      router.refresh();
    } catch (caught) {
      setError(
        caught instanceof ApiClientError
          ? caught.message
          : "Could not sign out. Try again.",
      );
      setIsPending(false);
    }
  }

  return (
    <div className={cn("flex flex-col items-start gap-2", className)}>
      <Button
        variant={variant}
        size={size}
        onClick={handleSignOut}
        disabled={isPending}
        className={buttonClassName}
      >
        {isPending ? (
          <LoaderCircle
            aria-hidden="true"
            className="size-4 animate-spin"
          />
        ) : (
          <LogOut aria-hidden="true" className="size-4" strokeWidth={1.75} />
        )}
        {isPending ? "Signing out..." : "Sign out"}
      </Button>
      {error ? (
        <p role="alert" className="text-sm text-error">
          {error}
        </p>
      ) : null}
    </div>
  );
}
