import { Layers, ShieldCheck } from "lucide-react";

import type { Provenance } from "@/lib/system/provenance";
import { cn } from "@/lib/utils";

const ICON = { verified: ShieldCheck, multiple: Layers } as const;

const TONE: Record<Provenance["kind"], string> = {
  verified: "text-ok",
  multiple: "text-eta",
  unverified: "",
};

/**
 * On a hero photograph the paper tokens are unreadable, so the mark switches to
 * two light icon tones and the panel to a dark scrim. Two classes, not a second
 * palette.
 */
const TONE_ON_PHOTO: Record<Provenance["kind"], string> = {
  verified: "text-emerald-200",
  multiple: "text-amber-200",
  unverified: "",
};

export interface SourceBadgeProps {
  provenance: Provenance;
  /**
   * The sentence in the visitor's language, from `provenanceLabels(t)`.
   * Required: the component used to decide between an Arabic and an English
   * sentence itself, which left every other locale reading English.
   */
  labels: ProvenanceLabels;
  /** "photo" is for a claim on a hero image; everything else is paper. */
  tone?: "paper" | "photo";
  /** Which edge of the trigger the panel hangs from. */
  align?: "start" | "end";
  className?: string;
}

/**
 * Where a status came from: an icon and its colour, and the sentence on hover.
 *
 * Nothing is permanently on the page. The visitor sees a mark; passing over it
 * reveals the sentence with the source and its link, and moving away hides it
 * again. Unverified renders nothing at all — no trigger, no empty container.
 *
 * The disclosure is CSS only: `group-hover` for a pointer and
 * `group-focus-within` for a keyboard and for a tap. No tooltip library, no
 * state and no "use client": the component is plain markup, so it renders the
 * same on a cached hero and inside a client row.
 *
 * The accessible name carries the sentence, so a screen reader gets the
 * provenance without hovering anything.
 */
export function SourceBadge({
  provenance,
  labels,
  tone = "paper",
  align = "start",
  className,
}: SourceBadgeProps) {
  // Nothing to say, so nothing is drawn — not even a container.
  if (provenance.kind === "unverified") return null;

  const Icon = ICON[provenance.kind];
  const sentence = describeProvenance(provenance, labels);
  const onPhoto = tone === "photo";

  return (
    <span className={cn("group/source relative inline-flex", className)}>
      <button
        type="button"
        aria-label={sentence}
        className={cn(
          "rounded-token inline-flex items-center justify-center",
          // a thumb has to be able to hit it: 44px on touch, compact on desktop
          "size-11 sm:size-5",
          "focus-visible:ring-action/45 focus-visible:ring-2 focus-visible:ring-offset-1 focus-visible:outline-none",
          (onPhoto ? TONE_ON_PHOTO : TONE)[provenance.kind]
        )}
      >
        <Icon aria-hidden className="size-3.5 shrink-0" />
      </button>

      <span
        role="tooltip"
        className={cn(
          "pointer-events-none invisible absolute top-full z-30 mt-1 w-72 max-w-[calc(100vw-3rem)] opacity-0 sm:w-80",
          align === "end" ? "end-0" : "start-0",
          "rounded-token text-small px-2.5 py-2 leading-[1.45]",
          "transition-opacity duration-[var(--dur-1)]",
          "group-hover/source:pointer-events-auto group-hover/source:visible group-hover/source:opacity-100",
          "group-focus-within/source:pointer-events-auto group-focus-within/source:visible group-focus-within/source:opacity-100",
          onPhoto
            ? "bg-black/60 text-white/90 backdrop-blur-sm"
            : "border-line bg-ground text-ink-soft shadow-elev-2 border"
        )}
      >
        {sentence}
        {provenance.urls.map((url, i) => (
          <a
            key={url}
            className={cn(
              "ms-1.5 font-medium break-words",
              onPhoto ? "text-white underline" : "text-action"
            )}
            href={url}
            rel="noopener"
            target="_blank"
          >
            {provenance.authorities[i] ?? url}
            <span aria-hidden> ↗</span>
          </a>
        ))}
      </span>
    </span>
  );
}

/**
 * The provenance sentence, in the visitor's language.
 *
 * Four templates rather than two languages: the sentence used to be an Arabic
 * or an English template literal, so de/es/fr/it/pt/ru read English, and the
 * date was interpolated inside the literal so no translator could reorder it.
 */
export interface ProvenanceLabels {
  verified: string;
  verifiedWithDate: string;
  compiled: string;
  compiledWithDate: string;
}

/** Anything that answers a translation key with a string. */
type Translate = (key: string) => string;

/** Reads the four templates out of a `common` namespace translator. */
export function provenanceLabels(t: Translate): ProvenanceLabels {
  return {
    verified: t("provenance.verified"),
    verifiedWithDate: t("provenance.verifiedWithDate"),
    compiled: t("provenance.compiled"),
    compiledWithDate: t("provenance.compiledWithDate"),
  };
}

/**
 * One sentence, used for the tooltip and for the accessible name.
 *
 * Two states below authority is one too many: whether the row rests on one
 * dataset or two is a detail that helps nobody reading a visa page, and two
 * tiers of "not verified" invite the reader to think one of them is better.
 * The label says the true thing once, and the date it carries is an update,
 * never a verification.
 *
 * Named `describeProvenance`, not `describe`: a helper called `describe` in a
 * repo full of tests shadows Jest's global and silently registers no suites.
 */
export function describeProvenance(
  p: Provenance,
  labels: ProvenanceLabels
): string {
  // Nothing is drawn for an unverified row, so there is no sentence to give.
  if (p.kind === "unverified") return "";
  const date = p.date;
  if (p.kind === "verified") {
    return date
      ? labels.verifiedWithDate.replace("{{date}}", date)
      : labels.verified;
  }
  // Everything that is not authority says so, whatever it rests on.
  return date
    ? labels.compiledWithDate.replace("{{date}}", date)
    : labels.compiled;
}
