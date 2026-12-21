import { Suspense } from "react";

import { getTranslation } from "@/app/i18n";
import {
  BlogCatalogClient,
  type BlogCatalogTranslations,
  BlogCatalogView,
} from "@/components/blog/blog-catalog-client";
import { MultipleJsonLd } from "@/components/json-ld";
import { StaticPageLayout } from "@/components/static-page-layout";
import { env } from "@/lib/consts";
import {
  requireDatabaseBackedRender,
  rethrowIfDatabaseConfigured,
} from "@/lib/database-render";
import {
  generateBlogJsonLd,
  generateBreadcrumbData,
  generateBreadcrumbListJsonLd,
  generateCollectionPageJsonLd,
  getCanonicalBlogUrl,
} from "@/lib/json-ld";
import {
  getAllBlogPosts,
  getBlogPostsByDestination,
  getBlogPostsByTag,
  getIndexableTagsForLocale,
} from "@/lib/services/blog-service";
import type { BlogPostData } from "@/lib/types/blog";
import {
  BLOG_POSTS_PER_PAGE,
  buildBlogPagePath,
} from "@/lib/utils/catalog-pagination";
import { paginateArray } from "@/lib/utils/pagination";

export function decodedOrOriginalTag(tag: string): string {
  try {
    return decodeURIComponent(tag);
  } catch {
    return tag;
  }
}

async function fetchRoutePosts(
  routeTag: string | undefined,
  routeDestination: string | undefined,
  locale: string
): Promise<BlogPostData[]> {
  try {
    if (routeTag) {
      return await getBlogPostsByTag(decodedOrOriginalTag(routeTag), locale);
    }
    if (routeDestination) {
      return await getBlogPostsByDestination(routeDestination, locale);
    }
    return await getAllBlogPosts(locale);
  } catch (error) {
    // A build has no D1 binding and falls back to the empty state. A deployed
    // Worker that cannot read its database must not present that same empty
    // state as a valid page.
    rethrowIfDatabaseConfigured(error);
    return [];
  }
}

function buildRouteBreadcrumbs(
  destination: string | undefined,
  destinationLabel: string | undefined,
  tag: string | undefined,
  tagLabel: string | undefined,
  locale: string,
  baseUrl: string,
  canonicalBlogUrl: string,
  tNav: (key: string, params?: Record<string, string>) => string
): { decodedLabel: string; url: string }[] {
  if (destination) {
    return [
      { decodedLabel: tNav("breadcrumb.home"), url: `${baseUrl}/${locale}` },
      {
        decodedLabel: tNav("breadcrumb.destinations"),
        url: `${baseUrl}/${locale}/d`,
      },
      {
        decodedLabel: destinationLabel ?? destination,
        url: `${baseUrl}/${locale}/d/${encodeURIComponent(destination)}`,
      },
      { decodedLabel: tNav("breadcrumb.blog"), url: canonicalBlogUrl },
    ];
  }

  if (tag) {
    return [
      { decodedLabel: tNav("breadcrumb.home"), url: `${baseUrl}/${locale}` },
      {
        decodedLabel: tNav("breadcrumb.blog"),
        url: `${baseUrl}/${locale}/blog`,
      },
      {
        decodedLabel: tagLabel ?? decodedOrOriginalTag(tag),
        url: canonicalBlogUrl,
      },
    ];
  }

  return [
    { decodedLabel: tNav("breadcrumb.home"), url: `${baseUrl}/${locale}` },
    { decodedLabel: tNav("breadcrumb.blog"), url: canonicalBlogUrl },
  ];
}

export interface BlogCatalogServerProps {
  locale: string;
  destination?: string;
  destinationLabel?: string;
  tag?: string;
  /** Human name for the tag; falls back to the slug when a caller has none. */
  tagLabel?: string;
  /** 1-based page for path-based ISR (/blog/page/N). Defaults to 1. */
  page?: number;
}

export async function BlogCatalogServer({
  locale,
  destination: routeDestination,
  destinationLabel,
  tag: routeTag,
  tagLabel,
  page = 1,
}: BlogCatalogServerProps) {
  requireDatabaseBackedRender();

  const decodedRouteTag = routeTag ? decodedOrOriginalTag(routeTag) : undefined;
  const displayTag = tagLabel ?? decodedRouteTag;
  const displayDestination = destinationLabel ?? routeDestination;

  const [{ t }, { t: tNav }, posts, indexableTags] = await Promise.all([
    getTranslation(locale, "blog"),
    getTranslation(locale, "navigation"),
    fetchRoutePosts(decodedRouteTag, routeDestination, locale),
    getIndexableTagsForLocale(locale),
  ]);

  const catalogPosts = posts.map(post => ({
    ...post,
    content: "",
  }));

  const postsPerPage = BLOG_POSTS_PER_PAGE;
  const currentPage = page < 1 ? 1 : page;
  const pageParam = String(currentPage);
  const baseUrl = env.baseUrl;
  const indexCanonical = getCanonicalBlogUrl(baseUrl, locale, {
    tag: decodedRouteTag,
    destination: routeDestination,
  });
  // Path-based pages only apply to the unfiltered blog index.
  const canonicalBlogUrl =
    !decodedRouteTag && !routeDestination && currentPage > 1
      ? `${baseUrl}${buildBlogPagePath(locale, currentPage)}`
      : indexCanonical;

  let pageTitle = t("title");
  let pageSubtitle = t("subtitle");
  if (decodedRouteTag) {
    pageTitle = t("tag.title", { tag: displayTag });
    pageSubtitle = t("tag.subtitle", { tag: displayTag });
  } else if (displayDestination) {
    pageTitle = t("destination.title", { destination: displayDestination });
    pageSubtitle = t("destination.subtitle", {
      destination: displayDestination,
    });
  }

  const jsonLdPosts = paginateArray(catalogPosts, currentPage, postsPerPage);

  const collectionPageJsonLd = generateCollectionPageJsonLd({
    name: pageTitle,
    description: pageSubtitle,
    url: canonicalBlogUrl,
    items: jsonLdPosts.map(post => ({
      name: post.title,
      url: `${baseUrl}/${locale}/blog/${post.slug}`,
      image: post.image,
      description: post.description,
    })),
  });

  const blogJsonLd = generateBlogJsonLd({
    name: pageTitle,
    description: pageSubtitle,
    url: canonicalBlogUrl,
    posts: jsonLdPosts.map(post => ({
      headline: post.title,
      url: `${baseUrl}/${locale}/blog/${post.slug}`,
      image: post.image,
      datePublished: post.publishedAt,
    })),
  });

  const breadcrumbModel = buildRouteBreadcrumbs(
    routeDestination,
    displayDestination,
    decodedRouteTag,
    tagLabel,
    locale,
    baseUrl,
    canonicalBlogUrl,
    tNav
  );
  const breadcrumbJsonLd = generateBreadcrumbListJsonLd(
    generateBreadcrumbData(
      breadcrumbModel.map(item => ({
        name: item.decodedLabel,
        url: item.url,
      }))
    )
  );

  const catalogTranslations: BlogCatalogTranslations = {
    title: t("title"),
    subtitle: t("subtitle"),
    searchHeading: t("search.heading"),
    searchPlaceholder: t("search.placeholder"),
    emptyState: t("empty_state"),
    emptySearchTemplate: t("emptySearch", { search: "__SEARCH__" }),
    tagTitleTemplate: t("tag.title", { tag: "__TAG__" }),
    tagSubtitleTemplate: t("tag.subtitle", { tag: "__TAG__" }),
    // Keep placeholders so the client can swap in the effective destination
    // (including ?destination= overrides). pageTitle/pageSubtitle above stay
    // fully resolved for route JSON-LD.
    destinationTitleTemplate: t("destination.title", {
      destination: "__DESTINATION__",
    }),
    destinationSubtitleTemplate: t("destination.subtitle", {
      destination: "__DESTINATION__",
    }),
    breadcrumbHome: tNav("breadcrumb.home"),
    breadcrumbBlog: tNav("breadcrumb.blog"),
    breadcrumbDestinations: tNav("breadcrumb.destinations"),
    paginationShowing: t("pagination.showing"),
    paginationPost: t("pagination.post"),
    paginationPosts: t("pagination.posts"),
    paginationOn: t("pagination.on"),
    paginationPage: t("pagination.page"),
    paginationOf: t("pagination.of"),
    paginationPrevious: t("pagination.previous"),
    paginationNext: t("pagination.next"),
    paginationMorePages: t("pagination.morePages"),
    ariaViewPostsFor: t("aria.viewPostsFor"),
    ariaViewPostsTagged: t("aria.viewPostsTagged"),
  };

  // Only lock pageParam for path-based /blog/page/N. Filtered routes
  // (tag / destination blog) still read ?page= on the client.
  const pathPageParam =
    !decodedRouteTag && !routeDestination && currentPage > 1
      ? pageParam
      : undefined;

  return (
    <>
      <MultipleJsonLd
        data={[collectionPageJsonLd, blogJsonLd, breadcrumbJsonLd]}
      />
      <StaticPageLayout>
        <Suspense
          fallback={
            <BlogCatalogView
              locale={locale}
              posts={catalogPosts}
              baseUrl={baseUrl}
              routeDestination={routeDestination}
              destinationLabel={destinationLabel}
              routeTag={decodedRouteTag}
              tagLabel={tagLabel}
              postsPerPage={postsPerPage}
              pageParam={pathPageParam}
              indexableTags={indexableTags}
              translations={catalogTranslations}
            />
          }
        >
          <BlogCatalogClient
            locale={locale}
            posts={catalogPosts}
            baseUrl={baseUrl}
            routeDestination={routeDestination}
            destinationLabel={destinationLabel}
            routeTag={decodedRouteTag}
            postsPerPage={postsPerPage}
            pageParam={pathPageParam}
            indexableTags={indexableTags}
            translations={catalogTranslations}
          />
        </Suspense>
      </StaticPageLayout>
    </>
  );
}
