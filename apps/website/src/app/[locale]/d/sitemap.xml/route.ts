import { languages } from "@/app/i18n/settings";
import { buildDestinationSitemapEntries } from "@/lib/sitemap/build-destination-sitemap";
import { sitemapEntriesToXml, xmlResponse } from "@/lib/sitemap/xml";

export const revalidate = 86400;

interface RouteParams {
  params: Promise<{ locale: string }>;
}

export async function GET(_request: Request, { params }: RouteParams) {
  try {
    const { locale } = await params;

    if (!languages.includes(locale)) {
      return new Response("Not Found", { status: 404 });
    }

    const entries = await buildDestinationSitemapEntries(locale);
    return xmlResponse(sitemapEntriesToXml(entries));
  } catch (error) {
    const message =
      error instanceof Error
        ? `${error.name}: ${error.message}\n${error.stack ?? ""}`
        : String(error);
    console.error("[sitemap destination]", error);
    return new Response(message, {
      status: 500,
      headers: { "Content-Type": "text/plain; charset=utf-8" },
    });
  }
}
