import { type Metadata } from "next";
import { notFound } from "next/navigation";

import { getTranslation } from "@/app/i18n";
import { languages } from "@/app/i18n/settings";
import {
  BlogCatalogServer,
  decodedOrOriginalTag,
} from "@/components/blog/blog-catalog-server";
import { env } from "@/lib/consts";
import { rethrowIfDatabaseConfigured } from "@/lib/database-render";
import {
  blogListingMetadata,
  notFoundMetadata,
} from "@/lib/metadata/page-metadata";
import { MIN_INDEXABLE_TAG_POSTS } from "@/lib/seo-metadata";
import {
  getAllTagsForLocale,
  getAllUniqueTagsAcrossLocales,
  getBlogPostsByTag,
  getTagDisplayName,
} from "@/lib/services/blog-service";
import { generateAlternatesMetadata } from "@/lib/utils";
import { humanizeTagSlug } from "@/lib/utils/tag-slug";

export const revalidate = 86400;

export async function generateStaticParams(): Promise<
  { locale: string; tag: string }[]
> {
  const allTags = await getAllUniqueTagsAcrossLocales().catch(() => []);

  const params = [];
  for (const currentLocale of languages) {
    for (const tag of allTags) {
      params.push({ locale: currentLocale, tag });
    }
  }

  return params;
}

interface TagPageProps {
  params: Promise<{ locale: string; tag: string }>;
}

async function resolveKnownTag(
  locale: string,
  tag: string
): Promise<string | null> {
  const decodedTag = decodedOrOriginalTag(tag);

  let tags: string[];
  try {
    tags = await getAllTagsForLocale(locale);
  } catch (error) {
    // Builds have no D1 binding, so an unknown tag is a miss.
    // A Worker with DB configured must surface transient failures as 5xx.
    rethrowIfDatabaseConfigured(error);
    return null;
  }

  return tags.includes(decodedTag) ? decodedTag : null;
}

async function resolveTagLabel(locale: string, tag: string): Promise<string> {
  try {
    return (await getTagDisplayName(tag, locale)) ?? humanizeTagSlug(tag);
  } catch (error) {
    rethrowIfDatabaseConfigured(error);
    return humanizeTagSlug(tag);
  }
}

async function countPostsForTag(
  locale: string,
  tag: string
): Promise<number | null> {
  try {
    const posts = await getBlogPostsByTag(tag, locale, MIN_INDEXABLE_TAG_POSTS);
    return posts.length;
  } catch (error) {
    rethrowIfDatabaseConfigured(error);
    return null;
  }
}

export async function generateMetadata({
  params,
}: TagPageProps): Promise<Metadata> {
  const { locale, tag } = await params;
  const [{ t }, { t: tCommon }] = await Promise.all([
    getTranslation(locale, "blog"),
    getTranslation(locale, "common"),
  ]);

  const missMetadata = notFoundMetadata(
    t("meta.post_not_found"),
    t("meta.post_not_found_description")
  );

  const knownTag = await resolveKnownTag(locale, tag);
  if (!knownTag) {
    return missMetadata;
  }

  const tagLabel = await resolveTagLabel(locale, knownTag);
  const postCount = await countPostsForTag(locale, knownTag);
  const isThinTag = postCount !== null && postCount < MIN_INDEXABLE_TAG_POSTS;

  const alternates = generateAlternatesMetadata(
    env.baseUrl,
    `blog/t/${encodeURIComponent(tag)}`,
    locale
  );

  return blogListingMetadata({
    title: t("metadata.tag_title_template", {
      tag: tagLabel,
      title: t("title"),
    }),
    description: t("metadata.tag_description_template", { tag: tagLabel }),
    keywords: t("metadata.tag_keywords_template", { tag: tagLabel }),
    robots: isThinTag ? { index: false, follow: true } : undefined,
    alternates,
    brandName: tCommon("site.name"),
  });
}

export default async function TagPage({ params }: TagPageProps) {
  const { locale, tag } = await params;
  const knownTag = await resolveKnownTag(locale, tag);

  if (!knownTag) {
    notFound();
  }

  const tagLabel = await resolveTagLabel(locale, knownTag);

  return BlogCatalogServer({ locale, tag: knownTag, tagLabel });
}
