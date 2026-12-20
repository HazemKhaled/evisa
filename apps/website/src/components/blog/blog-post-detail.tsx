import { cn } from "@repo/utils";
import Image from "next/image";
import Link from "next/link";

import { getTranslation } from "@/app/i18n";
import { PageBreadcrumb } from "@/components/ui/page-breadcrumb";
import { resolveTagLinkHref } from "@/lib/seo-metadata";
import {
  type BlogPostData,
  getIndexableTagsForLocale,
} from "@/lib/services/blog-service";
import { humanizeTagSlug } from "@/lib/utils/tag-slug";

import { BlogMarkdownContent } from "./blog-markdown-content";
import { BlogPostCard } from "./blog-post-card";

interface BlogPostDetailProps {
  post: BlogPostData;
  locale: string;
  className?: string;
  relatedPosts?: BlogPostData[];
  /**
   * Contextual link to the passport hub, set only for posts that are about
   * passports. Undefined renders nothing.
   */
  passportHubHref?: string;
}

export async function BlogPostDetail({
  post,
  locale,
  className,
  relatedPosts = [],
  passportHubHref,
}: BlogPostDetailProps) {
  // Parallel fetch: both translations and the indexable tag set
  const [{ t }, { t: tNav }, indexableTags] = await Promise.all([
    getTranslation(locale, "blog"),
    getTranslation(locale, "navigation"),
    getIndexableTagsForLocale(locale),
  ]);

  return (
    <article
      className={cn("mx-auto max-w-4xl", className)}
      aria-labelledby="article-title"
      aria-describedby="article-description"
    >
      {/* Breadcrumb Navigation */}
      <PageBreadcrumb
        items={[
          { label: tNav("breadcrumb.home"), href: `/${locale}` },
          { label: tNav("breadcrumb.blog"), href: `/${locale}/blog` },
          { label: post.title, isCurrentPage: true },
        ]}
        className="mb-6"
      />

      {/* Article header */}
      <header className="mb-8">
        {/* Featured image */}
        <div className="relative mb-6 aspect-video overflow-hidden rounded-lg">
          <Image
            src={post.image}
            alt={post.title}
            fill
            className="object-cover"
            priority
            sizes="(max-width: 1024px) 100vw, 1024px"
          />
        </div>

        {/* Meta badges */}
        <div className="mb-6 flex flex-wrap gap-3">
          {/* Destinations */}
          {post.destinations && post.destinations.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {post.destinations.map(destination => (
                <Link
                  key={destination}
                  href={`/${locale}/d/${destination}/blog`}
                  className="inline-flex items-center rounded-full bg-blue-100 px-3 py-1 text-sm font-medium text-blue-800 transition-colors hover:bg-blue-200"
                  aria-label={t("aria.viewPostsFor", { destination })}
                >
                  📍 {destination}
                </Link>
              ))}
            </div>
          )}
        </div>

        {/* Title */}
        <h1
          id="article-title"
          className="mb-4 text-4xl leading-tight font-bold text-gray-900 sm:text-5xl"
        >
          {post.title}
        </h1>

        {/* Description */}
        <p
          id="article-description"
          className="mb-6 text-xl leading-relaxed text-gray-600"
        >
          {post.description}
        </p>

        {/* Author and date info */}
        <div className="flex flex-wrap items-center gap-4 border-b border-gray-200 pb-6 text-sm text-gray-500">
          <div className="flex items-center">
            <span className="font-medium">{post.author}</span>
          </div>

          <div className="flex items-center">
            <time dateTime={post.publishedAt}>
              📅{" "}
              {new Date(post.publishedAt).toLocaleDateString(locale, {
                year: "numeric",
                month: "long",
                day: "numeric",
              })}
            </time>
          </div>

          {/* Last updated */}
          {post.lastUpdated && post.lastUpdated !== post.publishedAt && (
            <div className="flex items-center">
              <span>
                {t("metadata.updated")}:{" "}
                {new Date(post.lastUpdated).toLocaleDateString(locale, {
                  year: "numeric",
                  month: "long",
                  day: "numeric",
                })}
              </span>
            </div>
          )}
        </div>
      </header>

      {/* Article content */}
      <BlogMarkdownContent
        content={post.content}
        locale={locale}
        className="mb-12"
      />

      {/* Article footer */}
      <footer className="border-t border-gray-200 pt-8">
        {/* Tags */}
        {post.tags && post.tags.length > 0 && (
          <div className="mb-8">
            <h3 className="mb-4 text-lg font-semibold text-gray-900">
              {t("content.tags")}
            </h3>
            <div className="flex flex-wrap gap-2">
              {post.tags.map(tag => {
                const href = resolveTagLinkHref(tag, locale, indexableTags);
                const label = post.tagLabels?.[tag] ?? humanizeTagSlug(tag);

                if (!href) {
                  return (
                    <span
                      key={tag}
                      className="inline-flex items-center rounded-full bg-gray-100 px-4 py-2 text-sm font-medium text-gray-700"
                    >
                      #{label}
                    </span>
                  );
                }

                return (
                  <Link
                    key={tag}
                    href={href}
                    className="inline-flex items-center rounded-full bg-gray-100 px-4 py-2 text-sm font-medium text-gray-700 transition-colors hover:bg-gray-200"
                    aria-label={t("aria.viewPostsTagged", { tag: label })}
                  >
                    #{label}
                  </Link>
                );
              })}
            </div>
          </div>
        )}

        {/* Contextual link into the passport hub, only on posts about passports */}
        {passportHubHref && (
          <div className="mb-8 rounded-xl border border-blue-100 bg-blue-50/60 p-5">
            <Link
              href={passportHubHref}
              className="font-medium text-blue-700 underline-offset-4 hover:underline"
            >
              {t("passportHubLink")}
            </Link>
          </div>
        )}

        {/* Related articles */}
        {relatedPosts.length > 0 && (
          <div className="mb-8">
            <h3 className="mb-6 text-2xl font-bold text-gray-900">
              {t("content.relatedArticles")}
            </h3>
            <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
              {relatedPosts.map(post => (
                <BlogPostCard key={post.slug} post={post} locale={locale} />
              ))}
            </div>
          </div>
        )}

        {/* Navigation back */}
        <div className="text-center">
          <Link
            href={`/${locale}/blog`}
            className="inline-flex items-center rounded-lg bg-blue-600 px-6 py-3 text-white transition-colors hover:bg-blue-700"
            aria-label={t("aria.returnToBlogListing")}
          >
            {t("navigation.backToBlog")}
          </Link>
        </div>
      </footer>
    </article>
  );
}
