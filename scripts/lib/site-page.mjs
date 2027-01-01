/**
 * Reads the public site: sitemap discovery and article parsing.
 * Shared by scripts/content-audit.mjs and scripts/content-fix.mjs.
 */

const UA =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Safari/537.36";

/** @param {string} url @returns {Promise<string>} */
export async function get(url) {
  const response = await fetch(url, { headers: { "user-agent": UA } });
  if (!response.ok) throw new Error(`${response.status} ${url}`);
  return response.text();
}

/** @param {string} xml @returns {string[]} */
export function locs(xml) {
  return [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map(match =>
    match[1].trim()
  );
}

/** @param {string} text @returns {string} */
export function decode(text) {
  return text
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#x27;|&#39;/g, "'")
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) =>
      String.fromCodePoint(parseInt(hex, 16))
    )
    .replace(/&#(\d+);/g, (_, dec) => String.fromCodePoint(Number(dec)));
}

/**
 * Converts the rendered article body back to the markdown shape the rules read.
 * Links lose their href on purpose: this is a reading view for the checker, not
 * something to publish. Publishing patches the stored markdown through the MCP.
 *
 * @param {string} html
 * @returns {string}
 */
export function toMarkdown(html) {
  const text = html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<svg[\s\S]*?<\/svg>/gi, " ")
    .replace(/<h1[^>]*>([\s\S]*?)<\/h1>/gi, (_, inner) => `\n# ${inner}\n`)
    .replace(/<h2[^>]*>([\s\S]*?)<\/h2>/gi, (_, inner) => `\n## ${inner}\n`)
    .replace(/<h3[^>]*>([\s\S]*?)<\/h3>/gi, (_, inner) => `\n### ${inner}\n`)
    .replace(/<h4[^>]*>([\s\S]*?)<\/h4>/gi, (_, inner) => `\n#### ${inner}\n`)
    .replace(/<li[^>]*>/gi, "\n- ")
    .replace(/<\/(p|ul|ol|table|blockquote|div)>/gi, "\n")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<[^>]+>/g, "");
  return decode(text)
    .split("\n")
    .map(line => line.replace(/[ \t]+/g, " ").trim())
    .filter(Boolean)
    .join("\n");
}

/** @param {string} html @param {RegExp} pattern @returns {string} */
export function pick(html, pattern) {
  const match = html.match(pattern);
  return match ? decode(match[1]).trim() : "";
}

/**
 * @param {string} html
 * @returns {{ title: string, description: string, metaKeywords: string, content: string }}
 */
export function parsePage(html) {
  const article =
    html.match(
      /<article class="prose prose-lg max-w-none">([\s\S]*?)<\/article>/
    ) ??
    html.match(
      /<div class="prose prose-lg blog-prose max-w-none mb-12">([\s\S]*?)<\/div>/
    );
  return {
    title:
      pick(html, /<h1[^>]*id="article-title"[^>]*>([\s\S]*?)<\/h1>/) ||
      pick(html, /<title>([\s\S]*?)<\/title>/),
    description: pick(
      html,
      /<p[^>]*id="article-description"[^>]*>([\s\S]*?)<\/p>/
    ),
    metaKeywords: pick(html, /<meta[^>]*name="keywords"[^>]*content="([^"]*)"/),
    content: toMarkdown(article ? article[1] : ""),
  };
}

/** @param {string} url @returns {string} */
export function slugOf(url) {
  return url.replace(/\/$/, "").split("/").pop() ?? "";
}

/** @param {string} url @returns {string} */
export function localeOf(url) {
  return url.split("/")[3] ?? "";
}

/** @param {string} base @returns {Promise<{ locale: string, urls: string[] }[]>} */
export async function blogSitemaps(base) {
  const index = await get(`${base}/sitemap-index.xml`);
  const sitemaps = locs(index).filter(url => url.includes("/blog/sitemap.xml"));
  const groups = [];
  for (const sitemap of sitemaps) {
    groups.push({
      locale: localeOf(sitemap),
      urls: locs(await get(sitemap)),
    });
  }
  return groups;
}

/**
 * How much of `text` also appears in `reference`, by five-word shingles.
 * A translation sits well below 0.5; a page that was never translated sits near 1.
 *
 * @param {string} text
 * @param {string} reference
 * @returns {number}
 */
export function shingleOverlap(text, reference) {
  const shingles = value => {
    const words = value
      .toLowerCase()
      .replace(/[^\p{L}\p{N}]+/gu, " ")
      .split(" ")
      .filter(Boolean);
    const set = new Set();
    for (let index = 0; index + 5 <= words.length; index += 1) {
      set.add(words.slice(index, index + 5).join(" "));
    }
    return set;
  };
  const a = shingles(text);
  const b = shingles(reference);
  if (a.size === 0) return 0;
  let shared = 0;
  for (const shingle of a) if (b.has(shingle)) shared += 1;
  return shared / a.size;
}
