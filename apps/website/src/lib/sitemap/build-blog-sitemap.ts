import { languages } from "@/app/i18n/settings";
import { env } from "@/lib/consts";
import type { BlogPostData } from "@/lib/types/blog";

import { getBlogPostsForSitemap } from "./loaders";
import type { SitemapUrlEntry } from "./xml";

function postDate(post: BlogPostData): Date {
  return new Date(post.lastUpdated || post.publishedAt);
}

function maxDate(dates: Date[]): Date | undefined {
  if (dates.length === 0) return undefined;
  return new Date(Math.max(...dates.map(d => d.getTime())));
}

/**
 * Build blog sitemap entries for a single locale.
 * Tags are included only when they have ≥1 post in that locale.
 */
export async function buildBlogSitemapEntries(
  locale: string
): Promise<SitemapUrlEntry[]> {
  const baseUrl = env.baseUrl;
  const blogPosts = await getBlogPostsForSitemap(locale);

  const allLocaleBlogData = await Promise.all(
    languages.map(async lang => ({
      locale: lang,
      posts: await getBlogPostsForSitemap(lang),
    }))
  );

  const urls: SitemapUrlEntry[] = [];

  const blogIndexAlternates: Record<string, string> = {};
  languages.forEach(lang => {
    blogIndexAlternates[lang] = `${baseUrl}/${lang}/blog`;
  });

  const indexLastModified =
    maxDate(blogPosts.map(postDate)) ??
    maxDate(allLocaleBlogData.flatMap(({ posts }) => posts.map(postDate)));

  urls.push({
    loc: `${baseUrl}/${locale}/blog`,
    lastModified: indexLastModified,
    changeFrequency: "daily",
    priority: 0.8,
    alternates: blogIndexAlternates,
  });

  blogPosts.forEach(post => {
    const postAlternates: Record<string, string> = {};

    allLocaleBlogData.forEach(({ locale: lang, posts: langPosts }) => {
      const equivalentPost = langPosts.find(p => p.slug === post.slug);
      if (equivalentPost) {
        postAlternates[lang] = `${baseUrl}/${lang}/blog/${equivalentPost.slug}`;
      }
    });

    if (postAlternates[locale]) {
      urls.push({
        loc: `${baseUrl}/${locale}/blog/${post.slug}`,
        lastModified: postDate(post),
        changeFrequency: "monthly",
        priority: 0.6,
        alternates: postAlternates,
      });
    }
  });

  const tagsWithPosts = new Map<string, Date[]>();
  blogPosts.forEach(post => {
    post.tags?.forEach(tag => {
      if (!tag) return;
      const dates = tagsWithPosts.get(tag) ?? [];
      dates.push(postDate(post));
      tagsWithPosts.set(tag, dates);
    });
  });

  for (const [tag, dates] of tagsWithPosts) {
    // Only emit tags that have ≥1 post in this locale (guaranteed by the map).
    const tagAlternates: Record<string, string> = {};

    allLocaleBlogData.forEach(({ locale: lang, posts: langPosts }) => {
      const tagExists = langPosts.some(post => post.tags?.includes(tag));
      if (tagExists) {
        tagAlternates[lang] =
          `${baseUrl}/${lang}/blog/t/${encodeURIComponent(tag)}`;
      }
    });

    if (!tagAlternates[locale]) continue;

    urls.push({
      loc: `${baseUrl}/${locale}/blog/t/${encodeURIComponent(tag)}`,
      lastModified: maxDate(dates),
      changeFrequency: "weekly",
      priority: 0.5,
      alternates: tagAlternates,
    });
  }

  return urls;
}
