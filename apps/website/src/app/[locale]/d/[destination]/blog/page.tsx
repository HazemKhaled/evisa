import { isDatabaseConfigured } from "@repo/database";
import { type Metadata } from "next";
import { notFound } from "next/navigation";

import { getTranslation } from "@/app/i18n";
import { languages } from "@/app/i18n/settings";
import { BlogCatalogServer } from "@/components/blog/blog-catalog-server";
import { env } from "@/lib/consts";
import { defaultOpenGraphImages } from "@/lib/seo-metadata";
import {
  getBlogPostsByDestination,
  getLocalesWithDestinationBlogPosts,
} from "@/lib/services/blog-service";
import {
  getDestinationDetails,
  getDestinationsListWithMetadata,
  validateCountryCode,
} from "@/lib/services/country-service";
import { generateAlternatesMetadata } from "@/lib/utils";
import { resolveDestinationDisplayName } from "@/lib/utils/country-display-name";

export const revalidate = 86400;

interface DestinationBlogProps {
  params: Promise<{ locale: string; destination: string }>;
}

async function loadDestinationBlogContext(locale: string, destination: string) {
  if (!validateCountryCode(destination)) {
    return null;
  }

  let destinationData: Awaited<ReturnType<typeof getDestinationDetails>>;
  try {
    destinationData = await getDestinationDetails(destination, locale);
  } catch (error) {
    // Builds have no D1 binding, so an unknown row is a miss.
    // A Worker with DB configured must surface transient failures as 5xx.
    if (!isDatabaseConfigured()) {
      return null;
    }
    throw error;
  }

  if (!destinationData) {
    return null;
  }

  let posts: Awaited<ReturnType<typeof getBlogPostsByDestination>>;
  try {
    posts = await getBlogPostsByDestination(destination, locale);
  } catch (error) {
    if (!isDatabaseConfigured()) {
      return null;
    }
    throw error;
  }

  if (posts.length === 0) {
    return null;
  }

  return { destinationData, posts };
}

export async function generateStaticParams(): Promise<
  { locale: string; destination: string }[]
> {
  const popularDestinations = await getDestinationsListWithMetadata(
    "en",
    10,
    "popular"
  ).catch(() => []);

  return languages.flatMap(locale =>
    popularDestinations.map(destination => ({
      locale,
      destination: destination.code,
    }))
  );
}

export async function generateMetadata({
  params,
}: DestinationBlogProps): Promise<Metadata> {
  const { locale, destination } = await params;
  const [{ t }, { t: tCommon }] = await Promise.all([
    getTranslation(locale, "blog"),
    getTranslation(locale, "common"),
  ]);

  const notFoundMetadata: Metadata = {
    title: t("meta.post_not_found"),
    description: t("meta.post_not_found_description"),
    robots: { index: false, follow: false },
    alternates: { canonical: null },
  };

  const context = await loadDestinationBlogContext(locale, destination);
  if (!context) {
    return notFoundMetadata;
  }

  const destinationName = resolveDestinationDisplayName(
    destination,
    context.destinationData.localizedName,
    locale
  );

  let availableLocales: string[];
  try {
    availableLocales = await getLocalesWithDestinationBlogPosts(destination);
  } catch (error) {
    if (!isDatabaseConfigured()) {
      availableLocales = [locale];
    } else {
      throw error;
    }
  }

  if (availableLocales.length === 0) {
    availableLocales = [locale];
  }

  const alternates = generateAlternatesMetadata(
    env.baseUrl,
    `d/${destination}/blog`,
    locale,
    availableLocales
  );

  return {
    title: t("destination.title", { destination: destinationName }),
    description: t("destination.subtitle", { destination: destinationName }),
    keywords: `${t("keywords")}, ${destinationName}, travel, visa`,
    alternates,
    openGraph: {
      url: alternates.canonical,
      images: defaultOpenGraphImages(tCommon("site.name")),
    },
  };
}

export default async function DestinationBlog({
  params,
}: DestinationBlogProps) {
  const { locale, destination } = await params;
  const context = await loadDestinationBlogContext(locale, destination);

  if (!context) {
    notFound();
  }

  return BlogCatalogServer({
    locale,
    destination,
    destinationLabel: resolveDestinationDisplayName(
      destination,
      context.destinationData.localizedName,
      locale
    ),
  });
}
