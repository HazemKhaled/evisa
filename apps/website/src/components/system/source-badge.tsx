"use client";

import { Layers, ShieldCheck } from "lucide-react";
import * as React from "react";

import type { Provenance } from "@/lib/system/provenance";
import { cn } from "@/lib/utils";

const ICON = { verified: ShieldCheck, multiple: Layers } as const;

const TONE: Record<Provenance["kind"], string> = {
  verified: "text-ok",
  multiple: "text-eta",
  unverified: "",
};

/**
 * The hero sits on a photograph with white type, where the paper tokens are
 * unreadable. This is the one place the mark needs a second treatment, and it
 * is deliberately limited to two light tones rather than a second palette.
 */
const TONE_ON_PHOTO: Record<Provenance["kind"], string> = {
  verified: "text-emerald-200",
  multiple: "text-amber-200",
  unverified: "",
};

export interface SourceBadgeProps {
  provenance: Provenance;
  locale?: string;
  className?: string;
  /** Render the sentence and its source links with no button and no state. */
  alwaysOpen?: boolean;
  /** `photo` on a hero image, where the paper tokens are unreadable. */
  tone?: "paper" | "photo";
}

/**
 * Where a status came from: an icon and its colour, nothing else in the row.
 *
 * The visible word was removed by design decision — 39,236 rows of provenance
 * text is clutter for a reader who only wants to know where they can go. What
 * stays is the mark, and the sentence on hover (desktop) or tap (mobile).
 *
 * Unverified renders nothing at all. No grey dot, no dash: a mark for "we do
 * not know" would teach the visitor to distrust every row, and the point of the
 * badge is trust, not doubt.
 *
 * The words are not lost with the visible text:
 *  - the button's accessible name is the whole sentence, so a screen reader
 *    hears the provenance without opening anything;
 *  - it is a real <button>, so it is reachable and openable by keyboard;
 *  - the panel opens on hover, on focus and on tap, and closes on Escape.
 */
export function SourceBadge({
  provenance,
  locale = "en",
  alwaysOpen = false,
  tone = "paper",
  className,
}: SourceBadgeProps) {
  const [open, setOpen] = React.useState(false);
  const id = React.useId();
  const ar = locale === "ar";

  // Nothing to say, so nothing is drawn.
  if (provenance.kind === "unverified") return null;

  const Icon = ICON[provenance.kind];
  const sentence = describeProvenance(provenance, ar);

  const links = provenance.urls.map((url, i) => (
    <a
      key={url}
      className={cn(
        "ms-1.5 font-medium whitespace-nowrap",
        tone === "photo" ? "text-white underline" : "text-action"
      )}
      href={url}
      rel="noopener"
      target="_blank"
    >
      {provenance.authorities[i] ?? url}
      <span aria-hidden> ↗</span>
    </a>
  ));

  if (alwaysOpen) {
    return (
      <div className={cn("inline-block", className)}>
        <span
          className={cn(
            "inline-flex items-center gap-1",
            (tone === "photo" ? TONE_ON_PHOTO : TONE)[provenance.kind]
          )}
        >
          <Icon aria-hidden className="size-3 shrink-0" />
        </span>
        <div
          className={cn(
            "text-small mt-1 leading-[1.45]",
            // On a photograph the sentence needs the same treatment as the
            // status chip above it: a tinted, blurred panel. White on the bare
            // image only clears 3:1 where the hero scrim is already dark, and
            // the badge sits at the top where it is lightest.
            tone === "photo"
              ? "rounded-token inline-block bg-black/60 px-2.5 py-1.5 text-white/85 backdrop-blur-sm"
              : "text-ink-soft"
          )}
        >
          {sentence}
          {links}
        </div>
      </div>
    );
  }

  return (
    <span
      className={cn("relative inline-flex", className)}
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
    >
      <button
        type="button"
        aria-label={sentence}
        aria-expanded={open}
        aria-describedby={open ? id : undefined}
        className={cn(
          "rounded-token inline-flex items-center justify-center",
          // a thumb has to be able to hit it: 44px on touch, compact on desktop
          "size-11 sm:size-5",
          "focus-visible:ring-action/45 focus-visible:ring-2 focus-visible:ring-offset-1 focus-visible:outline-none",
          (tone === "photo" ? TONE_ON_PHOTO : TONE)[provenance.kind]
        )}
        onClick={() => setOpen(v => !v)}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onKeyDown={e => {
          if (e.key === "Escape") setOpen(false);
        }}
      >
        <Icon aria-hidden className="size-3.5 shrink-0" />
      </button>

      {open ? (
        <span
          id={id}
          role="tooltip"
          className={cn(
            "rounded-token absolute end-0 top-full z-30 mt-1 w-72 sm:w-80",
            "border-line bg-ground text-small text-ink-soft shadow-elev-2 border px-2.5 py-2"
          )}
        >
          {sentence}
          {provenance.urls.map((url, i) => (
            <a
              key={url}
              className="text-action ms-1.5 font-medium whitespace-nowrap"
              href={url}
              rel="noopener"
              target="_blank"
            >
              {provenance.authorities[i] ?? url}
              <span aria-hidden> ↗</span>
            </a>
          ))}
        </span>
      ) : null}
    </span>
  );
}

/**
 * One sentence, used for the tooltip and for the accessible name.
 *
 * Named `describeProvenance`, not `describe`: a helper called `describe` in a
 * repo full of tests shadows Jest's global and silently registers no suites.
 */
export function describeProvenance(p: Provenance, ar: boolean): string {
  // Nothing is drawn for an unverified row, so there is no sentence to give.
  if (p.kind === "unverified") return "";
  const date = p.date;
  if (p.kind === "verified") {
    return ar
      ? `تم التحقق من طرفنا مع الجهات الحكومية${date ? ` بتاريخ ${date}` : ""}`
      : `Verified by us against government sources${date ? ` on ${date}` : ""}`;
  }
  // Aggregate: name the one source rather than claiming a plural.
  if (p.count === 1) {
    const one = p.authorities[0] ?? "";
    return ar
      ? `معلومة من ${one}${date ? ` بتاريخ ${date}` : ""}`
      : `Information from ${one}${date ? `, dated ${date}` : ""}`;
  }
  return ar
    ? `معلومة من مصادر متعددة${date ? ` بتاريخ ${date}` : ""}`
    : `Information from multiple sources${date ? `, dated ${date}` : ""}`;
}
