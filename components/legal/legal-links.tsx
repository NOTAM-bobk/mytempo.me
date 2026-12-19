import Link from "next/link";
import { cn } from "@/lib/utils";

const LEGAL_LINKS = [
  { href: "/privacy", label: "Privacy" },
  { href: "/terms", label: "Terms" },
  { href: "/cookies", label: "Cookies" },
  { href: "/security", label: "Security" },
] as const;

export function LegalLinks({
  className,
  currentPath,
}: {
  className?: string;
  currentPath?: string;
}) {
  return (
    <nav
      aria-label="Legal"
      className={cn("flex flex-wrap items-center gap-x-1 gap-y-0.5", className)}
    >
      {LEGAL_LINKS.map((link) => {
        const isCurrent = link.href === currentPath;
        return (
          <Link
            key={link.href}
            href={link.href}
            aria-current={isCurrent ? "page" : undefined}
            className={cn(
              "rounded-lg px-2.5 py-1.5 text-[0.8125rem] font-medium transition-colors duration-150 hover:bg-surface-muted hover:text-on-surface",
              isCurrent ? "text-on-surface" : "text-muted",
            )}
          >
            {link.label}
          </Link>
        );
      })}
    </nav>
  );
}
