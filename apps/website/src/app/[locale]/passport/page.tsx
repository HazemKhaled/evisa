import { ArrowRight } from "lucide-react";
import { type Metadata } from "next";
import Image from "next/image";
import Link from "next/link";

import { getTranslation } from "@/app/i18n";
import { languages } from "@/app/i18n/settings";
import { MultipleJsonLd } from "@/components/json-ld";
import { PASSPORT_HUB_HERO_IMAGE } from "@/components/passports/passport-hub-hero";
import { CountryFlag } from "@/components/ui/country-flag";
import { PageBreadcrumb } from "@/components/ui/page-breadcrumb";
import { env } from "@/lib/consts";
import {
  requireDatabaseBackedRender,
  rethrowIfDatabaseConfigured,
} from "@/lib/database-render";
import {
  generateBreadcrumbData,
  generateBreadcrumbListJsonLd,
  generateCollectionPageJsonLd,
} from "@/lib/json-ld";
import { buildDocumentTitle, defaultOpenGraphImages } from "@/lib/seo-metadata";
import {
  getPassportIndex,
  type PassportIndexEntry,
} from "@/lib/services/visa-service";
import { generateAlternatesMetadata } from "@/lib/utils";

export const revalidate = 86400; // Revalidate every 24 hours

interface PassportIndexPageProps {
  params: Promise<{
    locale: string;
  }>;
}

export function generateStaticParams(): { locale: string }[] {
  return languages.map(locale => ({ locale }));
}

export async function generateMetadata({
  params,
}: PassportIndexPageProps): Promise<Metadata> {
  const { locale } = await params;
  const [{ t }, { t: tCommon }] = await Promise.all([
    getTranslation(locale, "destination-page"),
    getTranslation(locale, "common"),
  ]);

  const currentYear = new Date().getFullYear();
  const brandName = tCommon("site.name");
  const title = buildDocumentTitle(
    t("passportIndexPage.meta.title", { year: currentYear }),
    brandName
  );
  const description = t("passportIndexPage.meta.description");
  const alternates = generateAlternatesMetadata(
    env.baseUrl,
    "passport",
    locale
  );
  const ogImages = defaultOpenGraphImages(brandName);

  return {
    title: { absolute: title },
    description,
    alternates,
    openGraph: {
      title,
      description,
      url: alternates.canonical,
      type: "website",
      images: ogImages,
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [`${env.baseUrl}/icon.svg`],
    },
  };
}

export default async function PassportIndexPage({
  params,
}: PassportIndexPageProps) {
  // This page's generateStaticParams returns every locale, so without this the
  // build prerenders the index against a database it cannot reach and bakes an
  // empty passport list for the whole revalidate window. With no D1 binding the
  // helper halts the static render and the page is produced per request inside
  // the Worker, where the rows are real.
  requireDatabaseBackedRender();

  const { locale } = await params;

  const [{ t }, { t: tNav }] = await Promise.all([
    getTranslation(locale, "destination-page"),
    getTranslation(locale, "navigation"),
  ]);

  let passports: PassportIndexEntry[];

  try {
    passports = await getPassportIndex(locale);
  } catch (error) {
    // Same graceful pattern as the destination catalog: an OpenNext build has
    // no D1 binding, but a Worker with the database configured must still
    // surface a real failure as a 5xx through error.tsx.
    rethrowIfDatabaseConfigured(error);
    console.error(
      `Passport index unavailable during build for locale ${locale}:`,
      error
    );
    passports = [];
  }

  const pageUrl = `${env.baseUrl}/${locale}/passport`;

  const breadcrumbJsonLd = generateBreadcrumbListJsonLd(
    generateBreadcrumbData([
      { name: tNav("breadcrumb.home"), url: `${env.baseUrl}/${locale}` },
      {
        name: tNav("breadcrumb.destinations"),
        url: `${env.baseUrl}/${locale}/d`,
      },
      { name: tNav("breadcrumb.passports"), url: pageUrl },
    ])
  );

  const collectionJsonLd = generateCollectionPageJsonLd({
    name: t("passportIndexPage.hero.heading"),
    description: t("passportIndexPage.meta.description"),
    url: pageUrl,
    items: passports.map(passport => ({
      name: passport.passportName,
      url: `${env.baseUrl}/${locale}/passport/${passport.passportCode}`,
    })),
  });

  return (
    <main id="main-content" className="min-h-screen">
      <MultipleJsonLd data={[breadcrumbJsonLd, collectionJsonLd]} />

      <PageBreadcrumb
        items={[
          { label: tNav("breadcrumb.home"), href: `/${locale}` },
          { label: tNav("breadcrumb.destinations"), href: `/${locale}/d` },
          { label: tNav("breadcrumb.passports"), isCurrentPage: true },
        ]}
        className="container mx-auto px-4 py-4"
      />

      <section className="relative isolate overflow-hidden">
        <Image
          src={PASSPORT_HUB_HERO_IMAGE}
          alt={t("passportIndexPage.hero.imageAlt")}
          fill
          priority
          sizes="100vw"
          className="-z-10 object-cover object-center"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 -z-10 bg-gradient-to-t from-slate-950/95 via-slate-950/80 to-slate-900/50"
        />

        <div className="container mx-auto px-4 py-14 sm:py-16">
          <h1 className="max-w-3xl text-3xl font-bold text-white drop-shadow-sm sm:text-4xl lg:text-5xl">
            {t("passportIndexPage.hero.heading")}
          </h1>
          <p className="mt-4 max-w-2xl text-lg text-white/85">
            {t("passportIndexPage.hero.subheading")}
          </p>
        </div>
      </section>

      <section className="container mx-auto px-4 py-12">
        <h2 className="mb-6 text-2xl font-bold">
          {t("passportIndexPage.list.title")}
        </h2>

        {passports.length === 0 ? (
          <p
            data-testid="passport-index-empty"
            className="text-muted-foreground rounded-lg border border-dashed p-8 text-center"
          >
            {t("passportIndexPage.empty")}
          </p>
        ) : (
          <ul
            data-testid="passport-index-list"
            className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3"
          >
            {passports.map(passport => (
              <li key={passport.passportCode}>
                <Link
                  href={`/${locale}/passport/${passport.passportCode}`}
                  data-testid="passport-index-card"
                  data-passport={passport.passportCode}
                  className="hover:border-primary/50 block h-full rounded-xl border p-4 transition-all hover:shadow-md"
                >
                  <div className="mb-2 flex items-center gap-2 font-semibold">
                    <CountryFlag code={passport.passportCode} />
                    {passport.passportName}
                  </div>
                  <div className="flex items-center justify-between text-sm">
                    <span className="text-muted-foreground">
                      {t("passportIndexPage.card.mobilityLabel")}:{" "}
                      {passport.mobilityScore}
                      {" · "}
                      {t("passportIndexPage.card.destinationsTemplate", {
                        count: passport.destinationCount,
                      })}
                    </span>
                    <span className="text-primary inline-flex items-center gap-1 text-sm font-medium">
                      {t("passportIndexPage.card.viewHub")}
                      <ArrowRight className="h-3.5 w-3.5 rtl:-scale-x-100" />
                    </span>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </main>
  );
}
