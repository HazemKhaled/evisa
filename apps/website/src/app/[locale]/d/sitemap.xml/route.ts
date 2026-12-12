import { languages } from "@/app/i18n/settings";
import { BLOG_AVAILABILITY_REVALIDATE_SECONDS } from "@/lib/cache-policy";
import { buildDestinationSitemapEntries } from "@/lib/sitemap/build-destination-sitemap";
import { sitemapEntriesToXml, xmlResponse } from "@/lib/sitemap/xml";

// Destination sitemap includes destination blog URLs, so it must match the
// availability tier (see @/lib/cache-policy). A destination blog URL removed
// from the database would otherwise be advertised in this sitemap for 24 h
// while the detail page (or lack thereof) could be cached 30 days.
export const revalidate = BLOG_AVAILABILITY_REVALIDATE_SECONDS;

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
