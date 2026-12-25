import { ChevronRight } from "lucide-react";
import { type Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { getTranslation } from "@/app/i18n";
import { languages } from "@/app/i18n/settings";
import { assertSupportedLocale } from "@/lib/system/locale-guard";
import { BlogPostCard } from "@/components/blog/blog-post-card";
import { CountryCard } from "@/components/destinations/country-card";
import { DestinationHero } from "@/components/destinations/destination-hero";
import { PassportSync } from "@/components/destinations/passport-sync";
import { VisaOptionsGrid } from "@/components/destinations/visa-options-grid";
import { MultipleJsonLd } from "@/components/json-ld";
import { PageBreadcrumb } from "@/components/ui/page-breadcrumb";
import { env } from "@/lib/consts";
import { rethrowIfDatabaseConfigured } from "@/lib/database-render";
import { generateFAQItems } from "@/lib/faq-utils";
import {
  generateBreadcrumbData,
  generateBreadcrumbListJsonLd,
  generateDestinationJsonLd,
  generateFAQJsonLd,
} from "@/lib/json-ld";
import { notFoundMetadata } from "@/lib/metadata/page-metadata";
import {
  resolveOpenGraphImages,
  resolveTwitterImages,
} from "@/lib/seo-metadata";
import { getBlogPostsByDestination } from "@/lib/services/blog-service";
import {
  getDestinationDetails,
  getDestinationsListWithMetadata,
  validateCountryCode,
} from "@/lib/services/country-service";
import { getVisaRequirements } from "@/lib/services/visa-service";
import { generateAlternatesMetadata } from "@/lib/utils";

/**
 * ISR destination pages. Passport personalization is client-only
 * (`DestinationHeroBadge`) so this module never calls `cookies()` or
 * `headers()`. Those APIs throw DYNAMIC_SERVER_USAGE under Next.js +
 * OpenNext on Cloudflare Workers when a route also exports `revalidate`
 * and `generateStaticParams`. Passport-specific titles stay on
 * `/d/{destination}/p/{passport}`.
 */
export const revalidate = 86400; // Revalidate every 24 hours

interface DestinationPageProps {
  params: Promise<{
    locale: string;
    destination: string;
  }>;
}

// Pre-build popular destinations at build time
export async function generateStaticParams(): Promise<
  {
    locale: string;
    destination: string;
  }[]
> {
  try {
    // Get top 20 popular destinations for SSG
    const popularDestinations = await getDestinationsListWithMetadata(
      "en",
      20,
      "popular"
    );

    // Generate params for each popular destination in each locale
    return languages.flatMap(locale =>
      popularDestinations.map(destination => ({
        locale,
        destination: destination.code,
      }))
    );
  } catch (error) {
    // Build may run without a D1 binding; skip SSG params and ISR on demand.
    console.error("Error generating static params for destinations:", error);
    return [];
  }
}

export async function generateMetadata({
  params,
}: DestinationPageProps): Promise<Metadata> {
  const { locale, destination } = await params;

  // An unknown first segment reaches this page as `locale` (e.g. `/api/d/CY`).
  // Reject it before any query runs or any string is compared with it.
  assertSupportedLocale(locale);

  const { t } = await getTranslation(locale, "destination-page", {
    keyPrefix: "meta",
  });

  const missMetadata = notFoundMetadata(t("notFound"));

  if (!validateCountryCode(destination)) {
    return missMetadata;
  }

  let destinationData: Awaited<ReturnType<typeof getDestinationDetails>>;
  try {
    destinationData = await getDestinationDetails(destination, locale);
  } catch (error) {
    rethrowIfDatabaseConfigured(error);
    return missMetadata;
  }

  if (!destinationData) {
    return missMetadata;
  }

  const alternates = generateAlternatesMetadata(
    env.baseUrl,
    `d/${destination}`,
    locale
  );

  const title = t("title", {
    destination: destinationData.localizedName,
  });
  const description = t("description", {
    destination: destinationData.localizedName,
    visaCount: destinationData.totalVisaTypes,
  });

  return {
    title,
    description,
    alternates,
    openGraph: {
      title: t("ogTitle", { destination: destinationData.localizedName }),
      description: t("ogDescription", {
        destination: destinationData.localizedName,
        visaCount: destinationData.totalVisaTypes,
      }),
      url: alternates.canonical,
      images: resolveOpenGraphImages(
        destinationData.heroImage,
        destinationData.localizedName
      ),
      type: "website",
    },
    twitter: {
      card: "summary_large_image",
      title: t("twitterTitle", { destination: destinationData.localizedName }),
      description: t("twitterDescription", {
        destination: destinationData.localizedName,
      }),
      images: resolveTwitterImages(destinationData.heroImage),
    },
  };
}

export default async function DestinationPage({
  params,
}: DestinationPageProps) {
  const { locale, destination } = await params;

  // Reject a first segment that is not a shipped locale before any data read.
  assertSupportedLocale(locale);

  // Reject non-ISO2 codes before any streamed shell / dynamic work commits.
  if (!validateCountryCode(destination)) {
    notFound();
  }

  let destinationData: Awaited<ReturnType<typeof getDestinationDetails>>;
  try {
    destinationData = await getDestinationDetails(destination, locale);
  } catch (error) {
    // Builds have no D1 binding, so return a real miss (404) rather than a
    // soft error shell. A Worker with DB configured must surface transient
    // failures as 5xx.
    rethrowIfDatabaseConfigured(error);
    notFound();
  }

  if (!destinationData) {
    notFound();
  }

  // Parallel fetch: visa requirements, translations, related posts
  const [
    visaRequirements,
    { t },
    { t: tNav },
    { t: tJsonLd },
    { t: tCard },
    relatedBlogPosts,
  ] = await Promise.all([
    getVisaRequirements(destination, locale).catch(() => null),
    getTranslation(locale, "destination-page"),
    getTranslation(locale, "navigation"),
    getTranslation(locale, "jsonld"),
    getTranslation(locale, "destinations-list", {
      keyPrefix: "destinationCard",
    }),
    getBlogPostsByDestination(destination, locale, 3).catch(() => []),
  ]);

  // Related destinations are secondary; a DB failure must not 500 the page.
  let relatedDestinations: Awaited<
    ReturnType<typeof getDestinationsListWithMetadata>
  > = [];
  if (destinationData.continent) {
    try {
      const allDestinations = await getDestinationsListWithMetadata(
        locale,
        25,
        "popular",
        destinationData.continent
      );
      relatedDestinations = allDestinations.filter(d => d.code !== destination);
    } catch (error) {
      console.error(
        `Failed to fetch related destinations for ${destination}:`,
        error
      );
    }
  }

  // Generate structured data
  const jsonLd = generateDestinationJsonLd(
    destinationData,
    locale,
    tJsonLd("destination.travelTo", { defaultValue: "Travel to" }),
    {
      travelDescriptionTemplate: tJsonLd("destination.travelDescription"),
      visaDescriptionTemplate: tJsonLd("destination.visaDescription"),
      visaOfferDescriptionTemplate: tJsonLd("destination.visaOfferDescription"),
      additionalPropertyProcessingTime: tJsonLd("destination.processingTime"),
    }
  );

  // Breadcrumb items for JSON-LD
  const breadcrumbData = generateBreadcrumbData([
    { name: tNav("breadcrumb.home"), url: `${env.baseUrl}/${locale}` },
    {
      name: tNav("breadcrumb.destinations"),
      url: `${env.baseUrl}/${locale}/d`,
    },
    {
      name: destinationData.localizedName,
      url: `${env.baseUrl}/${locale}/d/${destination}`,
    },
  ]);
  const breadcrumbJsonLd = generateBreadcrumbListJsonLd(breadcrumbData);

  // FAQ wording comes from the locale's templates, values from visa records
  const faqItems = generateFAQItems(
    t,
    visaRequirements?.visaTypes,
    destinationData.localizedName
  );
  const faqJsonLd = faqItems.length > 0 ? generateFAQJsonLd(faqItems) : null;

  const jsonLdBlocks = [jsonLd, breadcrumbJsonLd, faqJsonLd].filter(
    (item): item is Record<string, unknown> => Boolean(item)
  );

  return (
    <>
      <PassportSync />

      <MultipleJsonLd data={jsonLdBlocks} />

      <main id="main-content" className="min-h-screen">
        {/* Breadcrumb Navigation */}
        <PageBreadcrumb
          items={[
            { label: tNav("breadcrumb.home"), href: `/${locale}` },
            { label: tNav("breadcrumb.destinations"), href: `/${locale}/d` },
            { label: destinationData.localizedName, isCurrentPage: true },
          ]}
          className="container mx-auto px-4 py-4"
        />

        {/* Destination Hero Section */}
        <DestinationHero
          destination={destinationData}
          locale={locale}
          showTravelGuides={relatedBlogPosts.length > 0}
        />

        {/* Visa Options Section */}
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
          />
        </section>

        {/* Passport hub cross-link. Without an in-page path the hub is only
            reachable through the sitemap, which is not enough for a reader
            or a crawler. */}
        <section className="bg-muted/50 py-10">
          <div className="container mx-auto px-4">
            <div className="bg-card flex flex-col items-start gap-4 rounded-xl border p-6 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="text-xl font-bold">
                  {t("passportHubLink.title")}
                </h2>
                <p className="text-muted-foreground mt-1 text-sm">
                  {t("passportHubLink.description")}
                </p>
              </div>
              <Link
                href={`/${locale}/passport`}
                className="border-primary text-primary hover:bg-primary hover:text-primary-foreground inline-flex shrink-0 items-center gap-2 rounded-lg border px-4 py-2 text-sm font-medium transition-colors"
              >
                {t("passportHubLink.cta")}
                <ChevronRight className="h-4 w-4 rtl:rotate-180" />
              </Link>
            </div>
          </div>
        </section>

        {/* Visa-Free Entry Information */}
        {(destinationData.hasVisaFreeEntry ||
          destinationData.hasVisaOnArrival) && (
          <section className="bg-muted/50 py-12">
            <div className="container mx-auto px-4">
              <h2 className="mb-6 text-3xl font-bold">{t("visaFree.title")}</h2>
              <div className="grid gap-6 md:grid-cols-2">
                {destinationData.hasVisaFreeEntry && (
                  <div className="bg-card rounded-lg border p-6">
                    <h3 className="mb-3 text-xl font-semibold text-green-600">
                      {t("visaFree.visaFreeTitle")}
                    </h3>
                    <p className="text-muted-foreground">
                      {t("visaFree.visaFreeDescription", {
                        destination: destinationData.localizedName,
                      })}
                    </p>
                  </div>
                )}
                {destinationData.hasVisaOnArrival && (
                  <div className="bg-card rounded-lg border p-6">
                    <h3 className="mb-3 text-xl font-semibold text-blue-600">
                      {t("visaFree.visaOnArrivalTitle")}
                    </h3>
                    <p className="text-muted-foreground">
                      {t("visaFree.visaOnArrivalDescription", {
                        destination: destinationData.localizedName,
                      })}
                    </p>
                  </div>
                )}
              </div>
            </div>
          </section>
        )}

        {/* Related Blog Posts Section */}
        {relatedBlogPosts && relatedBlogPosts.length > 0 && (
          <section className="container mx-auto px-4 py-12">
            <div className="mb-8">
              <h2 className="mb-4 text-3xl font-bold">
                {t("relatedContent.title")}
              </h2>
              <p className="text-muted-foreground">
                {t("relatedContent.description", {
                  destination: destinationData.localizedName,
                })}
              </p>
            </div>

            <div className="mb-12 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {relatedBlogPosts.map(post => (
                <BlogPostCard key={post.slug} post={post} locale={locale} />
              ))}
            </div>

            <div className="py-8 text-center">
              <Link
                href={`/${locale}/d/${destination}/blog`}
                className="bg-primary text-primary-foreground hover:bg-primary/90 inline-flex items-center rounded-lg px-6 py-3 transition-colors"
              >
                {t("relatedContent.viewBlog")}
                <ChevronRight className="ms-2 h-4 w-4 rtl:rotate-180" />
              </Link>
            </div>
          </section>
        )}

        {/* Related Destinations Section */}
        {relatedDestinations && relatedDestinations.length > 0 && (
          <section className="bg-muted/50 py-12">
            <div className="container mx-auto px-4">
              <div className="mb-8">
                <h2 className="mb-4 text-3xl font-bold">
                  {t("relatedDestinations.title", {
                    continent: destinationData.continent,
                  })}
                </h2>
                <p className="text-muted-foreground">
                  {t("relatedDestinations.description", {
                    continent: destinationData.continent,
                  })}
                </p>
              </div>

              <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                {relatedDestinations.map(dest => (
                  <CountryCard
                    key={dest.code}
                    code={dest.code}
                    localizedName={dest.localizedName}
                    href={`/${locale}/d/${dest.code}`}
                    heroImage={dest.heroImage}
                    imageAlt={tCard("imageAlt", {
                      name: dest.localizedName,
                    })}
                    about={dest.about}
                  />
                ))}
              </div>
            </div>
          </section>
        )}
      </main>
    </>
  );
}
