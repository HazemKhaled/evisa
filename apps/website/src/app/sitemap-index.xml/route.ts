import { languages } from "@/app/i18n/settings";
import { env, isPreview } from "@/lib/consts";
import { SITEMAP_CONTENT_TYPE } from "@/lib/sitemap/xml";

export const revalidate = 86400; // Revalidate every day

export function GET() {
  // A preview must not advertise sitemaps for URLs it does not own.
  if (isPreview) return new Response("Not Found", { status: 404 });
  const base = env.baseUrl;

  const sitemaps: string[] = [
    // Static pages sitemap
    `${base}/sitemap.xml`,
    // Per-locale blog sitemaps
    ...languages.map(lang => `${base}/${lang}/blog/sitemap.xml`),
    // Per-locale destination sitemaps
    ...languages.map(lang => `${base}/${lang}/d/sitemap.xml`),
    // Per-locale passport hub sitemaps
    ...languages.map(lang => `${base}/${lang}/passport/sitemap.xml`),
  ];

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${sitemaps.map(url => `  <sitemap>\n    <loc>${url}</loc>\n  </sitemap>`).join("\n")}
</sitemapindex>`;

  return new Response(xml, {
    headers: { "Content-Type": SITEMAP_CONTENT_TYPE },
  });
}
