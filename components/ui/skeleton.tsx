import { cn } from "@/lib/utils";

export function Skeleton({
  className,
  rounded = "full",
}: {
  className?: string;
  rounded?: "full" | "2xl" | "3xl" | "xl" | "md";
}) {
  const radius = {
    full: "rounded-full",
    "3xl": "rounded-3xl",
    "2xl": "rounded-2xl",
    xl: "rounded-xl",
    md: "rounded-md",
  }[rounded];

  return (
    <div
      aria-hidden="true"
      className={cn("skeleton", radius, className)}
    />
  );
}
