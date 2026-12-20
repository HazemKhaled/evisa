import { cva, type VariantProps } from "class-variance-authority";
import { ArrowUpRight } from "lucide-react";
import * as React from "react";

import { cn } from "../lib/utils";

/**
 * The only button that leaves the site.
 *
 * One solid action per screen. `quiet` is for a second action on the same row
 * and never for the main one. A monetised link always says where it goes and
 * always carries rel="sponsored nofollow"; a customer-first link that pays
 * nothing carries neither the sponsored rel nor the commission disclosure.
 */
const actionButton = cva(
  [
    "inline-flex items-center justify-center gap-1.5 whitespace-nowrap",
    "rounded-control font-medium transition-colors duration-[var(--dur-1)] ease-[var(--ease)]",
    "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action/45 focus-visible:ring-offset-2",
  ],
  {
    variants: {
      variant: {
        solid: "bg-action text-on-action hover:bg-action-hover",
        quiet: "text-action hover:bg-muted",
        outline: "border border-line-strong text-ink hover:bg-surface",
      },
      size: {
        sm: "h-8 px-3 text-small",
        md: "h-10 px-4 text-small",
      },
    },
    defaultVariants: { variant: "solid", size: "sm" },
  }
);

export interface ActionButtonProps
  extends
    React.AnchorHTMLAttributes<HTMLAnchorElement>,
    VariantProps<typeof actionButton> {
  href: string;
  /**
   * The partner this click pays for, or null when nothing does.
   *
   * null renders a plain link: no sponsored rel, no data-partner, and the
   * page must not show a commission disclosure next to it. A disclosure on a
   * link we earn nothing from is a false claim, not a safety margin.
   */
  partner: string | null;
  /** Where on the page it was: "hub-row", "destination-cta", "visa-type". */
  placement: string;
  showArrow?: boolean;
}

export function ActionButton({
  className,
  variant,
  size,
  partner,
  placement,
  showArrow = true,
  children,
  ...props
}: ActionButtonProps) {
  const monetised = partner != null;
  return (
    <a
      className={cn(actionButton({ variant, size }), className)}
      data-affiliate={monetised ? partner : undefined}
      data-monetised={monetised ? "true" : "false"}
      data-placement={placement}
      rel={monetised ? "sponsored nofollow noopener" : "noopener"}
      target="_blank"
      {...props}
    >
      {children}
      {showArrow ? (
        <ArrowUpRight aria-hidden className="size-3.5 shrink-0" />
      ) : null}
    </a>
  );
}

export { actionButton };
