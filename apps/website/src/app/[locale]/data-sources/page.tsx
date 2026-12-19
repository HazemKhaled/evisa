import { type Metadata } from "next";

import { getTranslation } from "@/app/i18n";
import { JsonLd } from "@/components/json-ld";
import { PageBreadcrumb } from "@/components/ui/page-breadcrumb";
import { env } from "@/lib/consts";
import {
  generateBreadcrumbData,
  generateBreadcrumbListJsonLd,
  generateWebPageJsonLd,
} from "@/lib/json-ld";
import { defaultOpenGraphImages } from "@/lib/seo-metadata";
import { generateAlternatesMetadata } from "@/lib/utils";

/**
 * Where the visa eligibility data comes from and under what licence.
 *
 * Both source datasets are CC BY-SA 4.0, which requires attribution wherever
 * the derived data is published. This page is that attribution: linked from the
 * footer, listed in the sitemap, and stated in metadata so a crawler reads it
 * as well as a person.
 */

interface DataSourcesPageProps {
  params: Promise<{ locale: string }>;
}

const TRAVELNOW_URL = "https://travelnow.info/open-data/";
const RIEDEL_URL = "https://riedel-david.github.io/Visa-requirements/";
const LICENCE_URL = "https://creativecommons.org/licenses/by-sa/4.0/";

export async function generateMetadata({
  params,
}: DataSourcesPageProps): Promise<Metadata> {
  const { locale } = await params;
  const [{ t }, { t: tCommon }] = await Promise.all([
    getTranslation(locale, "pages"),
    getTranslation(locale, "common"),
  ]);
  const alternates = generateAlternatesMetadata(
    env.baseUrl,
    "data-sources",
    locale
  );

  return {
    title: t("dataSources.title"),
    description: t("dataSources.subtitle"),
    alternates,
    openGraph: {
      url: alternates.canonical,
      images: defaultOpenGraphImages(tCommon("site.name")),
    },
  };
}

export default async function DataSourcesPage({
  params,
}: DataSourcesPageProps) {
  const { locale } = await params;
  const [{ t }, { t: tNav }] = await Promise.all([
    getTranslation(locale, "pages"),
    getTranslation(locale, "navigation"),
  ]);

  const pageUrl = `${env.baseUrl}/${locale}/data-sources`;

  const webpageJsonLd = generateWebPageJsonLd({
    name: t("dataSources.title"),
    description: t("dataSources.subtitle"),
    url: pageUrl,
  });

  const breadcrumbJsonLd = generateBreadcrumbListJsonLd(
    generateBreadcrumbData([
      { name: tNav("breadcrumb.home"), url: `${env.baseUrl}/${locale}` },
      { name: t("dataSources.title"), url: pageUrl },
    ])
  );

  const sources = [
    {
      name: t("dataSources.travelnowName"),
      description: t("dataSources.travelnowDescription"),
      url: TRAVELNOW_URL,
    },
    {
      name: t("dataSources.riedelName"),
      description: t("dataSources.riedelDescription"),
      url: RIEDEL_URL,
    },
  ];

  return (
    <>
      <JsonLd data={webpageJsonLd} />
      <JsonLd data={breadcrumbJsonLd} />

      <main id="main-content" className="container mx-auto px-4 py-8">
        <PageBreadcrumb
          items={[
            { label: tNav("breadcrumb.home"), href: `/${locale}` },
            { label: t("dataSources.title"), isCurrentPage: true },
          ]}
        />

        <article className="mx-auto mt-8 max-w-3xl text-gray-800">
          <h1 className="text-3xl font-bold tracking-tight text-gray-900 sm:text-4xl">
            {t("dataSources.title")}
          </h1>
          <p className="mt-4 text-lg text-gray-600">
            {t("dataSources.subtitle")}
          </p>
          <p className="mt-6 leading-7">{t("dataSources.intro")}</p>

          <h2 className="mt-10 text-2xl font-bold text-gray-900">
            {t("dataSources.sourcesHeading")}
          </h2>
          <ul className="mt-4 list-disc space-y-3 pl-6 leading-7">
            {sources.map(source => (
              <li key={source.url}>
                <a
                  href={source.url}
                  rel="noopener noreferrer nofollow"
                  target="_blank"
                  className="font-semibold text-blue-700 underline"
                >
                  {source.name}
                </a>{" "}
                - {source.description}
              </li>
            ))}
          </ul>

          <h2 className="mt-10 text-2xl font-bold text-gray-900">
            {t("dataSources.licenceHeading")}
          </h2>
          <p className="mt-4 leading-7">
            {t("dataSources.licenceBody")}{" "}
            <a
              href={LICENCE_URL}
              rel="license noopener noreferrer"
              className="font-semibold text-blue-700 underline"
            >
              CC BY-SA 4.0
            </a>
            .
          </p>

          <h2 className="mt-10 text-2xl font-bold text-gray-900">
            {t("dataSources.derivedHeading")}
          </h2>
          <p className="mt-4 leading-7">{t("dataSources.derivedBody")}</p>
        </article>
      </main>
    </>
  );
}
