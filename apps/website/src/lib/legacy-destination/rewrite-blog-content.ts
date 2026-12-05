import { resolveLegacyDestinationPath } from "./resolve-legacy-path";
import { SLUG_TO_LABEL } from "./slug-to-iso2";

/** Keep in sync with apps/website/src/app/i18n/settings.ts */
const LANGUAGES = ["en", "es", "ar", "pt", "ru", "de", "fr", "it"] as const;

/** Blog slugs that do not exist and should have their links removed. */
export const REMOVED_BLOG_SLUGS = new Set([
  "business-travel-guide",
  "visa-document-checklist",
]);

const MARKDOWN_LINK_RE = /\[([^\]]*)\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g;
const HTML_HREF_RE =
  /(<a\b[^>]*\bhref=["'])([^"']+)(["'][^>]*>)([\s\S]*?)(<\/a>)/gi;
const PATH_LIKE_RE = /^\/(?:[a-z]{2}\/)?(?:d|blog)(?:\/|$)/i;

export interface LinkRewrite {
  oldHref: string;
  newHref: string | null;
  oldText?: string;
  newText?: string;
  action: "rewrite" | "unlink";
}

export interface ContentRewriteResult {
  content: string;
  changes: LinkRewrite[];
}

function labelForRawPath(path: string): string | null {
  const slugMatch = path.match(/\/d\/([a-z][a-z0-9-]*)(?:\/|$)/);
  if (slugMatch) {
    return SLUG_TO_LABEL[slugMatch[1]] ?? null;
  }
  const alpha3Match = path.match(/\/d\/([A-Za-z]{3})(?:\/|$)/);
  if (alpha3Match) {
    const code = alpha3Match[1].toUpperCase();
    // Prefer a known slug label when the alpha-3 maps to one we care about.
    const byCode: Record<string, string> = {
      JPN: "Japan",
      KOR: "South Korea",
      SAU: "Saudi Arabia",
      ARE: "United Arab Emirates",
      USA: "United States",
      GBR: "United Kingdom",
      EGY: "Egypt",
      PAK: "Pakistan",
      CAN: "Canada",
      EU: "Schengen Area",
    };
    return byCode[code] ?? code;
  }
  return null;
}

function rewriteHref(
  href: string,
  locale: string
): { href: string | null; action: "rewrite" | "unlink" | "keep" } {
  const trimmed = href.trim();
  if (!trimmed.startsWith("/") || trimmed.startsWith("//")) {
    return { href: trimmed, action: "keep" };
  }

  // Missing blog posts → unlink
  const blogSlugMatch = trimmed.match(
    /^(?:\/[a-z]{2})?\/blog\/([a-z0-9-]+)\/?$/
  );
  if (blogSlugMatch && REMOVED_BLOG_SLUGS.has(blogSlugMatch[1])) {
    return { href: null, action: "unlink" };
  }

  const isDestOrBlog = /^(?:\/[a-z]{2})?\/(?:d|blog)(?:\/|$)/.test(trimmed);
  if (!isDestOrBlog) {
    return { href: trimmed, action: "keep" };
  }

  const hasLocale = LANGUAGES.some(
    lang => trimmed === `/${lang}` || trimmed.startsWith(`/${lang}/`)
  );
  const pathForResolve = hasLocale ? trimmed : `/${locale}${trimmed}`;

  const resolved = resolveLegacyDestinationPath(pathForResolve, {
    fallbackLocale: locale,
    locales: LANGUAGES,
  });

  if (resolved) {
    return { href: resolved.pathname, action: "rewrite" };
  }

  if (!hasLocale) {
    return { href: `/${locale}${trimmed}`, action: "rewrite" };
  }

  return { href: trimmed, action: "keep" };
}

function maybeHumanizeAnchor(
  text: string,
  oldHref: string,
  newHref: string | null
): string | undefined {
  const trimmed = text.trim();
  if (!PATH_LIKE_RE.test(trimmed) && trimmed !== oldHref.trim()) {
    return undefined;
  }
  if (!newHref) {
    // Unlinked — keep a readable label if the text was a path.
    return labelForRawPath(oldHref) ?? trimmed.replace(/^\//, "");
  }
  const fromOld = labelForRawPath(oldHref);
  const fromNew = labelForRawPath(newHref);
  return fromOld ?? fromNew ?? undefined;
}

/**
 * Idempotent markdown/HTML link rewrite for blog_posts_i18n.content.
 * Does not invent new articles; removes links to known-missing posts.
 */
export function rewriteBlogContentLinks(
  content: string,
  locale: string
): ContentRewriteResult {
  const changes: LinkRewrite[] = [];
  let next = content;

  next = next.replace(MARKDOWN_LINK_RE, (full, text: string, href: string) => {
    const result = rewriteHref(href, locale);
    if (result.action === "keep") {
      return full;
    }
    if (result.action === "unlink") {
      const newText = maybeHumanizeAnchor(text, href, null) ?? text;
      changes.push({
        oldHref: href,
        newHref: null,
        oldText: text,
        newText,
        action: "unlink",
      });
      return newText;
    }
    const newHref = result.href;
    if (!newHref || newHref === href) {
      return full;
    }
    const newText = maybeHumanizeAnchor(text, href, newHref);
    changes.push({
      oldHref: href,
      newHref,
      oldText: text,
      newText,
      action: "rewrite",
    });
    if (newText !== undefined && newText !== text) {
      return `[${newText}](${newHref})`;
    }
    return `[${text}](${newHref})`;
  });

  next = next.replace(
    HTML_HREF_RE,
    (
      full,
      open: string,
      href: string,
      mid: string,
      text: string,
      close: string
    ) => {
      const result = rewriteHref(href, locale);
      if (result.action === "keep") {
        return full;
      }
      if (result.action === "unlink") {
        const newText = maybeHumanizeAnchor(text, href, null) ?? text;
        changes.push({
          oldHref: href,
          newHref: null,
          oldText: text,
          newText,
          action: "unlink",
        });
        return newText;
      }
      const newHref = result.href;
      if (!newHref || newHref === href) {
        return full;
      }
      const newText = maybeHumanizeAnchor(text, href, newHref);
      changes.push({
        oldHref: href,
        newHref,
        oldText: text,
        newText,
        action: "rewrite",
      });
      if (newText !== undefined && newText !== text) {
        return `${open}${newHref}${mid}${newText}${close}`;
      }
      return `${open}${newHref}${mid}${text}${close}`;
    }
  );

  return { content: next, changes };
}
