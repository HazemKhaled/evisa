import "../globals.css";

import { DirectionProvider } from "@repo/ui";
import { cn } from "@repo/utils";
import type { Metadata, Viewport } from "next";
import { Cairo, Geist_Mono } from "next/font/google";
import Link from "next/link";
import { notFound } from "next/navigation";

import { ConsentGate } from "@/components/consent/consent-gate";
import { DeferredThirdParties } from "@/components/deferred-third-parties";
import { JsonLd } from "@/components/json-ld";
import { Footer, Header } from "@/components/layout";
import { WebMcpDeclarative } from "@/components/webmcp-declarative";
import { env, isPreview } from "@/lib/consts";
import {
  generateOrganizationData,
  generateOrganizationJsonLd,
  generateWebSiteData,
  generateWebSiteJsonLd,
} from "@/lib/json-ld";
import { generateAlternatesMetadata, getTextDirection } from "@/lib/utils";

import { getTranslation } from "../i18n";
import {
  getLocaleWithRegion,
  isSupportedLocale,
  languages,
} from "../i18n/settings";

// Cairo font for Arabic, English, and other supported languages
const cairo = Cairo({
  variable: "--font-cairo",
  subsets: ["latin", "arabic"],
  // Only weights used in UI — full 200–900 range was shipping unused font bytes.
  weight: ["400", "500", "600", "700"],
  display: "swap",
});

// Geist Mono for code and monospace text
const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
  display: "swap",
});

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
};

export function generateStaticParams(): { locale: string }[] {
  return languages.map(locale => ({ locale }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  if (!isSupportedLocale(locale)) {
    notFound();
  }
  const { t } = await getTranslation(locale, "common");
  const alternates = generateAlternatesMetadata(env.baseUrl, "", locale);

  const brandName = t("site.name");

  return {
    // Previews serve the same pages on a host search engines must not index.
    robots: isPreview ? { index: false, follow: false } : undefined,
    title: {
      template: `%s | ${brandName}`,
      default: brandName,
    },
    description: t("site.description"),
    keywords: t("site.keywords").split(", "),
    alternates,
    icons: {
      icon: [
        { url: "/favicon.ico", sizes: "32x32", type: "image/x-icon" },
        { url: "/icon.svg", type: "image/svg+xml" },
      ],
      shortcut: "/favicon.ico",
      apple: "/apple-icon.png",
    },
    openGraph: {
      type: "website",
      locale: getLocaleWithRegion(locale),
      title: t("site.ogTitle"),
      description: t("site.ogDescription"),
      siteName: brandName,
      url: alternates.canonical,
      images: [
        {
          url: `${env.baseUrl}/icon.svg`,
          width: 1200,
          height: 630,
          alt: brandName,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title: t("site.twitterTitle"),
      description: t("site.twitterDescription"),
      images: [`${env.baseUrl}/icon.svg`],
    },
  };
}

export default async function LocaleLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  // `[locale]` is a dynamic segment, so it also catches segments that are not
  // locales at all (`/api/d/CY`, `/foo/bar`). Reject those before any data is
  // read: rendering them used to throw "Invalid language tag" inside
  // localeCompare and run the request to the Worker's CPU limit (~32s, 503).
  if (!isSupportedLocale(locale)) {
    notFound();
  }
  const direction = getTextDirection(locale);
  const [{ t }, { t: tCommon }] = await Promise.all([
    getTranslation(locale, "pages"),
    getTranslation(locale, "common"),
  ]);

  const websiteData = generateWebSiteData(t);
  websiteData.url = `${websiteData.url}/${locale}`;
  const websiteJsonLd = generateWebSiteJsonLd(websiteData);

  const organizationData = generateOrganizationData(t);
  const organizationJsonLd = generateOrganizationJsonLd(organizationData);

  return (
    <html lang={locale} dir={direction} suppressHydrationWarning>
      <head>
        {/* Performance: Early connection hints for third-party resources */}
        {/* Impact.com uses the non-standard `value` attribute for its site-verification checker (reads raw HTML, ignores GTM-injected tags) */}
        <meta
          name="impact-site-verification"
          {...({ value: "55c7e180-12ce-4d53-a631-58eedae02cd6" } as Record<
            string,
            string
          >)}
        />
        <link
          rel="preconnect"
          href="https://images.unsplash.com"
          crossOrigin=""
        />
        <link rel="dns-prefetch" href="https://images.unsplash.com" />
        {/* dns-prefetch only for GTM — loads after idle/interaction (≤3s) */}
        {process.env.NEXT_PUBLIC_GTM_ID && (
          <link rel="dns-prefetch" href="https://www.googletagmanager.com" />
        )}
        {process.env.NEXT_PUBLIC_ADSENSE_CLIENT && (
          <link
            rel="dns-prefetch"
            href="https://pagead2.googlesyndication.com"
          />
        )}
      </head>
      <body
        className={cn(
          cairo.variable,
          geistMono.variable,
          "bg-background text-foreground min-h-screen font-sans antialiased"
        )}
      >
        <Link
          href="#main-content"
          className="focus:bg-primary focus:text-primary-foreground focus:ring-primary sr-only focus:not-sr-only focus:absolute focus:top-4 focus:z-50 focus:rounded-md focus:px-4 focus:py-2 focus:ring-2 focus:ring-offset-2 focus:outline-none ltr:focus:left-4 rtl:focus:right-4"
        >
          {tCommon("accessibility.skipToMain")}
        </Link>
        <DirectionProvider direction={direction}>
          <Header locale={locale} />
          {children}
          <Footer locale={locale} />

          <JsonLd id="json-ld-organization" data={organizationJsonLd} />
          <JsonLd id="json-ld-website" data={websiteJsonLd} />
          <WebMcpDeclarative />
        </DirectionProvider>

        {/* AdSense is gated by ConsentGate: the script only loads after the visitor
           gives consent (or is a known non-EEA region). The gate fetches the
           verdict from /api/consent client-side, keeping the page shell static. */}
        {process.env.NEXT_PUBLIC_ADSENSE_CLIENT && (
          <ConsentGate
            adsenseClient={process.env.NEXT_PUBLIC_ADSENSE_CLIENT}
            locale={locale}
          />
        )}
        <DeferredThirdParties gtmId={process.env.NEXT_PUBLIC_GTM_ID} />
      </body>
    </html>
  );
}
