import { type Metadata } from "next";
import { unstable_noStore } from "next/cache";
import { notFound } from "next/navigation";

import { getTranslation } from "@/app/i18n";
import { BlogPostDetail } from "@/components/blog/blog-post-detail";
import { MultipleJsonLd } from "@/components/json-ld";
import { StaticPageLayout } from "@/components/static-page-layout";
import { env } from "@/lib/consts";
import { rethrowIfDatabaseConfigured } from "@/lib/database-render";
import {
  generateArticleJsonLd,
  generateBlogPostJsonLd,
  generateBreadcrumbData,
  generateBreadcrumbListJsonLd,
} from "@/lib/json-ld";
import { notFoundMetadata } from "@/lib/metadata/page-metadata";
import {
  buildDocumentTitle,
  resolveOpenGraphImages,
  resolveTwitterImages,
} from "@/lib/seo-metadata";
import {
  getAllBlogPostSlugsLimited,
  getBlogPost,
  getPublishedLocalesForBlogSlug,
  getRelatedBlogPostsOptimized,
} from "@/lib/services/blog-service";
import { generateAlternatesMetadata } from "@/lib/utils";

interface BlogPostProps {
  params: Promise<{ locale: string; slug: string }>;
}

/**
 * App Router writes `notFound()` as a cached `type: "app"` entry with
 * `meta.status: 404`. `cachePagesNotFound` only skips Pages Router
 * `type: "notFound"` rows, so a miss would otherwise stay a HIT for the
 * 30-day page TTL. Opt this render out of that cache.
 */
function skipCachingBlogMiss(): void {
  unstable_noStore();
}

export const revalidate = 2592000; // Revalidate every 30 days

// Generate static params for recent blog posts (10 per language) across all locales
// Limits SSG prerendering to prevent build time explosion
// Older posts will be rendered on-demand with ISR
export async function generateStaticParams(): Promise<
  { locale: string; slug: string }[]
> {
  try {
    // Prerender recent 10 posts per language (8 languages = 80 pages max)
    return await getAllBlogPostSlugsLimited(10);
  } catch (error) {
    console.error("Error generating static params for blog posts:", error);
    return [];
  }
}

export async function generateMetadata({
  params,
}: BlogPostProps): Promise<Metadata> {
  const { locale, slug } = await params;
  const [{ t }, { t: tCommon }] = await Promise.all([
    getTranslation(locale, "blog"),
    getTranslation(locale, "common"),
  ]);

  const blogPost = await getBlogPost(slug, locale);

  if (!blogPost) {
    skipCachingBlogMiss();
    return notFoundMetadata(
      t("meta.post_not_found"),
      t("meta.post_not_found_description")
    );
  }

  let availableLocales: string[];
  try {
    availableLocales = await getPublishedLocalesForBlogSlug(slug);
  } catch (error) {
    // Builds have no D1 binding, so emit only the current locale rather than
    // inventing alternates that 404. A configured Worker surfaces DB failures as 5xx.
    rethrowIfDatabaseConfigured(error);
    availableLocales = [locale];
  }

  if (availableLocales.length === 0) {
    availableLocales = [locale];
  }

  const alternates = generateAlternatesMetadata(
    env.baseUrl,
    `blog/${slug}`,
    locale,
    availableLocales
  );
  const brandName = tCommon("site.name");
  const documentTitle = buildDocumentTitle(blogPost.title, brandName);
  const ogImages = resolveOpenGraphImages(blogPost.image, blogPost.title);

  return {
    title: { absolute: documentTitle },
    description: blogPost.description,
    keywords: blogPost.tags?.join(", "),
    authors: blogPost.author ? [{ name: blogPost.author }] : undefined,
    alternates,
    openGraph: {
      title: documentTitle,
      description: blogPost.description,
      images: ogImages,
      type: "article",
      publishedTime: blogPost.publishedAt,
      modifiedTime: blogPost.lastUpdated,
      tags: blogPost.tags,
      url: alternates.canonical,
    },
    twitter: {
      card: "summary_large_image",
      title: documentTitle,
      description: blogPost.description,
      images: resolveTwitterImages(blogPost.image),
    },
  };
}

export default async function BlogPost({ params }: BlogPostProps) {
  const { locale, slug } = await params;

  // Parallel fetch: translations and blog post data
  const [{ t }, { t: tNav }, blogPost] = await Promise.all([
    getTranslation(locale, "pages"),
    getTranslation(locale, "navigation"),
    getBlogPost(slug, locale),
  ]);

  if (!blogPost) {
    skipCachingBlogMiss();
    notFound();
  }

  // Get related posts using optimized database query
  const relatedPosts = await getRelatedBlogPostsOptimized(
    slug,
    blogPost.destinations || [],
    blogPost.tags || [],
    locale,
    3
  );

  const baseUrl = env.baseUrl;
  const postUrl = `${baseUrl}/${locale}/blog/${slug}`;

  // Contextual link to the passport hub. A post that names passport countries
  // links straight to the matching hub; one that talks about passports without
  // naming a country links to the hub index; every other post gets nothing, so
  // the link stays where it is relevant instead of on every article.
  const passportCodes = (blogPost.passports ?? [])
    .map(code => code?.trim().toUpperCase())
    .filter((code): code is string => Boolean(code) && /^[A-Z]{2}$/.test(code));
  const discussesPassports =
    passportCodes.length > 0 ||
    blogPost.tags.some(tag => /passport/i.test(tag)) ||
    /passport|جواز/i.test(`${blogPost.title} ${blogPost.description}`);
  const passportHubHref = discussesPassports
    ? `/${locale}/passport${passportCodes[0] ? `/${passportCodes[0]}` : ""}`
    : undefined;

  // Generate JSON-LD for the blog post
  const articleData = generateBlogPostJsonLd(blogPost, locale, baseUrl, t);
  const articleJsonLd = generateArticleJsonLd(articleData);

  const breadcrumbData = generateBreadcrumbData([
    { name: tNav("breadcrumb.home"), url: `${baseUrl}/${locale}` },
    { name: tNav("breadcrumb.blog"), url: `${baseUrl}/${locale}/blog` },
    { name: blogPost.title, url: postUrl },
  ]);
  const breadcrumbJsonLd = generateBreadcrumbListJsonLd(breadcrumbData);

  return (
    <>
      <MultipleJsonLd data={[articleJsonLd, breadcrumbJsonLd]} />
      <StaticPageLayout>
        <main id="main-content" aria-label={`Blog Post - ${blogPost.title}`}>
          <BlogPostDetail
            post={blogPost}
            locale={locale}
            relatedPosts={relatedPosts}
            passportHubHref={passportHubHref}
          />
        </main>
      </StaticPageLayout>
    </>
  );
}
