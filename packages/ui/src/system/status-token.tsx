import * as React from "react";

import { cn } from "../lib/utils";

export type StatusTone = "ok" | "arrival" | "eta" | "req" | "stop" | "neutral";

const TONE: Record<StatusTone, string> = {
  ok: "bg-ok-tint text-ok",
  arrival: "bg-arrival-tint text-arrival",
  eta: "bg-eta-tint text-eta",
  req: "bg-req-tint text-req",
  stop: "bg-stop-tint text-stop",
  neutral: "bg-neutral-tint text-neutral-ink",
};

/**
 * A status is a small tinted token, not a badge and not a pill: it sits in a
 * column of other tokens and has to be comparable at a glance. Dot plus words,
 * never colour alone — the site must survive a colour-blind reader and a
 * black-and-white print of the page.
 *
 * Presentation only. The mapping from a database status to a tone and a label
 * belongs to the app that owns that vocabulary (apps/website/src/lib/system/
 * status.ts), so this package never depends on the website.
 */
export function StatusToken({
  tone,
  label,
  className,
}: {
  tone: StatusTone;
  label: string;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "rounded-token inline-flex items-center gap-1.5 px-2 py-[3px]",
        "text-micro font-semibold whitespace-nowrap",
        TONE[tone],
        className
      )}
    >
      <span aria-hidden className="size-1.5 shrink-0 rounded-full bg-current" />
      {label}
    </span>
  );
}
