import { languages } from "@/app/i18n/settings";
import { BLOG_AVAILABILITY_REVALIDATE_SECONDS } from "@/lib/cache-policy";
import { buildBlogSitemapEntries } from "@/lib/sitemap/build-blog-sitemap";
import { sitemapEntriesToXml, xmlResponse } from "@/lib/sitemap/xml";

// Sitemaps advertise blog URLs, so they expire on the availability tier: a URL
// removed from the database must leave the sitemap before a stale 404 page
// could outlive it (see @/lib/cache-policy).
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
    const entries = await buildBlogSitemapEntries(locale);
    return xmlResponse(sitemapEntriesToXml(entries));
  } catch (error) {
    console.error(`[sitemap blog] failed for locale=${locale}`, error);
    return new Response("Sitemap unavailable", {
      status: 500,
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
        "Cache-Control": "no-store",
      },
    });
  }
}
