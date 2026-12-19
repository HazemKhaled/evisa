import { type Metadata } from "next";
import { notFound } from "next/navigation";

import { getTranslation } from "@/app/i18n";
import { languages } from "@/app/i18n/settings";
import { MultipleJsonLd } from "@/components/json-ld";
import {
  PassportHubClient,
  type PassportHubTranslations,
} from "@/components/passports/passport-hub-client";
import { PageBreadcrumb } from "@/components/ui/page-breadcrumb";
import { env } from "@/lib/consts";
import {
  generateBreadcrumbData,
  generateBreadcrumbListJsonLd,
  generateCollectionPageJsonLd,
  generateFAQJsonLd,
} from "@/lib/json-ld";
import { getDestinationsListWithMetadata } from "@/lib/services/country-service";
import {
  type PassportDestinationStatus,
  getPassportMobility,
} from "@/lib/services/visa-service";
import { HIGH_PRIORITY_PASSPORTS } from "@/lib/sitemap/build-destination-sitemap";
import { generateAlternatesMetadata } from "@/lib/utils";
import { getCountryFlagEmoji } from "@/lib/utils/visa-type-utils";

export const revalidate = 86400; // Revalidate every 24 hours

interface PassportHubPageProps {
  params: Promise<{
    locale: string;
    iso: string;
  }>;
}

const STATUS_META_KEY_MAP: Record<PassportDestinationStatus, string> = {
  visa_free: "meta.visaFreeStatus",
  on_arrival: "meta.visaOnArrivalStatus",
  eta: "meta.etaStatus",
  required: "meta.visaRequiredStatus",
  not_allowed: "meta.notAllowedStatus",
  unknown: "meta.unknownStatus",
};

const STATUS_ORDER: PassportDestinationStatus[] = [
  "visa_free",
  "on_arrival",
  "eta",
  "required",
  "unknown",
  "not_allowed",
];

function normalizeAndValidateIso2(code: string): string | null {
  if (!code || typeof code !== "string") return null;
  const upper = code.trim().toUpperCase();
  return /^[A-Z]{2}$/.test(upper) ? upper : null;
}

export async function generateStaticParams(): Promise<
  {
    locale: string;
    iso: string;
  }[]
> {
  // Sentinel: when the database is unreachable at build time (CI, preview
  // builds without DATABASE_URL), skip prerendering so the route falls back
  // to dynamic rendering — the same graceful pattern the P1-1
  // destination-passport pages use.
  const destinations = await getDestinationsListWithMetadata("en", 1).catch(
    () => []
  );

  if (destinations.length === 0) {
    return [];
  }

  return languages.flatMap(locale =>
    HIGH_PRIORITY_PASSPORTS.map(passportCode => ({
      locale,
      passport: passportCode,
    }))
  );
}

export async function generateMetadata({
  params,
}: PassportHubPageProps): Promise<Metadata> {
  const { locale, passport } = await params;
  const passportCode = normalizeAndValidateIso2(passport);

  const { t } = await getTranslation(locale, "destination-page");

  if (!passportCode) {
    return {
      title: t("passportHubPage.meta.notFound"),
    };
  }

  const mobility = await getPassportMobility(passportCode, locale);

  if (!mobility) {
    return {
      title: t("passportHubPage.meta.notFound"),
    };
  }

  const canonicalPath = `p/${passportCode}`;
  const alternates = generateAlternatesMetadata(
    env.baseUrl,
    canonicalPath,
    locale
  );

  const currentYear = new Date().getFullYear();
  const title = t("passportHubPage.meta.title", {
    passport: mobility.passportName,
    year: currentYear,
  });
  const description = t("passportHubPage.meta.description", {
    passport: mobility.passportName,
    year: currentYear,
    score: mobility.mobilityScore,
    total: mobility.destinations.length,
  });

  return {
    title,
    description,
    alternates,
    openGraph: {
      title,
      description,
      url: alternates.canonical,
      type: "website",
    },
    twitter: {
      card: "summary",
      title,
      description,
    },
  };
}

export default async function PassportHubPage({
  params,
}: PassportHubPageProps) {
  const { locale, passport } = await params;

  const passportCode = normalizeAndValidateIso2(passport);

  if (!passportCode) {
    notFound();
  }

  const [mobility, { t }, { t: tNav }] = await Promise.all([
    getPassportMobility(passportCode, locale),
    getTranslation(locale, "destination-page"),
    getTranslation(locale, "navigation"),
  ]);

  if (!mobility) {
    notFound();
  }

  const currentYear = new Date().getFullYear();
  const pageUrl = `${env.baseUrl}/${locale}/passport/${passportCode}`;

  const statusLabels = Object.fromEntries(
    STATUS_ORDER.map(status => [status, t(STATUS_META_KEY_MAP[status])])
  ) as Record<PassportDestinationStatus, string>;

  const translations: PassportHubTranslations = {
    statusLabels,
    tabs: {
      all: t("passportHubPage.tabs.all"),
      visaFree: t("passportHubPage.tabs.visaFree"),
      onArrival: t("passportHubPage.tabs.onArrival"),
      eta: t("passportHubPage.tabs.eta"),
      required: t("passportHubPage.tabs.required"),
      notAllowed: t("passportHubPage.tabs.notAllowed"),
      unknown: t("passportHubPage.tabs.unknown"),
    },
    regions: {
      label: t("passportHubPage.regions.label"),
      all: t("passportHubPage.regions.all"),
      africa: t("passportHubPage.regions.africa"),
      asia: t("passportHubPage.regions.asia"),
      europe: t("passportHubPage.regions.europe"),
      north_america: t("passportHubPage.regions.north_america"),
      south_america: t("passportHubPage.regions.south_america"),
      oceania: t("passportHubPage.regions.oceania"),
      antarctica: t("passportHubPage.regions.antarctica"),
    },
    resultsTemplate: t("passportHubPage.list.resultsTemplate"),
    empty: t("passportHubPage.list.empty"),
    maxStayLabel: t("passportHubPage.card.maxStayLabel"),
    daysTemplate: t("passportHubPage.card.daysTemplate"),
    viewDetails: t("passportHubPage.card.viewDetails"),
  };

  // Structured data: BreadcrumbList, CollectionPage (ItemList of
  // destinations), FAQPage
  const breadcrumbJsonLd = generateBreadcrumbListJsonLd(
    generateBreadcrumbData([
      { name: tNav("breadcrumb.home"), url: `${env.baseUrl}/${locale}` },
      {
        name: mobility.passportName,
        url: pageUrl,
      },
    ])
  );

  const collectionJsonLd = generateCollectionPageJsonLd({
    name: t("passportHubPage.hero.heading", {
      passport: mobility.passportName,
      year: currentYear,
    }),
    description: t("passportHubPage.meta.description", {
      passport: mobility.passportName,
      year: currentYear,
      score: mobility.mobilityScore,
      total: mobility.destinations.length,
    }),
    url: pageUrl,
    items: mobility.destinations.map(destination => ({
      name: `${destination.destinationName} — ${statusLabels[destination.eligibilityStatus]}`,
      url: `${env.baseUrl}/${locale}/d/${destination.destinationCode}/passport/${passportCode}`,
    })),
  });

  const faqJsonLd = generateFAQJsonLd([
    {
      question: t("passportHubPage.faq.mobilityQuestion", {
        passport: mobility.passportName,
      }),
      answer: t("passportHubPage.faq.mobilityAnswer", {
        passport: mobility.passportName,
        score: mobility.mobilityScore,
        total: mobility.destinations.length,
      }),
    },
    {
      question: t("passportHubPage.faq.visaFreeQuestion", {
        passport: mobility.passportName,
      }),
      answer: t("passportHubPage.faq.visaFreeAnswer", {
        passport: mobility.passportName,
        visaFree: mobility.statusCounts.visa_free,
        onArrival: mobility.statusCounts.on_arrival,
        eta: mobility.statusCounts.eta,
      }),
    },
    {
      question: t("passportHubPage.faq.updatesQuestion"),
      answer: t("passportHubPage.faq.updatesAnswer"),
    },
  ]);

  return (
    <>
      <MultipleJsonLd data={[breadcrumbJsonLd, collectionJsonLd, faqJsonLd]} />

      {/* Hero with live Mobility Score */}
      <section className="bg-primary text-primary-foreground">
        <div className="container mx-auto px-4 py-16">
          <PageBreadcrumb
            items={[
              {
                label: tNav("breadcrumb.home"),
                href: `/${locale}`,
              },
              {
                label: mobility.passportName,
              },
            ]}
          />

          <div className="flex flex-wrap items-center gap-3">
            <span
              className="text-5xl"
              role="img"
              aria-label={mobility.passportName}
            >
              {getCountryFlagEmoji(passportCode)}
            </span>
            <h1 className="text-3xl font-bold sm:text-4xl">
              {t("passportHubPage.hero.heading", {
                passport: mobility.passportName,
                year: currentYear,
              })}
            </h1>
          </div>

          <p
            data-testid="passport-hub-subheading"
            className="mt-4 mb-8 max-w-3xl text-lg text-white/90"
          >
            {t("passportHubPage.hero.subheading", {
              passport: mobility.passportName,
              total: mobility.destinations.length,
            })}
          </p>

          {/* Mobility Score + status breakdown counters */}
          <div className="mb-8 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
            <div
              data-testid="passport-hub-mobility-score"
              className="rounded-lg bg-white/10 p-4 backdrop-blur-sm"
            >
              <div className="text-xs text-white/75">
                {t("passportHubPage.hero.mobilityScoreLabel")}
              </div>
              <div className="mt-1 text-2xl font-bold">
                {mobility.mobilityScore}
              </div>
            </div>

            {STATUS_ORDER.map(status => (
              <div
                key={status}
                data-testid={`passport-hub-count-${status}`}
                className="rounded-lg bg-white/10 p-4 backdrop-blur-sm"
              >
                <div className="text-xs text-white/75">
                  {statusLabels[status]}
                </div>
                <div className="mt-1 text-2xl font-bold">
                  {mobility.statusCounts[status]}
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Filterable destination lists */}
      <section className="container mx-auto px-4 py-12">
        <h2 className="mb-6 text-3xl font-bold">
          {t("passportHubPage.list.title", {
            passport: mobility.passportName,
          })}
        </h2>
        <PassportHubClient
          locale={locale}
          passportCode={passportCode}
          destinations={mobility.destinations}
          translations={translations}
        />
      </section>

      {/* FAQ Section */}
      <section className="container mx-auto max-w-4xl px-4 py-12">
        <h2 className="mb-6 text-2xl font-bold">
          {t("passportHubPage.faq.title")}
        </h2>
        <div className="space-y-6">
          {[
            {
              question: t("passportHubPage.faq.mobilityQuestion", {
                passport: mobility.passportName,
              }),
              answer: t("passportHubPage.faq.mobilityAnswer", {
                passport: mobility.passportName,
                score: mobility.mobilityScore,
                total: mobility.destinations.length,
              }),
            },
            {
              question: t("passportHubPage.faq.visaFreeQuestion", {
                passport: mobility.passportName,
              }),
              answer: t("passportHubPage.faq.visaFreeAnswer", {
                passport: mobility.passportName,
                visaFree: mobility.statusCounts.visa_free,
                onArrival: mobility.statusCounts.on_arrival,
                eta: mobility.statusCounts.eta,
              }),
            },
            {
              question: t("passportHubPage.faq.updatesQuestion"),
              answer: t("passportHubPage.faq.updatesAnswer"),
            },
          ].map(faq => (
            <div key={faq.question}>
              <h3 className="mb-2 text-lg font-semibold">{faq.question}</h3>
              <p className="text-muted-foreground">{faq.answer}</p>
            </div>
          ))}
        </div>
      </section>
    </>
  );
}
