"use client";

import { cn } from "@repo/utils";
import Image from "next/image";
import Link from "next/link";

import { getCountryFlagUrl } from "@/lib/utils/flag-utils";

interface CountryCardProps {
  code: string;
  localizedName: string;
  /**
   * The pill to show, or `null` for no pill. A passport-independent card may
   * only show a pill it can support as a fact about the destination; `null` is
   * the honest answer when we hold no such fact, and it must render nothing
   * rather than a vaguer claim.
   */
  visaType: string | null;
  href: string;
  heroImage?: string | null;
  /** Badge copy for the card's visa-type pill, from the locale files. */
  visaBadges: VisaBadgeLabels;
}

const VISA_TYPE_STYLES: Record<
  string,
  { badge: keyof VisaBadgeLabels; color: string }
> = {
  evisa: { badge: "evisa", color: "bg-blue-100 text-blue-800" },
  eta: { badge: "eta", color: "bg-green-100 text-green-800" },
  "visa-free": { badge: "visaFree", color: "bg-emerald-100 text-emerald-800" },
  // A passport-independent surface cannot claim visa-free for a destination:
  // the answer depends on the traveller's passport, so it states what is true
  // and sends the reader to the eligibility checker.
  "check-requirements": {
    badge: "checkRequirements",
    color: "bg-emerald-100 text-emerald-800",
  },
  "on-arrival": { badge: "onArrival", color: "bg-amber-100 text-amber-800" },
  visa: { badge: "visa", color: "bg-gray-100 text-gray-800" },
};

/** Card badge copy, resolved from the `destinations-list` namespace. */
export interface VisaBadgeLabels {
  evisa: string;
  eta: string;
  visaFree: string;
  checkRequirements: string;
  onArrival: string;
  visa: string;
}

function getVisaTypeInfo(
  visaType: string | null,
  labels: VisaBadgeLabels
): { label: string; color: string } | null {
  if (!visaType) return null;
  const normalized = visaType.toLowerCase().replace(/[_\s-]+/g, "-");
  const entry = VISA_TYPE_STYLES[normalized];
  if (!entry) {
    return { label: visaType, color: "bg-gray-100 text-gray-800" };
  }
  return { label: labels[entry.badge], color: entry.color };
}

export function CountryCard({
  code,
  localizedName,
  visaType,
  href,
  heroImage,
  visaBadges,
}: CountryCardProps) {
  const flagUrl = getCountryFlagUrl(code);
  const visaInfo = getVisaTypeInfo(visaType, visaBadges);

  return (
    <Link
      href={href}
      className={cn(
        "group block",
        "focus:ring-primary rounded-lg focus:ring-2 focus:ring-offset-2 focus:outline-none"
      )}
    >
      <div
        className={cn(
          "bg-card rounded-lg border p-4 transition-all duration-200",
          "group-hover:border-primary/20 group-hover:shadow-lg"
        )}
      >
        <div
          className={cn(
            "relative mb-3 aspect-[3/2] overflow-hidden rounded-lg",
            "bg-muted"
          )}
        >
          {heroImage ? (
            <Image
              src={heroImage}
              alt=""
              fill
              className="object-cover opacity-30 transition-opacity duration-300 group-hover:opacity-50"
              sizes="(max-width: 768px) 50vw, (max-width: 1024px) 33vw, (max-width: 1280px) 25vw, 20vw"
            />
          ) : (
            <div className="bg-muted/50 absolute inset-0 flex items-center justify-center" />
          )}
          <Image
            src={flagUrl}
            alt=""
            width={40}
            height={30}
            className="relative z-10 mx-auto object-contain drop-shadow-sm"
            aria-hidden="true"
          />
        </div>

        <h3 className="text-foreground group-hover:text-primary text-center font-semibold transition-colors">
          {localizedName}
        </h3>

        {visaInfo ? (
          <div className="mt-2 flex items-center justify-center">
            <span
              className={cn(
                "inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium",
                visaInfo.color
              )}
            >
              {visaInfo.label}
            </span>
          </div>
        ) : null}
      </div>
    </Link>
  );
}
