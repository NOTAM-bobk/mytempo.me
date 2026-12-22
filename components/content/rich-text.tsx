import Link from "next/link";
import { Fragment, type ReactNode } from "react";

const INLINE_PATTERN = /(\*\*[^*]+\*\*|\[[^\]]+\]\([^)]+\))/g;
const LINK_PATTERN = /^\[([^\]]+)\]\(([^)]+)\)$/;

/** Render short inline formatting: **bold** and [label](/path) links. */
export function RichText({
  text,
  className,
}: {
  text: string;
  className?: string;
}) {
  const parts = text.split(INLINE_PATTERN);
  const content: ReactNode[] = parts.map((part, index) => {
    if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
      return <strong key={index}>{part.slice(2, -2)}</strong>;
    }
    const link = LINK_PATTERN.exec(part);
    if (link) {
      const label = link[1] ?? "";
      const href = link[2] ?? "";
      if (href.startsWith("/")) {
        return (
          <Link key={index} href={href}>
            {label}
          </Link>
        );
      }
      if (href.startsWith("#")) {
        return (
          <a key={index} href={href}>
            {label}
          </a>
        );
      }
      return (
        <a key={index} href={href} target="_blank" rel="noopener noreferrer">
          {label}
        </a>
      );
    }
    return <Fragment key={index}>{part}</Fragment>;
  });
  return className ? <span className={className}>{content}</span> : <>{content}</>;
}
