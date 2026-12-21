export const SITEMAP_CONTENT_TYPE = "application/xml; charset=utf-8";

export interface SitemapUrlEntry {
  loc: string;
  lastModified?: Date | string;
  changeFrequency?:
    "always" | "hourly" | "daily" | "weekly" | "monthly" | "yearly" | "never";
  priority?: number;
  alternates?: Record<string, string>;
}

export function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function toLastmod(value: Date | string): string {
  const date = value instanceof Date ? value : new Date(value);
  return date.toISOString();
}

/**
 * Serialize sitemap URL entries to a urlset XML document with xhtml hreflang links.
 */
export function sitemapEntriesToXml(entries: SitemapUrlEntry[]): string {
  const body = entries
    .map(entry => {
      const lines = [`    <loc>${escapeXml(entry.loc)}</loc>`];

      if (entry.lastModified) {
        lines.push(`    <lastmod>${toLastmod(entry.lastModified)}</lastmod>`);
      }
      if (entry.changeFrequency) {
        lines.push(`    <changefreq>${entry.changeFrequency}</changefreq>`);
      }
      if (typeof entry.priority === "number") {
        lines.push(`    <priority>${entry.priority.toFixed(1)}</priority>`);
      }
      if (entry.alternates) {
        for (const [hreflang, href] of Object.entries(entry.alternates)) {
          lines.push(
            `    <xhtml:link rel="alternate" hreflang="${escapeXml(hreflang)}" href="${escapeXml(href)}" />`
          );
        }
      }

      return `  <url>\n${lines.join("\n")}\n  </url>`;
    })
    .join("\n");

  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
${body}
</urlset>`;
}

export function xmlResponse(xml: string): Response {
  return new Response(xml, {
    headers: { "Content-Type": SITEMAP_CONTENT_TYPE },
  });
}

/**
 * What a sitemap route answers when its builder throws: a plain-text 500 that
 * nothing may cache, so an "unavailable" answer is never served stale.
 */
export function sitemapUnavailableResponse(): Response {
  return new Response("Sitemap unavailable", {
    status: 500,
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "no-store",
    },
  });
}
