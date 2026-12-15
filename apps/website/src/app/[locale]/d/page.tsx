import { type Metadata } from "next";

import { getTranslation } from "@/app/i18n";
import { languages } from "@/app/i18n/settings";
import { DestinationsCatalogPage } from "@/components/destinations/destinations-catalog-page";
import { env } from "@/lib/consts";
import { buildDocumentTitle, defaultOpenGraphImages } from "@/lib/seo-metadata";
import { generateAlternatesMetadata } from "@/lib/utils";

export const revalidate = 86400;

export function generateStaticParams(): { locale: string }[] {
  return languages.map(locale => ({ locale }));
}

interface DestinationsPageProps {
  params: Promise<{
    locale: string;
  }>;
}

export async function generateMetadata({
  params,
}: DestinationsPageProps): Promise<Metadata> {
  const { locale } = await params;
  const [{ t }, { t: tCommon }] = await Promise.all([
    getTranslation(locale, "destinations-list", { keyPrefix: "meta" }),
    getTranslation(locale, "common"),
  ]);

  const alternates = generateAlternatesMetadata(env.baseUrl, "d", locale);
  const brandName = tCommon("site.name");
  const documentTitle = buildDocumentTitle(t("title"), brandName);
  const ogImages = defaultOpenGraphImages(brandName);

  return {
    title: { absolute: documentTitle },
    description: t("description"),
    openGraph: {
      title: documentTitle,
      description: t("ogDescription"),
      type: "website",
      url: alternates.canonical,
      images: ogImages,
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

export default async function DestinationsPage({
  params,
}: DestinationsPageProps) {
  const { locale } = await params;
  return DestinationsCatalogPage({ locale, page: 1 });
}
