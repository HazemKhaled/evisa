import { type Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { getTranslation } from "@/app/i18n";
import { languages } from "@/app/i18n/settings";
import { MultipleJsonLd } from "@/components/json-ld";
import {
  PassportHubClient,
  type PassportHubTranslations,
} from "@/components/passports/passport-hub-client";
import { PassportHubHero } from "@/components/passports/passport-hub-hero";
import { provenanceLabels } from "@/components/system/source-badge";
import { env } from "@/lib/consts";
import {
  generateBreadcrumbData,
  generateBreadcrumbListJsonLd,
  generateCollectionPageJsonLd,
  generateFAQJsonLd,
} from "@/lib/json-ld";
import { buildDocumentTitle } from "@/lib/seo-metadata";
import { getDestinationsListWithMetadata } from "@/lib/services/country-service";
import {
  getPassportIndex,
  getPassportMobility,
  type PassportDestinationStatus,
} from "@/lib/services/visa-service";
import { HIGH_PRIORITY_PASSPORTS } from "@/lib/sitemap/build-destination-sitemap";
import { generateAlternatesMetadata } from "@/lib/utils";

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
      iso: passportCode,
    }))
  );
}

export async function generateMetadata({
  params,
}: PassportHubPageProps): Promise<Metadata> {
  const { locale, iso } = await params;
  const passportCode = normalizeAndValidateIso2(iso);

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

  const canonicalPath = `passport/${passportCode}`;
  const alternates = generateAlternatesMetadata(
    env.baseUrl,
    canonicalPath,
    locale
  );

  const currentYear = new Date().getFullYear();
  const { t: tCommon } = await getTranslation(locale, "common");
  const title = buildDocumentTitle(
    t("passportHubPage.meta.title", {
      passport: mobility.passportName,
    }),
    tCommon("site.name")
  );
  const description = t("passportHubPage.meta.description", {
    passport: mobility.passportName,
    year: currentYear,
    score: mobility.mobilityScore,
    total: mobility.sourcedDestinationCount,
  });

  return {
    title: { absolute: title },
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
  const { locale, iso } = await params;

  const passportCode = normalizeAndValidateIso2(iso);

  if (!passportCode) {
    notFound();
  }

  const [mobility, { t }, { t: tNav }, { t: tCommon }] = await Promise.all([
    getPassportMobility(passportCode, locale),
    getTranslation(locale, "destination-page"),
    getTranslation(locale, "navigation"),
    getTranslation(locale, "common"),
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
    sourceLabels: provenanceLabels(tCommon),
  };

  // Structured data: BreadcrumbList, CollectionPage (ItemList of
  // destinations), FAQPage. The breadcrumb mirrors the visible one, so the
  // hub is reachable from the destination catalog in the markup as well.
  const breadcrumbJsonLd = generateBreadcrumbListJsonLd(
    generateBreadcrumbData([
      { name: tNav("breadcrumb.home"), url: `${env.baseUrl}/${locale}` },
      {
        name: tNav("breadcrumb.destinations"),
        url: `${env.baseUrl}/${locale}/d`,
      },
      {
        name: tNav("breadcrumb.passports"),
        url: `${env.baseUrl}/${locale}/passport`,
      },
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
      total: mobility.sourcedDestinationCount,
    }),
    url: pageUrl,
    // Only destinations with a sourced record have a page to point at; a pair
    // we hold no row for answers 404, so it must not be advertised in the
    // ItemList either.
    items: mobility.destinations
      .filter(destination => destination.eligibilityStatus !== "unknown")
      .map(destination => ({
        name: `${destination.destinationName} — ${statusLabels[destination.eligibilityStatus]}`,
        url: `${env.baseUrl}/${locale}/d/${destination.destinationCode}/p/${passportCode}`,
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
        total: mobility.sourcedDestinationCount,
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

  // Cross-links between hubs: the passports with the widest coverage, so the
  // hub pages are reachable from each other and not only from the index. The
  // index itself is cached for a day, so this costs one cached read.
  const relatedPassports = (await getPassportIndex(locale))
    .filter(passport => passport.passportCode !== passportCode)
    .sort((a, b) => b.destinationCount - a.destinationCount)
    .slice(0, 8);

  return (
    <main id="main-content" className="min-h-screen">
      <MultipleJsonLd data={[breadcrumbJsonLd, collectionJsonLd, faqJsonLd]} />

      <PassportHubHero
        locale={locale}
        passportCode={passportCode}
        passportName={mobility.passportName}
        heading={t("passportHubPage.hero.heading", {
          passport: mobility.passportName,
          year: currentYear,
        })}
        subheading={t("passportHubPage.hero.subheading", {
          passport: mobility.passportName,
          total: mobility.sourcedDestinationCount,
        })}
        imageAlt={t("passportHubPage.hero.imageAlt", {
          passport: mobility.passportName,
        })}
        mobilityScore={mobility.mobilityScore}
        mobilityScoreLabel={t("passportHubPage.hero.mobilityScoreLabel")}
        dataAsOf={mobility.dataAsOf}
        dataAsOfLabel={t("passportHubPage.hero.dataAsOf", {
          date: mobility.dataAsOf ?? "",
        })}
        excludedNote={
          mobility.unsourcedDestinationCount > 0
            ? t("passportHubPage.hero.excludedNote", {
                count: mobility.unsourcedDestinationCount,
              })
            : undefined
        }
        statusCounts={mobility.statusCounts}
        statusLabels={statusLabels}
        breadcrumbLabels={{
          home: tNav("breadcrumb.home"),
          destinations: tNav("breadcrumb.destinations"),
          passports: tNav("breadcrumb.passports"),
        }}
      />

      {/* What the score counts, out of the hero card and in the page body: it
          explains the number without competing with it. */}
      <div className="container mx-auto px-4 pt-5">
        <p className="text-muted-foreground text-xs leading-relaxed">
          {t("passportHubPage.hero.scoreDefinition")}
        </p>
      </div>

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
                total: mobility.sourcedDestinationCount,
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

      {/* Other passports */}
      {relatedPassports.length > 0 && (
        <section className="container mx-auto max-w-4xl px-4 pb-16">
          <h2 className="mb-4 text-2xl font-bold">
            {t("passportHubPage.related.title")}
          </h2>
          <ul className="flex flex-wrap gap-2">
            {relatedPassports.map(passport => (
              <li key={passport.passportCode}>
                <Link
                  href={`/${locale}/passport/${passport.passportCode}`}
                  className="hover:border-primary/50 inline-flex rounded-full border px-4 py-2 text-sm font-medium transition-colors"
                >
                  {passport.passportName}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </main>
  );
}
