import { Badge, Button } from "@repo/ui";
import { cn } from "@repo/utils";
import { ExternalLink } from "lucide-react";
import { type Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { getTranslation } from "@/app/i18n";
import { languages } from "@/app/i18n/settings";
import { PassportSync } from "@/components/destinations/passport-sync";
import { RequiredDocuments } from "@/components/destinations/required-documents";
import { VisaOptionsGrid } from "@/components/destinations/visa-options-grid";
import { MultipleJsonLd } from "@/components/json-ld";
import { PassportHubLink } from "@/components/passports/passport-hub-link";
import {
  provenanceLabels,
  SourceBadge,
} from "@/components/system/source-badge";
import { PageBreadcrumb } from "@/components/ui/page-breadcrumb";
import { env } from "@/lib/consts";
import {
  generateBreadcrumbData,
  generateBreadcrumbListJsonLd,
  generateFAQJsonLd,
  generateGovernmentServiceJsonLd,
} from "@/lib/json-ld";
import {
  getDestinationDetails,
  getDestinationsListWithMetadata,
  validateCountryCode,
  type VisaTypeInfo,
} from "@/lib/services/country-service";
import {
  checkVisaEligibility,
  type EligibilityStatus,
  getAffiliateCtaUrl,
  getVisaRequirements,
} from "@/lib/services/visa-service";
import { HIGH_PRIORITY_PASSPORTS } from "@/lib/sitemap/build-destination-sitemap";
import { assertSupportedLocale } from "@/lib/system/locale-guard";
import { resolveProvenance, type SourceKind } from "@/lib/system/provenance";
import { generateAlternatesMetadata, getTextDirection } from "@/lib/utils";
import { stayAppliesTo } from "@/lib/utils/visa-display";
import { getCountryFlagEmoji } from "@/lib/utils/visa-type-utils";
import { getVisaFeeDisplayState } from "@/lib/utils/visa-verification";

// Pair pages are the bulk of this site's work: over 24h they served 164,060
// requests (89% of all requests) and 14,137 CPU-seconds (73% of all CPU).
// About 82,000 distinct pair URLs are walked per day at roughly two requests
// each, so a 1-day TTL had already expired before the next visit and nearly
// every request was a cold render. 30 days covers that walk many times over.
export const revalidate = 2592000; // Revalidate every 30 days

interface PassportDestinationPageProps {
  params: Promise<{
    locale: string;
    destination: string;
    passport: string;
  }>;
}

const STATUS_BADGE_STYLES: Record<EligibilityStatus, string> = {
  visa_free: "border-green-300 bg-green-100 text-green-800",
  on_arrival: "border-blue-300 bg-blue-100 text-blue-800",
  eta: "border-amber-300 bg-amber-100 text-amber-800",
  required: "border-orange-300 bg-orange-100 text-orange-800",
  not_allowed: "border-red-300 bg-red-100 text-red-800",
};

const DIRECT_ANSWER_KEY_MAP: Record<EligibilityStatus, string> = {
  visa_free: "passportDestinationPage.hero.directAnswerVisaFree",
  on_arrival: "passportDestinationPage.hero.directAnswerOnArrival",
  eta: "passportDestinationPage.hero.directAnswerEta",
  required: "passportDestinationPage.hero.directAnswerRequired",
  not_allowed: "passportDestinationPage.hero.directAnswerNotAllowed",
};

const STATUS_META_KEY_MAP: Record<EligibilityStatus, string> = {
  visa_free: "meta.visaFreeStatus",
  on_arrival: "meta.visaOnArrivalStatus",
  eta: "meta.etaStatus",
  required: "meta.visaRequiredStatus",
  not_allowed: "meta.notAllowedStatus",
};

function normalizeAndValidateIso2(code: string): string | null {
  if (!code || typeof code !== "string") return null;
  return validateCountryCode(code.trim().toUpperCase());
}

export async function generateStaticParams(): Promise<
  {
    locale: string;
    destination: string;
    passport: string;
  }[]
> {
  const popularDestinations = await getDestinationsListWithMetadata(
    "en",
    5,
    "popular"
  ).catch(() => []);

  const topPassports = HIGH_PRIORITY_PASSPORTS.slice(0, 5);

  return languages.flatMap(locale =>
    popularDestinations.flatMap(destination => {
      const destCode = destination.code;
      return topPassports
        .filter(passportCode => passportCode !== destCode)
        .map(passportCode => ({
          locale,
          destination: destCode,
          passport: passportCode,
        }));
    })
  );
}

export async function generateMetadata({
  params,
}: PassportDestinationPageProps): Promise<Metadata> {
  const { locale, destination, passport } = await params;
  const destinationCode = normalizeAndValidateIso2(destination);
  const passportCode = normalizeAndValidateIso2(passport);

  const { t } = await getTranslation(locale, "destination-page");

  if (!destinationCode || !passportCode) {
    return {
      title: t("passportDestinationPage.meta.notFound"),
    };
  }

  const [destinationData, eligibilityInfo] = await Promise.all([
    getDestinationDetails(destinationCode, locale, passportCode, true),
    checkVisaEligibility(passportCode, destinationCode, locale, true),
  ]);

  if (!destinationData || !eligibilityInfo) {
    return {
      title: t("passportDestinationPage.meta.notFound"),
    };
  }

  const canonicalPath = `d/${destinationCode}/p/${passportCode}`;
  const alternates = generateAlternatesMetadata(
    env.baseUrl,
    canonicalPath,
    locale
  );

  // A page must not assert a status it cannot source at all. Hazem's rule:
  // with nothing behind the row the page is not published, and the sitemap
  // does not list it either (see getSourcedEligibilityPairs). A row resting on
  // aggregated datasets is published, and its badge says what it is.
  if (!hasAnySource(eligibilityInfo)) {
    notFound();
  }

  const currentYear = new Date().getFullYear();
  const statusLabel = t(
    STATUS_META_KEY_MAP[eligibilityInfo.eligibilityStatus] ||
      "meta.visaRequiredStatus"
  );

  const title = t("passportDestinationPage.meta.title", {
    passport: eligibilityInfo.passportName,
    destination: destinationData.localizedName,
    year: currentYear,
    status: statusLabel,
  });

  const description = t("passportDestinationPage.meta.description", {
    passport: eligibilityInfo.passportName,
    destination: destinationData.localizedName,
    year: currentYear,
    status: statusLabel,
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
      images: destinationData.heroImage
        ? [
            {
              url: destinationData.heroImage,
              width: 1200,
              height: 630,
              alt: title,
            },
          ]
        : undefined,
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
    },
  };
}

/**
 * Whether the row behind a pair holds anything at all. Aggregated datasets
 * count: the badge labels them as compiled, and the page stays published.
 */
function hasAnySource(info: {
  sourceKind?: string | null;
  sourceUrls?: string[] | null;
}): boolean {
  return (info.sourceUrls?.length ?? 0) > 0 || Boolean(info.sourceKind);
}

export default async function PassportDestinationPage({
  params,
}: PassportDestinationPageProps) {
  const { locale, destination, passport } = await params;

  // Reject a first segment that is not a shipped locale before any data read.
  assertSupportedLocale(locale);

  const destinationCode = normalizeAndValidateIso2(destination);
  const passportCode = normalizeAndValidateIso2(passport);

  if (!destinationCode || !passportCode) {
    notFound();
  }

  // The readers below take the pair's own cache entries. `unstable_cache`
  // lowers a render's revalidate to the lowest entry it reads, so reading the
  // shared one-day entries would cap this page at a day whatever its own
  // `revalidate` says. The pair-keyed entries hold for 30 days and no other
  // page reads them.
  const [
    destinationData,
    eligibilityInfo,
    visaRequirements,
    { t },
    { t: tNav },
    { t: tJsonLd },
    { t: tCommon },
  ] = await Promise.all([
    getDestinationDetails(destinationCode, locale, passportCode, true),
    checkVisaEligibility(passportCode, destinationCode, locale, true),
    getVisaRequirements(destinationCode, locale, passportCode),
    getTranslation(locale, "destination-page"),
    getTranslation(locale, "navigation"),
    getTranslation(locale, "jsonld"),
    getTranslation(locale, "common"),
  ]);

  if (!destinationData || !eligibilityInfo) {
    notFound();
  }

  // Same rule the sitemap applies: a URL we do not list is a URL we do not
  // serve.
  if (!hasAnySource(eligibilityInfo)) {
    notFound();
  }

  const currentYear = new Date().getFullYear();
  const pageUrl = `${env.baseUrl}/${locale}/d/${destinationCode}/p/${passportCode}`;

  const statusLabel = t(
    STATUS_META_KEY_MAP[eligibilityInfo.eligibilityStatus] ||
      "meta.visaRequiredStatus"
  );

  const directAnswerKey =
    DIRECT_ANSWER_KEY_MAP[eligibilityInfo.eligibilityStatus] ||
    DIRECT_ANSWER_KEY_MAP.required;
  const directAnswerText = t(directAnswerKey, {
    passport: eligibilityInfo.passportName,
    destination: destinationData.localizedName,
    year: currentYear,
  });

  const matchingVisaTypes =
    eligibilityInfo.visaTypes && eligibilityInfo.visaTypes.length > 0
      ? eligibilityInfo.visaTypes
      : destinationData.visaTypes;

  const processingRange = visaRequirements?.processingTimeRange;
  const destinationFeeRange = visaRequirements?.feeRange;

  // The pair's own visa type when the eligibility path returned one. Without
  // it there is no per-passport fee or processing time, and the destination-wide
  // ranges below are the only numbers we can honestly stand behind.
  const eligibilityVisaType = eligibilityInfo.visaTypes?.[0];

  // Nothing below falls back to a literal. A number we do not hold stays null
  // and its tile is not rendered: "30 days" and "free" used to be invented
  // here for pairs with no sourced record, which put them on pages that also
  // said we had no visa information.
  const processingSummary = (() => {
    const own = eligibilityVisaType?.processingTime;
    if (typeof own === "number" && own > 0) {
      return `${own} ${t("visaCard.days")}`;
    }
    if (processingRange && processingRange.max > 0) {
      return processingRange.min === processingRange.max
        ? `${processingRange.min} ${t("visaCard.days")}`
        : `${processingRange.min}-${processingRange.max} ${t("visaCard.days")}`;
    }
    return null;
  })();

  const feeSummary = (() => {
    if (eligibilityInfo.eligibilityStatus === "visa_free") {
      return t("visaCard.free");
    }
    if (destinationFeeRange && destinationFeeRange.max > 0) {
      return destinationFeeRange.min === destinationFeeRange.max
        ? `${destinationFeeRange.min} ${destinationFeeRange.currency}`
        : `${destinationFeeRange.min}-${destinationFeeRange.max} ${destinationFeeRange.currency}`;
    }
    if (eligibilityVisaType) {
      const state = getVisaFeeDisplayState(eligibilityVisaType);
      if (state.kind === "free") return t("visaCard.free");
      if (state.kind === "amount") return `${state.fee} ${state.currency}`;
    }
    return null;
  })();

  // Required documents read documents/requirements only, so a pair without a
  // visa type gets an empty one rather than a fabricated duration or fee.
  const primaryVisaType: VisaTypeInfo = eligibilityVisaType ??
    matchingVisaTypes[0] ?? {
      id: 0,
      type: eligibilityInfo.eligibilityStatus,
      name: statusLabel,
      duration: null,
      fee: null,
      currency: "USD",
      processingTime: null,
      maxStay: null,
      requiresInterview: false,
      isMultiEntry: false,
      documents: null,
      requirements: null,
      isFree: false,
    };

  // Permitted-stay limit: on the eligibility path prefer the matching visa
  // type's maxStay (null = unknown) over duration, which is a validity period,
  // not a permitted stay. The destination-type branch has no maxStay field, so
  // it keeps the existing duration fallback.
  const maxStayDays = eligibilityVisaType
    ? (eligibilityVisaType.maxStay ?? eligibilityInfo.maxStayDays ?? undefined)
    : (eligibilityInfo.maxStayDays ??
      matchingVisaTypes[0]?.duration ??
      undefined);

  // A stay length answers "how long may I stay", which only a status that admits a
  // visitor can raise. A required row keeps whatever number it was given, but nothing
  // reads it out: printing it beside "Visa required" reads as a granted stay.
  const permittedStayDays = stayAppliesTo(eligibilityInfo.eligibilityStatus)
    ? maxStayDays
    : undefined;

  const primaryAffiliateUrl = getAffiliateCtaUrl({
    destinationCode,
    passportCode,
    eligibilityStatus: eligibilityInfo.eligibilityStatus,
    visaType: matchingVisaTypes[0]?.name,
    requiresInterview: matchingVisaTypes[0]?.requiresInterview,
    locale,
  });

  const primaryCtaLabel =
    eligibilityInfo.eligibilityStatus === "visa_free"
      ? t("passportDestinationPage.hero.tripReadyCta")
      : t("passportDestinationPage.hero.applyNowCta");

  // Structured data: BreadcrumbList, GovernmentService, FAQPage
  const breadcrumbJsonLd = generateBreadcrumbListJsonLd(
    generateBreadcrumbData([
      { name: tNav("breadcrumb.home"), url: `${env.baseUrl}/${locale}` },
      {
        name: tNav("breadcrumb.destinations"),
        url: `${env.baseUrl}/${locale}/d`,
      },
      {
        name: destinationData.localizedName,
        url: `${env.baseUrl}/${locale}/d/${destinationCode}`,
      },
      {
        name: eligibilityInfo.passportName,
        url: pageUrl,
      },
    ])
  );

  const governmentServiceJsonLd = generateGovernmentServiceJsonLd({
    name: t("passportDestinationPage.hero.heading", {
      passport: eligibilityInfo.passportName,
      destination: destinationData.localizedName,
      year: currentYear,
    }),
    description: directAnswerText,
    url: pageUrl,
    serviceType: tJsonLd("service.name", {
      defaultValue: "Visa Application Services",
    }),
    destinationName: destinationData.localizedName,
    destinationCode,
    passportName: eligibilityInfo.passportName,
    passportCode,
    eligibilityStatus: eligibilityInfo.eligibilityStatus,
    maxStayDays: permittedStayDays,
    processingTimeRange: visaRequirements?.processingTimeRange,
    feeRange: visaRequirements?.feeRange,
    providerName: tJsonLd("organization.name", {
      defaultValue: "GetTravelVisa.com",
    }),
    providerUrl: env.baseUrl,
  });

  const faqItems = [
    {
      question: t("passportDestinationPage.faq.needVisaQuestion", {
        passport: eligibilityInfo.passportName,
        destination: destinationData.localizedName,
      }),
      answer: directAnswerText,
    },
    {
      question: t("passportDestinationPage.faq.maxStayQuestion", {
        passport: eligibilityInfo.passportName,
        destination: destinationData.localizedName,
      }),
      answer: permittedStayDays
        ? t("passportDestinationPage.faq.maxStayAnswer", {
            passport: eligibilityInfo.passportName,
            destination: destinationData.localizedName,
            days: permittedStayDays,
          })
        : t("passportDestinationPage.faq.maxStayFallbackAnswer", {
            passport: eligibilityInfo.passportName,
            destination: destinationData.localizedName,
          }),
    },
    // The cost answer needs a fee we hold. Without one we leave the question
    // out instead of answering it with a default.
    ...(feeSummary
      ? [
          {
            question: t("passportDestinationPage.faq.costQuestion", {
              passport: eligibilityInfo.passportName,
              destination: destinationData.localizedName,
            }),
            answer:
              eligibilityInfo.eligibilityStatus === "visa_free"
                ? t("passportDestinationPage.faq.costVisaFreeAnswer", {
                    passport: eligibilityInfo.passportName,
                    destination: destinationData.localizedName,
                  })
                : t("passportDestinationPage.faq.costRangeAnswer", {
                    destination: destinationData.localizedName,
                    feeSummary,
                  }),
          },
        ]
      : []),
  ];

  const faqJsonLd = generateFAQJsonLd(faqItems);
  const direction = getTextDirection(locale);
  const requiredDocumentsNode = await RequiredDocuments({
    visaType: primaryVisaType,
    compact: false,
    locale,
    destinationCode,
    passportCode,
  });

  return (
    <>
      <PassportSync passportCode={passportCode} />
      <MultipleJsonLd
        data={[breadcrumbJsonLd, governmentServiceJsonLd, faqJsonLd]}
      />

      <main id="main-content" dir={direction} className="min-h-screen">
        {/* Breadcrumb Navigation */}
        <PageBreadcrumb
          items={[
            { label: tNav("breadcrumb.home"), href: `/${locale}` },
            { label: tNav("breadcrumb.destinations"), href: `/${locale}/d` },
            {
              label: destinationData.localizedName,
              href: `/${locale}/d/${destinationCode}`,
            },
            { label: eligibilityInfo.passportName, isCurrentPage: true },
          ]}
          className="container mx-auto px-4 py-4"
        />

        {/* Hero Section with Direct Answer & Eligibility Summary */}
        <section className="bg-gradient-to-br from-blue-900 via-indigo-900 to-slate-900 py-12 text-white">
          <div className="container mx-auto px-4">
            <div className="max-w-4xl">
              {/* Flags & Status Badge */}
              <div className="mb-4 flex flex-wrap items-center gap-3">
                <span
                  className="inline-flex items-center gap-2 rounded-full bg-white/10 px-4 py-1.5 text-sm font-medium backdrop-blur-sm"
                  aria-hidden="true"
                >
                  <span>{getCountryFlagEmoji(passportCode)}</span>
                  <span>{passportCode}</span>
                  <span className="rtl:rotate-180">→</span>
                  <span>{getCountryFlagEmoji(destinationCode)}</span>
                  <span>{destinationCode}</span>
                </span>

                <Badge
                  data-testid="passport-eligibility-badge"
                  className={cn(
                    "border px-3 py-1 text-xs font-semibold",
                    STATUS_BADGE_STYLES[eligibilityInfo.eligibilityStatus]
                  )}
                >
                  {statusLabel}
                </Badge>
              </div>

              {/* Where the status came from, on the answer itself. Always open:
                  this is the sentence the page exists to state. */}
              <SourceBadge
                provenance={resolveProvenance(
                  {
                    sourceKind: eligibilityInfo.sourceKind as SourceKind | null,
                    sourceUrls: eligibilityInfo.sourceUrls,
                    lastVerifiedAt: eligibilityInfo.lastVerifiedAt,
                    lastUpdatedAt: eligibilityInfo.lastUpdated,
                  },
                  locale
                )}
                labels={provenanceLabels(tCommon)}
                tone="photo"
                className="mb-4"
              />

              {/* Heading */}
              <h1 className="mb-4 text-3xl font-bold sm:text-4xl lg:text-5xl">
                {t("passportDestinationPage.hero.heading", {
                  passport: eligibilityInfo.passportName,
                  destination: destinationData.localizedName,
                  year: currentYear,
                })}
              </h1>

              {/* AI-SEO Direct Answer Lead Sentence */}
              <p
                data-testid="passport-direct-answer"
                className="mb-8 text-lg leading-relaxed text-white/90 sm:text-xl"
              >
                {directAnswerText}
              </p>

              {/* Key Eligibility Metrics */}
              <div className="mb-8 grid grid-cols-1 gap-4 sm:grid-cols-3">
                {permittedStayDays && (
                  <div className="rounded-lg bg-white/10 p-4 backdrop-blur-sm">
                    <div className="text-xs text-white/75">
                      {t("passportDestinationPage.hero.maxStayLabel")}
                    </div>
                    <div
                      data-testid="passport-max-stay"
                      className="mt-1 text-xl font-bold"
                    >
                      {t("meta.maxStayDays", { days: permittedStayDays })}
                    </div>
                  </div>
                )}
                {/* A metric we do not hold is not rendered at all: an empty
                    tile reads as "free"/"30 days" to a visitor skimming. */}
                {processingSummary && (
                  <div className="rounded-lg bg-white/10 p-4 backdrop-blur-sm">
                    <div className="text-xs text-white/75">
                      {t("passportDestinationPage.hero.processingTimeLabel")}
                    </div>
                    <div
                      data-testid="passport-processing-time"
                      className="mt-1 text-xl font-bold"
                    >
                      {processingSummary}
                    </div>
                  </div>
                )}
                {feeSummary && (
                  <div className="rounded-lg bg-white/10 p-4 backdrop-blur-sm">
                    <div className="text-xs text-white/75">
                      {t("passportDestinationPage.hero.feeSummaryLabel")}
                    </div>
                    <div
                      data-testid="passport-fee-summary"
                      className="mt-1 text-xl font-bold"
                    >
                      {feeSummary}
                    </div>
                  </div>
                )}{" "}
              </div>

              {/* Primary Affiliate CTA */}
              <div className="flex flex-wrap items-center gap-4">
                {eligibilityInfo.eligibilityStatus !== "not_allowed" && (
                  <a
                    data-testid="passport-primary-affiliate-cta"
                    href={primaryAffiliateUrl}
                    target="_blank"
                    rel="sponsored noopener noreferrer"
                  >
                    <Button size="lg" variant="default">
                      {primaryCtaLabel}
                      <ExternalLink
                        className="ms-2 h-4 w-4"
                        aria-hidden="true"
                      />
                    </Button>
                  </a>
                )}

                <Link
                  href={`/${locale}/d/${destinationCode}`}
                  className="text-sm font-medium text-white/85 underline-offset-4 hover:text-white hover:underline"
                >
                  {t("passportDestinationPage.hero.viewAllDestinationVisas", {
                    destination: destinationData.localizedName,
                  })}
                </Link>

                {/* Path back to the passport hub. The client component keeps
                    this page prerendered: the server renders the hub index and
                    the visitor's saved passport upgrades the link on hydration. */}
                <PassportHubLink
                  locale={locale}
                  label={t("passportDestinationPage.passportHubLink")}
                  className="text-sm font-medium text-white/85 underline-offset-4 hover:text-white hover:underline"
                />
              </div>
            </div>
          </div>
        </section>

        {/* Matching Visa Options — hidden for not_allowed passports: the
            service returns no eligibility-path types for them, and the
            destination-wide fallback types would not match an ineligible
            passport */}
        {eligibilityInfo.eligibilityStatus !== "not_allowed" && (
          <section className="container mx-auto px-4 py-12">
            <div className="mb-8">
              <h2 className="mb-4 text-3xl font-bold">
                {t("visaOptions.title")}
              </h2>
              <p className="text-muted-foreground">
                {t("visaOptions.description", {
                  destination: destinationData.localizedName,
                })}
              </p>
            </div>

            <VisaOptionsGrid
              destination={destinationData}
              visaRequirements={visaRequirements}
              locale={locale}
              passportCode={passportCode}
              pairPage
            />
          </section>
        )}

        {/* Required Documents with Contextual Affiliate CTAs */}
        <section className="bg-muted/30 py-12">
          <div className="container mx-auto max-w-4xl px-4">
            {requiredDocumentsNode}
          </div>
        </section>

        {/* FAQ Section */}
        <section className="container mx-auto max-w-4xl px-4 py-12">
          <h2 className="mb-6 text-2xl font-bold">
            {t("passportDestinationPage.faq.title", {
              passport: eligibilityInfo.passportName,
              destination: destinationData.localizedName,
            })}
          </h2>
          <div className="space-y-4">
            {faqItems.map((item, idx) => (
              <div key={idx} className="bg-card rounded-lg border p-6">
                <h3 className="mb-2 text-lg font-semibold">{item.question}</h3>
                <p className="text-muted-foreground">{item.answer}</p>
              </div>
            ))}
          </div>
        </section>
      </main>
    </>
  );
}
