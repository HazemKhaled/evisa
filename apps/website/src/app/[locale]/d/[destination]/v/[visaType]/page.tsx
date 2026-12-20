import { isDatabaseConfigured } from "@repo/database";
import { Button } from "@repo/ui";
import { type Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { getTranslation } from "@/app/i18n";
import { languages } from "@/app/i18n/settings";
import { VisaTypeAffiliateCta } from "@/components/destinations/visa-type-affiliate-cta";
import { MultipleJsonLd } from "@/components/json-ld";
import { PageBreadcrumb } from "@/components/ui/page-breadcrumb";
import { env } from "@/lib/consts";
import { visaTypeLabel } from "@/lib/i18n/visa-type-labels";
import {
  generateBreadcrumbData,
  generateBreadcrumbListJsonLd,
  generateVisaServiceJsonLd,
} from "@/lib/json-ld";
import {
  getDestinationDetails,
  getDestinationsListWithMetadata,
  validateCountryCode,
} from "@/lib/services/country-service";
import { getVisaTypesByDestination } from "@/lib/services/visa-service";
import { generateAlternatesMetadata } from "@/lib/utils";
import { translateWithFallback } from "@/lib/utils/humanize-key";
import {
  formatVisaDaysLabel,
  formatVisaFeeLabel,
  visaVerifiedFromRecord,
} from "@/lib/utils/visa-display";
import { getCountryFlagEmoji, toVisaSlug } from "@/lib/utils/visa-type-utils";

export const revalidate = 86400; // Revalidate every 24 hours

interface VisaDetailPageProps {
  params: Promise<VisaDetailParams>;
}

interface VisaDetailParams {
  locale: string;
  destination: string;
  visaType: string;
}

// Pre-build popular destination visas at build time
export async function generateStaticParams(): Promise<VisaDetailParams[]> {
  try {
    const popularDestinations = await getDestinationsListWithMetadata(
      "en",
      20,
      "popular"
    );

    const destinationVisaPairs = await Promise.all(
      popularDestinations.map(async destination => ({
        destinationCode: destination.code,
        visas: await getVisaTypesByDestination(destination.code, "en"),
      }))
    );

    return destinationVisaPairs.flatMap(({ destinationCode, visas }) =>
      visas.flatMap(visa =>
        languages.map(locale => ({
          locale,
          destination: destinationCode,
          visaType: toVisaSlug(visa.type),
        }))
      )
    );
  } catch (error) {
    // Build may run without a D1 binding; skip SSG params and ISR on demand.
    console.error("Error generating static params for visa pages:", error);
    return [];
  }
}

export async function generateMetadata({
  params,
}: VisaDetailPageProps): Promise<Metadata> {
  const { locale, destination, visaType } = await params;
  const visaTypeSlug = toVisaSlug(visaType);

  const { t: tDestination } = await getTranslation(locale, "destination-page");
  const notFoundMetadata: Metadata = {
    title: tDestination("visaDetailPage.meta.notFound"),
    robots: { index: false, follow: false },
    alternates: { canonical: null },
  };

  if (!validateCountryCode(destination)) {
    return notFoundMetadata;
  }

  try {
    const destinationData = await getDestinationDetails(destination, locale);
    if (!destinationData) {
      return notFoundMetadata;
    }

    const visas = await getVisaTypesByDestination(destination, locale);
    const visa = visas.find(v => toVisaSlug(v.type) === visaTypeSlug);

    if (!visa) {
      return notFoundMetadata;
    }

    const canonicalVisaSlug = toVisaSlug(visa.type);

    const alternates = generateAlternatesMetadata(
      env.baseUrl,
      `d/${destination}/v/${canonicalVisaSlug}`,
      locale
    );

    const verified = visaVerifiedFromRecord(visa);
    const visaHeading = tDestination("visaCard.visaType", {
      type: visaTypeLabel(tDestination, visa.type),
    });
    const title = tDestination("visaDetailPage.meta.title", {
      visaName: visaHeading,
      destinationName: destinationData.localizedName,
    });
    const description = tDestination("visaDetailPage.meta.description", {
      visaName: visaHeading,
      destinationName: destinationData.localizedName,
      processingTime: verified ? (visa.processingTime ?? "") : "",
      fee: verified ? (visa.fee ?? "") : "",
      currency: visa.currency,
    });

    return {
      title,
      description,
      alternates,
      robots: verified
        ? { index: true, follow: true }
        : { index: false, follow: true },
      openGraph: {
        title,
        description,
        url: alternates.canonical,
        type: "website",
        images: [
          {
            url: destinationData.heroImage ?? `${env.baseUrl}/icon.svg`,
            width: 1200,
            height: 630,
            alt: title,
          },
        ],
      },
      twitter: {
        card: "summary_large_image",
        title,
        description,
        images: destinationData.heroImage
          ? [destinationData.heroImage]
          : [`${env.baseUrl}/icon.svg`],
      },
    };
  } catch (error) {
    // Keep miss metadata (no /en canonical) even if a DB throw races the lookup.
    console.error(
      `Visa metadata lookup failed for ${destination}/${visaTypeSlug}:`,
      error
    );
    return notFoundMetadata;
  }
}

export default async function VisaDetailPage({ params }: VisaDetailPageProps) {
  const { locale, destination, visaType } = await params;
  const visaTypeSlug = toVisaSlug(visaType);

  if (!validateCountryCode(destination)) {
    notFound();
  }

  let destinationData: Awaited<ReturnType<typeof getDestinationDetails>>;
  let tCommon: Awaited<ReturnType<typeof getTranslation>>["t"];
  let tDestination: Awaited<ReturnType<typeof getTranslation>>["t"];
  let tNav: Awaited<ReturnType<typeof getTranslation>>["t"];
  let tDocs: Awaited<ReturnType<typeof getTranslation>>["t"];
  let tJsonLd: Awaited<ReturnType<typeof getTranslation>>["t"];
  try {
    const [details, common, destinationPage, navigation, documents, jsonld] =
      await Promise.all([
        getDestinationDetails(destination, locale),
        getTranslation(locale, "common"),
        getTranslation(locale, "destination-page"),
        getTranslation(locale, "navigation"),
        getTranslation(locale, "destination-page", { keyPrefix: "documents" }),
        getTranslation(locale, "jsonld"),
      ]);
    destinationData = details;
    tCommon = common.t;
    tDestination = destinationPage.t;
    tNav = navigation.t;
    tDocs = documents.t;
    tJsonLd = jsonld.t;
  } catch (error) {
    if (!isDatabaseConfigured()) {
      notFound();
    }
    throw error;
  }

  if (!destinationData) {
    notFound();
  }

  let visas: Awaited<ReturnType<typeof getVisaTypesByDestination>>;
  try {
    visas = await getVisaTypesByDestination(destination, locale);
  } catch (error) {
    if (!isDatabaseConfigured()) {
      notFound();
    }
    throw error;
  }
  const visa = visas.find(v => toVisaSlug(v.type) === visaTypeSlug);

  if (!visa) {
    notFound();
  }

  const canonicalVisaSlug = toVisaSlug(visa.type);
  // The stored name is English-only; the locale files carry the label.
  const visaTypeName = visaTypeLabel(tDestination, visa.type);
  const visaHeading = tDestination("visaCard.visaType", {
    type: visaTypeName,
  });

  const breadcrumbs = [
    { label: tNav("header.home"), href: `/${locale}` },
    { label: tNav("header.destinations"), href: `/${locale}/d` },
    {
      label: destinationData.localizedName,
      href: `/${locale}/d/${destination}`,
    },
    {
      label: visaHeading,
      href: `/${locale}/d/${destination}/v/${canonicalVisaSlug}`,
    },
  ];

  const baseUrl = env.baseUrl;
  const visaUrl = `${baseUrl}/${locale}/d/${destination}/v/${canonicalVisaSlug}`;
  const verified = visaVerifiedFromRecord(visa);
  const feeLabel = formatVisaFeeLabel(visa, tCommon);
  // Hidden rather than hedged when unverified: no invented numbers, no
  // "not yet verified" placeholder standing in for a fact.
  const processingLabel =
    verified && visa.processingTime != null
      ? formatVisaDaysLabel(visa.processingTime, true, tCommon)
      : null;
  const durationLabel =
    verified && visa.duration != null
      ? formatVisaDaysLabel(visa.duration, true, tCommon)
      : null;
  const visaServiceJsonLd = generateVisaServiceJsonLd({
    name: visaHeading,
    description:
      visa.description ||
      tDestination("visaDetailPage.defaultDescription", {
        visaName: visaHeading,
        destinationName: destinationData.localizedName,
      }),
    url: visaUrl,
    destinationName: destinationData.localizedName,
    destinationCode: destinationData.code,
    providerName: tJsonLd("organization.name", {
      defaultValue: "GetTravelVisa.com",
    }),
    providerUrl: baseUrl,
    fee: visa.fee,
    currency: visa.currency,
    processingDays: visa.processingTime,
    durationDays: visa.duration,
    verified,
    isFree: visa.isFree,
    image: destinationData.heroImage ?? undefined,
    localizedProcessingLabel: tJsonLd("destination.processingTime"),
  });

  const breadcrumbJsonLd = generateBreadcrumbListJsonLd(
    generateBreadcrumbData([
      { name: tNav("header.home"), url: `${baseUrl}/${locale}` },
      {
        name: tNav("header.destinations"),
        url: `${baseUrl}/${locale}/d`,
      },
      {
        name: destinationData.localizedName,
        url: `${baseUrl}/${locale}/d/${destination}`,
      },
      { name: visaHeading, url: visaUrl },
    ])
  );

  return (
    <>
      <MultipleJsonLd data={[visaServiceJsonLd, breadcrumbJsonLd]} />
      <main id="main-content" className="min-h-screen bg-white">
        {/* Breadcrumb */}
        <div className="border-b border-gray-200">
          <div className="mx-auto max-w-7xl px-4 py-4 sm:px-6 lg:px-8">
            <PageBreadcrumb items={breadcrumbs} />
          </div>
        </div>

        {/* Visa Detail Header */}
        <div className="bg-gradient-to-r from-blue-50 to-indigo-50 px-4 py-12 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-4xl">
            <div className="mb-4">
              <span className="inline-flex items-center rounded-full bg-blue-100 px-4 py-2 text-sm font-medium text-blue-800">
                {visaTypeName}
              </span>
            </div>
            <h1 className="mb-4 flex items-center gap-3 text-4xl font-bold text-gray-900">
              <span className="text-5xl" aria-hidden="true">
                {getCountryFlagEmoji(destination)}
              </span>
              {tDestination("visaDetailPage.title", {
                visaName: visaHeading,
                destinationName: destinationData.localizedName,
              })}
            </h1>
            <p className="text-lg text-gray-600">
              {visa.description ||
                tDestination("visaDetailPage.defaultDescription", {
                  visaName: visaHeading,
                  destinationName: destinationData.localizedName,
                })}
            </p>
            <p className="mt-4 text-sm">
              <Link
                href={`/${locale}/passport`}
                className="font-medium text-blue-700 underline-offset-4 hover:underline"
              >
                {tDestination("passportDestinationPage.passportHubLink")}
              </Link>
            </p>
          </div>
        </div>

        {/* Content Area */}
        <div className="mx-auto max-w-4xl px-4 py-12 sm:px-6 lg:px-8">
          {/* Key Information */}
          <div className="mb-12 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-lg border border-gray-200 bg-white p-6">
              <p className="text-sm font-medium text-gray-600">
                {tCommon("labels.fee")}
              </p>
              <p className="mt-2 text-2xl font-bold text-gray-900">
                {feeLabel}
              </p>
            </div>
            {processingLabel && (
              <div className="rounded-lg border border-gray-200 bg-white p-6">
                <p className="text-sm font-medium text-gray-600">
                  {tCommon("labels.processingTime")}
                </p>
                <p className="mt-2 text-2xl font-bold text-gray-900">
                  {processingLabel}
                </p>
              </div>
            )}
            {durationLabel && (
              <div className="rounded-lg border border-gray-200 bg-white p-6">
                <p className="text-sm font-medium text-gray-600">
                  {tCommon("labels.duration")}
                </p>
                <p className="mt-2 text-2xl font-bold text-gray-900">
                  {durationLabel}
                </p>
              </div>
            )}
            {visa.maxStay && (
              <div className="rounded-lg border border-gray-200 bg-white p-6">
                <p className="text-sm font-medium text-gray-600">
                  {tCommon("labels.maxStay")}
                </p>
                <p className="mt-2 text-2xl font-bold text-gray-900">
                  {visa.maxStay}{" "}
                  {visa.maxStay === 1
                    ? tCommon("labels.day")
                    : tCommon("labels.days")}
                </p>
              </div>
            )}
          </div>

          {/* Visa Features */}
          <div className="mb-12">
            <h2 className="mb-6 text-2xl font-bold text-gray-900">
              {tDestination("visaDetailPage.sections.visaFeatures")}
            </h2>
            <div className="space-y-3">
              {visa.isMultiEntry && (
                <div className="flex items-center rounded-lg border border-green-200 bg-green-50 p-4">
                  <span className="inline-flex items-center rounded-full bg-green-100 px-3 py-1 text-sm font-medium text-green-800">
                    ✓ {tCommon("labels.multiEntry")}
                  </span>
                </div>
              )}
              {visa.requiresInterview && (
                <div className="flex items-center rounded-lg border border-yellow-200 bg-yellow-50 p-4">
                  <span className="inline-flex items-center rounded-full bg-yellow-100 px-3 py-1 text-sm font-medium text-yellow-800">
                    ⚠ {tCommon("labels.interviewRequired")}
                  </span>
                </div>
              )}
            </div>
          </div>

          {/* Requirements */}
          {visa.requirements && visa.requirements.length > 0 && (
            <div className="mb-12">
              <h2 className="mb-6 text-2xl font-bold text-gray-900">
                {tDestination("visaDetailPage.sections.requirements")}
              </h2>
              <ul className="space-y-3">
                {visa.requirements.map((req, idx) => (
                  <li
                    key={idx}
                    className="flex items-start rounded-lg border border-gray-200 bg-white p-4"
                  >
                    <span className="me-3 flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-full bg-blue-100">
                      <span className="text-sm font-semibold text-blue-600">
                        ✓
                      </span>
                    </span>
                    <span className="text-gray-700">{req}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Documents */}
          {visa.documents && visa.documents.length > 0 && (
            <div className="mb-12">
              <h2 className="mb-6 text-2xl font-bold text-gray-900">
                {tDestination("visaDetailPage.sections.requiredDocuments")}
              </h2>
              <ul className="space-y-3">
                {visa.documents.map((doc, idx) => (
                  <li
                    key={idx}
                    className="flex items-start rounded-lg border border-gray-200 bg-white p-4"
                  >
                    <span className="me-3 flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-full bg-blue-100">
                      <span className="text-sm font-semibold text-blue-600">
                        📄
                      </span>
                    </span>
                    <span className="text-gray-700">
                      {translateWithFallback(tDocs, doc)}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* CTA */}
          <div className="rounded-lg bg-blue-50 p-8 text-center">
            <h2 className="mb-4 text-2xl font-bold text-gray-900">
              {tDestination("visaDetailPage.cta.readyToApply")}
            </h2>
            <p className="mb-6 text-gray-600">
              {tDestination("visaDetailPage.cta.startApplicationGuidance")}
            </p>
            {visa && visa.id ? (
              <VisaTypeAffiliateCta
                visaType={visa.name}
                destinationCode={destination}
                locale={locale}
              />
            ) : (
              <Button size="lg">{tCommon("buttons.startApplication")}</Button>
            )}
          </div>
        </div>
      </main>
    </>
  );
}
