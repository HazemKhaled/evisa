import { languages } from "@/app/i18n/settings";
import { isPreview } from "@/lib/consts";
import { buildPassportSitemapEntries } from "@/lib/sitemap/build-passport-sitemap";
import {
  sitemapEntriesToXml,
  sitemapUnavailableResponse,
  xmlResponse,
} from "@/lib/sitemap/xml";

export const revalidate = 86400;

interface RouteParams {
  params: Promise<{ locale: string }>;
}

export async function GET(_request: Request, { params }: RouteParams) {
  // A preview must not advertise sitemaps for URLs it does not own.
  if (isPreview) return new Response("Not Found", { status: 404 });
  const { locale } = await params;

  if (!languages.includes(locale)) {
    return new Response("Not Found", { status: 404 });
  }

  try {
    const entries = await buildPassportSitemapEntries(locale);
    return xmlResponse(sitemapEntriesToXml(entries));
  } catch (error) {
    console.error(`[sitemap p] failed for locale=${locale}`, error);
    return sitemapUnavailableResponse();
  }
}
