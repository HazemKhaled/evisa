import { type Metadata } from "next";

import { getTranslation } from "@/app/i18n";
import { env } from "@/lib/consts";
import { defaultOpenGraphImages } from "@/lib/seo-metadata";
import { generateAlternatesMetadata } from "@/lib/utils";

interface StaticPageMetadataArgs {
  params: Promise<{ locale: string }>;
  /** Route segment, e.g. "about" or "data-sources". */
  path: string;
  /** Translation key prefix in the "pages" namespace, when it differs from path. */
  copy?: string;
}

/**
 * Metadata for the flat static pages (about, contact, privacy, terms,
 * data-sources). Each renders title + subtitle from the "pages" namespace,
 * the same alternates and the same default OG image, so the block lives here
 * once instead of five times.
 */
export async function generateStaticPageMetadata({
  params,
  path,
  copy = path,
}: StaticPageMetadataArgs): Promise<Metadata> {
  const { locale } = await params;
  const [{ t }, { t: tCommon }] = await Promise.all([
    getTranslation(locale, "pages"),
    getTranslation(locale, "common"),
  ]);
  const alternates = generateAlternatesMetadata(env.baseUrl, path, locale);

  return {
    title: t(`${copy}.title`),
    description: t(`${copy}.subtitle`),
    alternates,
    openGraph: {
      url: alternates.canonical,
      images: defaultOpenGraphImages(tCommon("site.name")),
    },
  };
}
