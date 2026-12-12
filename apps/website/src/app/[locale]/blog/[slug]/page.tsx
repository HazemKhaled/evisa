import { type Metadata } from "next";
import { notFound } from "next/navigation";

import { getTranslation } from "@/app/i18n";
import { BlogPostDetail } from "@/components/blog/blog-post-detail";
import { MultipleJsonLd } from "@/components/json-ld";
import { StaticPageLayout } from "@/components/static-page-layout";
import { BLOG_AVAILABILITY_REVALIDATE_SECONDS } from "@/lib/cache-policy";
import { env } from "@/lib/consts";
import {
  generateArticleJsonLd,
  generateBlogPostJsonLd,
  generateBreadcrumbData,
  generateBreadcrumbListJsonLd,
} from "@/lib/json-ld";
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

// Route segment on the availability tier (see @/lib/cache-policy): this page
// can render a 404 for a slug the database has since published, so the cached
// response must never outlive the 1-hour availability window. This `revalidate`
// was 2592000 (30 days) and produced the stale-negative 404 of HAZ-145.
export const revalidate = BLOG_AVAILABILITY_REVALIDATE_SECONDS;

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
    return {
      title: t("meta.post_not_found"),
      description: t("meta.post_not_found_description"),
      robots: { index: false, follow: false },
      alternates: { canonical: null },
    };
  }

  let availableLocales: string[];
  try {
    availableLocales = await getPublishedLocalesForBlogSlug(slug);
  } catch (error) {
    // Preview/CI omit DATABASE_URL; emit only the current locale rather than
    // inventing alternates that 404. Production surfaces DB failures as 5xx.
    if (!process.env.DATABASE_URL) {
      availableLocales = [locale];
    } else {
      throw error;
    }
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
          />
        </main>
      </StaticPageLayout>
    </>
  );
}
