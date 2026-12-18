import { isDatabaseConfigured } from "@repo/database";
import { Suspense } from "react";

import { getTranslation } from "@/app/i18n";
import {
  DestinationsCatalogClient,
  type DestinationsCatalogTranslations,
  DestinationsCatalogView,
} from "@/components/destinations/destinations-catalog-client";
import { MultipleJsonLd } from "@/components/json-ld";
import { PageBreadcrumb } from "@/components/ui/page-breadcrumb";
import { env } from "@/lib/consts";
import {
  generateBreadcrumbData,
  generateBreadcrumbListJsonLd,
  generateCollectionPageJsonLd,
} from "@/lib/json-ld";
import {
  getDestinationContinents,
  getDestinationsListWithMetadataPaginated,
} from "@/lib/services/country-service";
import {
  buildDestinationsPagePath,
  DESTINATIONS_PER_PAGE,
} from "@/lib/utils/catalog-pagination";
import { paginateArray } from "@/lib/utils/pagination";

const ALL_DESTINATIONS_LIMIT = 300;

export async function DestinationsCatalogPage({
  locale,
  page = 1,
}: {
  locale: string;
  page?: number;
}) {
  const ITEMS_PER_PAGE = DESTINATIONS_PER_PAGE;
  const currentPage = page < 1 ? 1 : page;
  const pageParam = String(currentPage);

  const [{ t }, { t: tNav }, { t: tCommon }] = await Promise.all([
    getTranslation(locale, "destinations-list"),
    getTranslation(locale, "navigation"),
    getTranslation(locale, "common"),
  ]);

  let paginatedResponse: Awaited<
    ReturnType<typeof getDestinationsListWithMetadataPaginated>
  >;
  let continents: string[];

  try {
    [paginatedResponse, continents] = await Promise.all([
      getDestinationsListWithMetadataPaginated(
        locale,
        ALL_DESTINATIONS_LIMIT,
        0,
        "alphabetical"
      ),
      getDestinationContinents(locale),
    ]);
  } catch (error) {
    // OpenNext builds have no D1 binding. A Worker with DB configured must
    // still surface failures as 5xx via error.tsx.
    if (isDatabaseConfigured()) {
      throw error;
    }
    console.error(
      `Destinations list unavailable during build for locale ${locale}:`,
      error
    );
    paginatedResponse = {
      destinations: [],
      total: 0,
      hasMore: false,
      currentPage: 1,
      totalPages: 0,
    };
    continents = [];
  }

  const { destinations } = paginatedResponse;
  const pageDestinations = paginateArray(
    destinations,
    currentPage,
    ITEMS_PER_PAGE
  );
  const catalogDestinations = destinations.map(destination => ({
    ...destination,
    about: null,
    heroImage: null,
  }));

  const pageUrl = `${env.baseUrl}${buildDestinationsPagePath(locale, currentPage)}`;

  const collectionPageJsonLd = generateCollectionPageJsonLd({
    name: t("meta.title"),
    description: t("meta.description"),
    url: pageUrl,
    items: pageDestinations.map(destination => ({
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

  const catalogTranslations: DestinationsCatalogTranslations = {
    heroTitle: t("hero.title"),
    heroDescription: t("hero.description"),
    searchPlaceholder: t("hero.searchPlaceholder"),
    allContinents: t("filters.allContinents"),
    searchLabel: t("filters.searchLabel"),
    continentLabel: t("filters.continentLabel"),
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
    paginationPrevious: tCommon("pagination.previous"),
    paginationNext: tCommon("pagination.next"),
    paginationPage: tCommon("pagination.page"),
    paginationOf: tCommon("pagination.of"),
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
            <DestinationsCatalogView
              locale={locale}
              destinations={catalogDestinations}
              continents={continents}
              itemsPerPage={ITEMS_PER_PAGE}
              pageParam={pageParam}
              translations={catalogTranslations}
            />
          }
        >
          <DestinationsCatalogClient
            locale={locale}
            destinations={catalogDestinations}
            continents={continents}
            itemsPerPage={ITEMS_PER_PAGE}
            pageParam={pageParam}
            translations={catalogTranslations}
          />
        </Suspense>
      </main>
    </>
  );
}

export async function getDestinationsTotalPages(
  locale: string,
  options?: { softFail?: boolean }
): Promise<number> {
  try {
    const response = await getDestinationsListWithMetadataPaginated(
      locale,
      ALL_DESTINATIONS_LIMIT,
      0,
      "alphabetical"
    );
    return Math.max(
      1,
      Math.ceil(response.destinations.length / DESTINATIONS_PER_PAGE)
    );
  } catch (error) {
    // softFail / no D1 binding: used by generateStaticParams at build time.
    // Never invent a tiny totalPages that would 404 real pages after a DB blip.
    if (options?.softFail || !isDatabaseConfigured()) {
      return options?.softFail ? 1 : Number.POSITIVE_INFINITY;
    }
    throw error;
  }
}
