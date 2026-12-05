import { type Metadata } from "next";

import { getTranslation } from "@/app/i18n";
import { languages } from "@/app/i18n/settings";
import { DestinationsCatalogPage } from "@/components/destinations/destinations-catalog-page";
import { env } from "@/lib/consts";
import { defaultOpenGraphImages } from "@/lib/seo-metadata";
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
  const ogImages = defaultOpenGraphImages(tCommon("site.name"));

  return {
    title: t("title"),
    description: t("description"),
    openGraph: {
      title: t("ogTitle"),
      description: t("ogDescription"),
      type: "website",
      url: alternates.canonical,
      images: ogImages,
    },
    twitter: {
      card: "summary_large_image",
      title: t("twitterTitle"),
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
