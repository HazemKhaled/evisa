import { type Metadata } from "next";
import { notFound, redirect } from "next/navigation";

import { getTranslation } from "@/app/i18n";
import { languages } from "@/app/i18n/settings";
import {
  DestinationsCatalogPage,
  getDestinationsTotalPages,
} from "@/components/destinations/destinations-catalog-page";
import { env } from "@/lib/consts";
import { buildDocumentTitle, defaultOpenGraphImages } from "@/lib/seo-metadata";
import { generateAlternatesMetadata } from "@/lib/utils";
import {
  buildDestinationsPagePath,
  parsePageSegment,
} from "@/lib/utils/catalog-pagination";

export const revalidate = 86400;

export async function generateStaticParams(): Promise<
  { locale: string; n: string }[]
> {
  const params: { locale: string; n: string }[] = [];

  for (const locale of languages) {
    const totalPages = await getDestinationsTotalPages(locale, {
      softFail: true,
    });
    for (let page = 2; page <= totalPages; page++) {
      params.push({ locale, n: String(page) });
    }
  }

  return params;
}

interface DestinationsPaginatedPageProps {
  params: Promise<{ locale: string; n: string }>;
}

async function assertDestinationsPageInRange(
  locale: string,
  page: number
): Promise<void> {
  const totalPages = await getDestinationsTotalPages(locale);
  if (page > totalPages) {
    notFound();
  }
}

export async function generateMetadata({
  params,
}: DestinationsPaginatedPageProps): Promise<Metadata> {
  const { locale, n } = await params;
  const page = parsePageSegment(n);
  if (page === null || page === 1) {
    return {};
  }

  await assertDestinationsPageInRange(locale, page);

  const [{ t }, { t: tCommon }] = await Promise.all([
    getTranslation(locale, "destinations-list", { keyPrefix: "meta" }),
    getTranslation(locale, "common"),
  ]);

  const path = `d/page/${page}`;
  const alternates = generateAlternatesMetadata(env.baseUrl, path, locale);
  const brandName = tCommon("site.name");
  const title = `${t("title")} – ${tCommon("pagination.page")} ${page}`;
  const documentTitle = buildDocumentTitle(title, brandName);

  return {
    title: { absolute: documentTitle },
    description: t("description"),
    openGraph: {
      title: documentTitle,
      description: t("ogDescription"),
      type: "website",
      url: alternates.canonical,
      images: defaultOpenGraphImages(brandName),
    },
    twitter: {
      card: "summary_large_image",
      title: documentTitle,
      description: t("twitterDescription"),
      images: [`${env.baseUrl}/icon.svg`],
    },
    alternates,
  };
}

export default async function DestinationsPaginatedPage({
  params,
}: DestinationsPaginatedPageProps) {
  const { locale, n } = await params;
  const page = parsePageSegment(n);
  if (page === null) {
    notFound();
  }
  if (page === 1) {
    redirect(buildDestinationsPagePath(locale, 1));
  }

  await assertDestinationsPageInRange(locale, page);

  return DestinationsCatalogPage({ locale, page });
}
