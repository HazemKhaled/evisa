import { cn } from "@repo/utils";
import Image from "next/image";

import { getTranslation } from "@/app/i18n";
import type { DestinationWithVisaTypes } from "@/lib/services/country-service";
import type { VisaEligibilityInfo } from "@/lib/services/visa-service";
import { getCountryFlagEmoji } from "@/lib/utils/visa-type-utils";

interface DestinationHeroProps {
  destination: DestinationWithVisaTypes;
  locale: string;
  className?: string;
  passportCode?: string;
  eligibilityInfo: VisaEligibilityInfo | null;
  /** When false, hide the destination-blog link (no published posts in locale). */
  showTravelGuides?: boolean;
}

const ELIGIBILITY_CONFIG: Record<
  string,
  { color: string; bgClass: string; textClass: string; borderClass: string }
> = {
  visa_free: {
    color: "green",
    bgClass: "bg-green-500/10",
    textClass: "text-green-700",
    borderClass: "border-green-400",
  },
  on_arrival: {
    color: "blue",
    bgClass: "bg-blue-500/10",
    textClass: "text-blue-700",
    borderClass: "border-blue-400",
  },
  eta: {
    color: "amber",
    bgClass: "bg-amber-500/10",
    textClass: "text-amber-700",
    borderClass: "border-amber-400",
  },
  required: {
    color: "orange",
    bgClass: "bg-orange-500/10",
    textClass: "text-orange-700",
    borderClass: "border-orange-400",
  },
  not_allowed: {
    color: "red",
    bgClass: "bg-red-500/10",
    textClass: "text-red-700",
    borderClass: "border-red-400",
  },
};

export async function DestinationHero({
  destination,
  locale,
  className,
  passportCode,
  eligibilityInfo,
  showTravelGuides = false,
}: DestinationHeroProps) {
  const { t } = await getTranslation(locale, "destination-page", {
    keyPrefix: "hero",
  });
  const { t: tMeta } = await getTranslation(locale, "destination-page", {
    keyPrefix: "meta",
  });

  // Map eligibility status to translation key
  const getStatusLabel = (status: string) => {
    const keyMap: Record<string, string> = {
      visa_free: "visaFreeStatus",
      on_arrival: "visaOnArrivalStatus",
      eta: "etaStatus",
      required: "visaRequiredStatus",
      not_allowed: "notAllowedStatus",
    };
    return tMeta(keyMap[status] || status);
  };

  return (
    <section className={cn("relative overflow-hidden", className)}>
      {/* Hero Image with Overlay */}
      <div className="relative h-96 sm:h-[500px]">
        {destination.heroImage ? (
          <Image
            src={destination.heroImage}
            alt={`${destination.localizedName} landscape`}
            fill
            className="object-cover"
            priority
            sizes="100vw"
          />
        ) : (
          <div className="absolute inset-0 bg-gradient-to-br from-blue-600 via-purple-600 to-blue-800">
            {/* Pattern overlay for visual interest */}
            <div className="absolute inset-0 opacity-20">
              <svg className="h-full w-full" xmlns="http://www.w3.org/2000/svg">
                <defs>
                  <pattern
                    id="hero-pattern"
                    x="0"
                    y="0"
                    width="40"
                    height="40"
                    patternUnits="userSpaceOnUse"
                  >
                    <circle cx="20" cy="20" r="2" fill="currentColor" />
                  </pattern>
                </defs>
                <rect width="100%" height="100%" fill="url(#hero-pattern)" />
              </svg>
            </div>
          </div>
        )}

        {/* Gradient overlay for better text readability */}
        <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/30 to-black/10" />

        {/* Country Flag */}
        <div className="absolute end-6 top-6">
          <div className="flex h-12 w-16 flex-col items-center justify-center gap-0.5 rounded-sm bg-white shadow-lg">
            <span className="text-xl leading-none" aria-hidden="true">
              {getCountryFlagEmoji(destination.code)}
            </span>
            <span className="text-xs font-bold tracking-wide text-gray-800">
              {destination.code}
            </span>
          </div>
        </div>

        {/* Passport Eligibility Badge */}
        {passportCode && eligibilityInfo && (
          <div className="absolute start-6 top-6 z-10">
            <div
              className={cn(
                "inline-flex items-center gap-2 rounded-lg px-3 py-2 backdrop-blur-sm",
                ELIGIBILITY_CONFIG[eligibilityInfo.eligibilityStatus]
                  ?.bgClass ?? "bg-gray-500/10"
              )}
            >
              <span className="text-sm">
                {getCountryFlagEmoji(passportCode)}
                {eligibilityInfo.passportName || passportCode}
              </span>
              <span className="text-xs font-semibold">
                {getStatusLabel(eligibilityInfo.eligibilityStatus)}
              </span>
              {eligibilityInfo.maxStayDays && (
                <span className="ms-2 text-xs opacity-80">
                  ({tMeta("maxStayDays", { days: eligibilityInfo.maxStayDays })}
                  )
                </span>
              )}
            </div>
          </div>
        )}

        {/* Hero Content */}
        <div className="absolute inset-0 flex items-end">
          <div className="container mx-auto px-4 pb-12">
            <div className="max-w-3xl">
              {/* Country Name */}
              <h1 className="mb-4 text-4xl font-bold text-white drop-shadow-lg sm:text-5xl lg:text-6xl">
                {destination.localizedName}
              </h1>

              {/* Quick Stats */}
              <div className="mb-6 flex flex-wrap items-center gap-4">
                <div className="rounded-lg bg-white/20 px-4 py-2 backdrop-blur-sm">
                  <div className="text-sm text-white/80">{t("visaTypes")}</div>
                  <div className="text-lg font-semibold text-white">
                    {destination.totalVisaTypes}
                  </div>
                </div>

                {destination.hasVisaFreeEntry && (
                  <div className="rounded-lg bg-green-500/20 px-4 py-2 backdrop-blur-sm">
                    <div className="text-sm font-medium text-green-100">
                      {t("visaFreeAvailable")}
                    </div>
                  </div>
                )}

                {destination.hasVisaOnArrival && (
                  <div className="rounded-lg bg-blue-500/20 px-4 py-2 backdrop-blur-sm">
                    <div className="text-sm font-medium text-blue-100">
                      {t("visaOnArrivalAvailable")}
                    </div>
                  </div>
                )}
              </div>

              {/* Description */}
              {destination.about && (
                <p className="max-w-2xl text-lg leading-relaxed text-white/90 drop-shadow-sm">
                  {destination.about}
                </p>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Quick Access Bar */}
      <div className="bg-background/95 border-t backdrop-blur-sm">
        <div className="container mx-auto px-4 py-4">
          <div className="flex flex-wrap items-center gap-4">
            <div className="text-muted-foreground flex items-center gap-2 text-sm">
              <svg
                className="h-4 w-4"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z"
                />
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M15 11a3 3 0 11-6 0 3 3 0 016 0z"
                />
              </svg>
              {destination.continent}
              {destination.region && ` • ${destination.region}`}
            </div>

            {showTravelGuides && (
              <div className="ms-auto flex items-center gap-4">
                <a
                  href={`/${locale}/d/${destination.code}/blog`}
                  className="text-primary hover:text-primary/80 text-sm transition-colors"
                >
                  {t("viewTravelGuides")}
                </a>
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
