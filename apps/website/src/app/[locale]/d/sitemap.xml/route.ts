import { languages } from "@/app/i18n/settings";
import { buildDestinationSitemapEntries } from "@/lib/sitemap/build-destination-sitemap";
import { sitemapEntriesToXml, xmlResponse } from "@/lib/sitemap/xml";

export const revalidate = 86400;

interface RouteParams {
  params: Promise<{ locale: string }>;
}

export async function GET(_request: Request, { params }: RouteParams) {
  const { locale } = await params;

  if (!languages.includes(locale)) {
    return new Response("Not Found", { status: 404 });
  }

  try {
    const entries = await buildDestinationSitemapEntries(locale);
    return xmlResponse(sitemapEntriesToXml(entries));
  } catch (error) {
    console.error(`[sitemap d] failed for locale=${locale}`, error);
    return new Response("Sitemap unavailable", {
      status: 500,
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
        "Cache-Control": "no-store",
      },
    });
  }
}
