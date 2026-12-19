import { isDatabaseConfigured } from "@repo/database";
import { type Metadata } from "next";
import { notFound } from "next/navigation";

import { getTranslation } from "@/app/i18n";
import { languages } from "@/app/i18n/settings";
import {
  BlogCatalogServer,
  decodedOrOriginalTag,
} from "@/components/blog/blog-catalog-server";
import { env } from "@/lib/consts";
import {
  defaultOpenGraphImages,
  MIN_INDEXABLE_TAG_POSTS,
} from "@/lib/seo-metadata";
import {
  getAllTagsForLocale,
  getAllUniqueTagsAcrossLocales,
  getBlogPostsByTag,
  getTagDisplayName,
} from "@/lib/services/blog-service";
import { generateAlternatesMetadata } from "@/lib/utils";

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
    if (!isDatabaseConfigured()) {
      return null;
    }
    throw error;
  }

  return tags.includes(decodedTag) ? decodedTag : null;
}

/**
 * A tag slug is a URL key, not a label. Prefer the stored name and only fall
 * back to a readable form of the slug when the row is missing.
 */
function humanizeTagSlug(slug: string): string {
  return slug
    .split("-")
    .filter(Boolean)
    .map(word => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}

async function resolveTagLabel(tag: string): Promise<string> {
  try {
    return (await getTagDisplayName(tag)) ?? humanizeTagSlug(tag);
  } catch (error) {
    if (!isDatabaseConfigured()) {
      return humanizeTagSlug(tag);
    }
    throw error;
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
    if (!isDatabaseConfigured()) {
      return null;
    }
    throw error;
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

  const notFoundMetadata: Metadata = {
    title: t("meta.post_not_found"),
    description: t("meta.post_not_found_description"),
    robots: { index: false, follow: false },
    alternates: { canonical: null },
  };

  const knownTag = await resolveKnownTag(locale, tag);
  if (!knownTag) {
    return notFoundMetadata;
  }

  const tagLabel = await resolveTagLabel(knownTag);
  const postCount = await countPostsForTag(locale, knownTag);
  const isThinTag = postCount !== null && postCount < MIN_INDEXABLE_TAG_POSTS;

  const alternates = generateAlternatesMetadata(
    env.baseUrl,
    `blog/t/${encodeURIComponent(tag)}`,
    locale
  );

  return {
    title: t("metadata.tag_title_template", {
      tag: tagLabel,
      title: t("title"),
    }),
    description: t("metadata.tag_description_template", { tag: tagLabel }),
    keywords: t("metadata.tag_keywords_template", { tag: tagLabel }),
    ...(isThinTag ? { robots: { index: false, follow: true } } : {}),
    alternates,
    openGraph: {
      url: alternates.canonical,
      images: defaultOpenGraphImages(tCommon("site.name")),
    },
  };
}

export default async function TagPage({ params }: TagPageProps) {
  const { locale, tag } = await params;
  const knownTag = await resolveKnownTag(locale, tag);

  if (!knownTag) {
    notFound();
  }

  const tagLabel = await resolveTagLabel(knownTag);

  return BlogCatalogServer({ locale, tag: knownTag, tagLabel });
}
