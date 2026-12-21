import Image from "next/image";
import Link from "next/link";

import type { PassportDestinationStatus } from "@/lib/services/visa-service";

import { CountryFlag } from "../ui/country-flag";

/**
 * Hero photograph for the passport hub and the passport index.
 *
 * The rest of the site opens with a photo, so the hub does too. The image is
 * nationality-neutral (a passport against an airplane window) because the hub
 * renders for every passport, and it is dark enough at the top for white
 * heading text over the gradient.
 */
export const PASSPORT_HUB_HERO_IMAGE =
  "https://images.unsplash.com/photo-1530469525856-cf37954301f7?auto=format&fit=crop&w=1920&q=80";

export const HUB_STATUS_ORDER: PassportDestinationStatus[] = [
  "visa_free",
  "on_arrival",
  "eta",
  "required",
  "unknown",
  "not_allowed",
];

interface PassportHubHeroProps {
  locale: string;
  passportCode: string;
  passportName: string;
  heading: string;
  subheading: string;
  imageAlt: string;
  mobilityScore: number;
  mobilityScoreLabel: string;
  /** What the score counts, stated beside the number. */
  scoreDefinition: string;
  /** ISO date of the newest eligibility row behind the number, or null. */
  dataAsOf?: string | null;
  /** Localized "Data last updated {{date}}" line; rendered only with a date. */
  dataAsOfLabel: string;
  /**
   * Says how many destinations the score leaves out and why. Rendered only
   * when something is excluded, so the denominator is never a number the
   * visitor cannot reconcile with the data.
   */
  excludedNote?: string;
  statusCounts: Record<PassportDestinationStatus, number>;
  statusLabels: Record<PassportDestinationStatus, string>;
  breadcrumbLabels: {
    home: string;
    destinations: string;
    passports: string;
  };
}

/**
 * Passport hub hero: photo, heading with the flag, and the mobility counters.
 *
 * The counters are a fixed block of six statuses beside the score, so the
 * seventh tile can never be stranded on its own row with an empty band
 * underneath. Six tiles lay out as 2x3, 3x2 or 6x1 depending on the viewport.
 */
export function PassportHubHero({
  locale,
  passportCode,
  passportName,
  heading,
  subheading,
  imageAlt,
  mobilityScore,
  mobilityScoreLabel,
  scoreDefinition,
  dataAsOf,
  dataAsOfLabel,
  excludedNote,
  statusCounts,
  statusLabels,
  breadcrumbLabels,
}: PassportHubHeroProps) {
  return (
    <section className="relative isolate overflow-hidden">
      <Image
        src={PASSPORT_HUB_HERO_IMAGE}
        alt={imageAlt}
        fill
        priority
        sizes="100vw"
        className="-z-10 object-cover object-[center_45%]"
      />
      <div
        aria-hidden="true"
        className="absolute inset-0 -z-10 bg-gradient-to-t from-slate-950/95 via-slate-950/70 to-slate-900/35"
      />

      <div className="container mx-auto px-4 pt-6">
        <nav aria-label="breadcrumb">
          <ol className="flex flex-wrap items-center gap-1.5 text-sm text-white/70 sm:gap-2.5">
            <li>
              <Link
                href={`/${locale}`}
                className="underline-offset-4 hover:text-white hover:underline"
              >
                {breadcrumbLabels.home}
              </Link>
            </li>
            <li aria-hidden="true">/</li>
            <li>
              <Link
                href={`/${locale}/d`}
                className="underline-offset-4 hover:text-white hover:underline"
              >
                {breadcrumbLabels.destinations}
              </Link>
            </li>
            <li aria-hidden="true">/</li>
            <li>
              <Link
                href={`/${locale}/passport`}
                className="underline-offset-4 hover:text-white hover:underline"
              >
                {breadcrumbLabels.passports}
              </Link>
            </li>
            <li aria-hidden="true">/</li>
            <li aria-current="page" className="font-medium text-white">
              {passportName}
            </li>
          </ol>
        </nav>
      </div>

      <div className="container mx-auto px-4 pt-10 pb-12">
        <div className="flex items-start gap-3 sm:gap-4">
          <CountryFlag
            code={passportCode}
            height={28}
            className="mt-1.5 sm:mt-2 sm:h-8"
          />
          <h1 className="max-w-4xl text-3xl font-bold text-white drop-shadow-sm sm:text-4xl lg:text-5xl">
            {heading}
          </h1>
        </div>

        <p className="mt-4 max-w-3xl text-lg text-white/85">{subheading}</p>

        <div className="mt-8 flex flex-col gap-4 lg:flex-row lg:items-stretch">
          <div
            data-testid="passport-hub-mobility-score"
            className="rounded-xl bg-white/10 px-5 py-4 ring-1 ring-white/15 backdrop-blur-sm lg:w-56"
          >
            <div className="text-xs text-white/75">{mobilityScoreLabel}</div>
            <div className="mt-1 text-4xl font-bold text-white">
              {mobilityScore}
            </div>
            {/* The number carries its definition and its date. Without them a
                visitor cannot tell what it counts or how old it is, and every
                comparison with another index becomes a guess. */}
            <p
              data-testid="passport-hub-score-definition"
              className="mt-2 text-xs leading-relaxed text-white/70"
            >
              {scoreDefinition}
            </p>
            {dataAsOf && (
              <p
                data-testid="passport-hub-score-as-of"
                className="mt-1 text-xs text-white/60"
              >
                {dataAsOfLabel}
              </p>
            )}
            {excludedNote && (
              <p
                data-testid="passport-hub-score-excluded"
                className="mt-1 text-xs text-white/60"
              >
                {excludedNote}
              </p>
            )}
          </div>

          <div className="grid flex-1 grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            {HUB_STATUS_ORDER.map(status => (
              <div
                key={status}
                data-testid={`passport-hub-count-${status}`}
                className="rounded-lg bg-white/10 px-3 py-3 ring-1 ring-white/10 backdrop-blur-sm"
              >
                <div className="text-xs text-white/75">
                  {statusLabels[status]}
                </div>
                <div className="mt-1 text-2xl font-bold text-white">
                  {statusCounts[status]}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
