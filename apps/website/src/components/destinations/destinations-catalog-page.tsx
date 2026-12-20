import { Suspense } from "react";

import { getTranslation } from "@/app/i18n";
import { MultipleJsonLd } from "@/components/json-ld";
import { PageBreadcrumb } from "@/components/ui/page-breadcrumb";
import { env } from "@/lib/consts";
import {
  requireDatabaseBackedRender,
  rethrowIfDatabaseConfigured,
} from "@/lib/database-render";
import { buildRegionLabels } from "@/lib/i18n/region-labels";
import {
  generateBreadcrumbData,
  generateBreadcrumbListJsonLd,
  generateCollectionPageJsonLd,
} from "@/lib/json-ld";
import type { DestinationMetadata } from "@/lib/services/country-service";

import { DestinationsCatalogClient } from "./destinations-catalog-client";

export async function DestinationsCatalogPage({ locale }: { locale: string }) {
  requireDatabaseBackedRender();

  const [{ t }, { t: tNav }, { t: tCommon }] = await Promise.all([
    getTranslation(locale, "destinations-list"),
    getTranslation(locale, "navigation"),
    getTranslation(locale, "common"),
  ]);

  let destinations: DestinationMetadata[];

  try {
    // Import dynamically to avoid circular deps
    const { getCatalogDestinations } =
      await import("@/lib/services/country-service");

    // The catalog is the one surface that lists every destination. It has its
    // own ceiling and its own cache entry; the shared default stays at 100.
    destinations = await getCatalogDestinations(locale);
  } catch (error) {
    // OpenNext builds have no D1 binding. A Worker with DB configured must
    // still surface failures as 5xx via error.tsx.
    rethrowIfDatabaseConfigured(error);
    console.error(
      `Destinations list unavailable during build for locale ${locale}:`,
      error
    );
    destinations = [];
  }

  // Ensure destinations are sorted alphabetically by localized name for the current locale
  const sortedDestinations = [...destinations].sort((a, b) =>
    a.localizedName.localeCompare(b.localizedName, locale)
  );

  const pageUrl = `${env.baseUrl}/${locale}/d`;

  const collectionPageJsonLd = generateCollectionPageJsonLd({
    name: t("meta.title"),
    description: t("meta.description"),
    url: pageUrl,
    items: sortedDestinations.map(destination => ({
      name: destination.localizedName,
      url: `${env.baseUrl}/${locale}/d/${destination.code}`,
      image: destination.heroImage ?? undefined,
      description: destination.about ?? undefined,
    })),
  });

  const breadcrumbJsonLd = generateBreadcrumbListJsonLd(
    generateBreadcrumbData([
      { name: tNav("breadcrumb.home"), url: `${env.baseUrl}/${locale}` },
      {
        name: tNav("breadcrumb.destinations"),
        url: `${env.baseUrl}/${locale}/d`,
      },
    ])
  );

  const catalogTranslations = {
    heroTitle: t("hero.title"),
    heroDescription: t("hero.description"),
    searchPlaceholder: t("hero.searchPlaceholder"),
    searchLabel: t("filters.searchLabel"),
    continentLabel: t("filters.continentLabel"),
    regionLabel: t("filters.regionLabel"),
    groupByRegion: t("filters.groupByRegion"),
    groupAlphabetically: t("filters.groupAlphabetically"),
    resultsShowingTemplate: t("results.showing", {
      count: "__COUNT__",
      total: "__TOTAL__",
    }),
    visaTypes: t("destinationCard.visaTypes"),
    processingTime: t("destinationCard.processingTime"),
    viewDetails: t("destinationCard.viewDetails"),
    days: t("destinationCard.days"),
    notAvailable: t("destinationCard.notAvailable"),
    emptyTitle: t("empty.title"),
    emptyDescription: t("empty.description"),
    emptyClearFilters: t("empty.clearFilters"),
    jumpToLetter: t("letterIndex.jumpTo"),
    popularDestinations: t("popular.title"),
    loading: t("loading"),
    visaBadges: {
      evisa: t("visaBadges.evisa"),
      eta: t("visaBadges.eta"),
      visaFree: t("visaBadges.visaFree"),
      checkRequirements: t("visaBadges.checkRequirements"),
      onArrival: t("visaBadges.onArrival"),
      visa: t("visaBadges.visa"),
    },
    aria: {
      clearSearch: t("aria.clearSearch"),
      removeSearchFilter: t("aria.removeSearchFilter"),
      removeRegionFilter: t("aria.removeRegionFilter"),
      destinationsByRegion: t("aria.destinationsByRegion"),
      destinationsByLetter: t("aria.destinationsByLetter"),
    },
    activeFilters: t("activeFilters"),
    other: t("other"),
    // Regions are English-only in the database; the locale files carry the
    // labels, so the filter and the region headings read in the page language.
    regionLabels: buildRegionLabels(tCommon, [
      ...sortedDestinations.flatMap(destination => [
        destination.region,
        destination.continent,
      ]),
    ]),
  };

  return (
    <>
      <MultipleJsonLd data={[collectionPageJsonLd, breadcrumbJsonLd]} />

      <main id="main-content" className="min-h-screen">
        <PageBreadcrumb
          items={[
            { label: tNav("breadcrumb.home"), href: `/${locale}` },
            { label: tNav("breadcrumb.destinations"), isCurrentPage: true },
          ]}
          className="container mx-auto px-4 py-4"
        />

        <Suspense
          fallback={
            <div className="container mx-auto px-4 py-12">
              <div className="grid gap-6 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
                {Array.from({ length: 10 }).map((_, i) => (
                  <div
                    key={i}
                    className="bg-card animate-pulse rounded-lg border p-4"
                  >
                    <div className="bg-muted mb-3 aspect-video rounded-lg" />
                    <div className="bg-muted h-4 w-3/4 rounded" />
                    <div className="bg-muted mt-2 h-3 w-1/4 rounded" />
                  </div>
                ))}
              </div>
            </div>
          }
        >
          <DestinationsCatalogClient
            locale={locale}
            destinations={sortedDestinations}
            translations={catalogTranslations}
          />
        </Suspense>
      </main>
    </>
  );
}
