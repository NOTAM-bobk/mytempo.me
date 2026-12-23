import type { ButtonHTMLAttributes } from "react";
import { cn } from "@/lib/utils";

export type ButtonVariant = "primary" | "tonal" | "outline" | "ghost" | "danger";
export type ButtonSize = "sm" | "md" | "lg" | "icon";

// shadcn/ui Button, rounded variant: pill shape, shadow-xs, a 3px ring on
// focus and primary/90 on hover.
const base =
  "inline-flex shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-full font-medium leading-none outline-none transition-all duration-150 disabled:pointer-events-none disabled:opacity-50 focus-visible:ring-[3px] focus-visible:ring-ring/50 [&_svg]:pointer-events-none [&_svg]:shrink-0";

const variants: Record<ButtonVariant, string> = {
  primary: "bg-primary text-on-primary shadow-xs hover:bg-primary/90",
  tonal: "bg-surface-container text-on-surface shadow-xs hover:bg-surface-container/80",
  outline:
    "border border-input bg-background text-on-surface shadow-xs hover:bg-surface-container dark:bg-input/30 dark:hover:bg-input/50",
  ghost: "text-on-surface hover:bg-surface-container dark:hover:bg-surface-container/60",
  danger:
    "bg-error text-white shadow-xs hover:bg-error/90 focus-visible:ring-error/30 dark:bg-error/60",
};

const sizes: Record<ButtonSize, string> = {
  sm: "h-8 gap-1.5 px-3 text-[0.8125rem]",
  md: "h-9 px-4 text-sm",
  lg: "h-10 px-6 text-sm",
  icon: "size-9 p-0",
};

export function buttonClassName(options?: {
  variant?: ButtonVariant;
  size?: ButtonSize;
  className?: string;
}): string {
  const { variant = "primary", size = "md", className } = options ?? {};
  return cn(base, variants[variant], sizes[size], className);
}

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant;
  size?: ButtonSize;
};

export function Button({
  variant = "primary",
  size = "md",
  className,
  type = "button",
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      className={buttonClassName({ variant, size, className })}
      {...props}
    />
  );
}
