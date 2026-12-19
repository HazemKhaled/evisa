import { AspectRatio, Card, CardContent } from "@repo/ui";
import { cn } from "@repo/utils";
import Image from "next/image";
import Link from "next/link";

import { getCountryFlagEmoji } from "@/lib/utils/visa-type-utils";

/**
 * The single destination card, used by the home page, the related-destinations
 * strip on a destination page and the destinations catalog. The photo carries
 * the name; everything else is optional so the same component serves a
 * four-card marketing row and a 195-row catalog without a second look.
 */
export interface CountryCardProps {
  code: string;
  localizedName: string;
  href: string;
  heroImage?: string | null;
  /**
   * Localized alt for the hero photo. Omit where the country name is already
   * rendered as text on the card: the photo is then decorative and announcing
   * it would only repeat the name.
   */
  imageAlt?: string;
  /** Short description rendered under the photo. */
  about?: string | null;
  /**
   * Raw visa-type token (`eVisa`, `VISA_FREE`, `check-requirements`, ...). The
   * badge renders only when this and `visaBadges` are both given. `null` is a
   * deliberate "no supported claim" and must render no badge at all rather than
   * a vaguer one.
   */
  visaType?: string | null;
  visaBadges?: VisaBadgeLabels;
  className?: string;
}

/** Card badge copy, resolved from the `destinations-list` namespace. */
export interface VisaBadgeLabels {
  evisa: string;
  eta: string;
  visaFree: string;
  checkRequirements: string;
  onArrival: string;
  visa: string;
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

function getVisaTypeInfo(visaType: string, labels: VisaBadgeLabels) {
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
  href,
  heroImage,
  imageAlt,
  about,
  visaType,
  visaBadges,
  className,
}: CountryCardProps) {
  const visaInfo =
    visaType && visaBadges ? getVisaTypeInfo(visaType, visaBadges) : null;

  return (
    <Link
      href={href}
      className={cn(
        "group block rounded-lg",
        "focus:ring-primary focus:ring-2 focus:ring-offset-2 focus:outline-none",
        className
      )}
    >
      <Card className="overflow-hidden border-0 shadow-none transition-transform duration-300 group-hover:scale-[1.02]">
        <CardContent className="p-0">
          <AspectRatio ratio={16 / 9} className="relative overflow-hidden">
            {heroImage ? (
              <Image
                src={heroImage}
                alt={imageAlt ?? ""}
                fill
                className="object-cover transition-transform duration-500 group-hover:scale-110"
                sizes="(max-width: 640px) 100vw, (max-width: 768px) 50vw, (max-width: 1024px) 33vw, (max-width: 1280px) 25vw, 20vw"
                loading="lazy"
                decoding="async"
              />
            ) : (
              <div
                aria-hidden="true"
                className="from-primary/80 to-primary absolute inset-0 bg-gradient-to-br"
              >
                <div className="absolute inset-0 flex items-center justify-center">
                  <div className="bg-background/20 rounded-full p-4">
                    <div className="text-primary-foreground text-4xl">
                      {getCountryFlagEmoji(code) || code.substring(0, 2)}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* Overlay gradient for better text readability */}
            <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-black/20 to-transparent" />

            {/* Country name on the photo; the code below it is decorative */}
            <div className="absolute inset-x-4 bottom-4">
              <h3 className="text-xl font-bold text-white drop-shadow-lg">
                {localizedName}
              </h3>
              <p
                aria-hidden="true"
                className="text-xs font-medium tracking-wide text-white/80 uppercase"
              >
                {code}
              </p>
            </div>

            {visaInfo && (
              <span
                className={cn(
                  "absolute end-3 top-3 z-10 inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-medium shadow-sm",
                  visaInfo.color
                )}
              >
                {visaInfo.label}
              </span>
            )}
          </AspectRatio>

          {about && (
            <div className="p-4">
              <p className="text-muted-foreground line-clamp-2 text-sm leading-relaxed">
                {about}
              </p>
            </div>
          )}
        </CardContent>
      </Card>
    </Link>
  );
}
