import { Badge } from "@repo/ui";
import { cn } from "@repo/utils";
import Image from "next/image";
import Link from "next/link";

import { resolveTagLinkHref } from "@/lib/seo-metadata";
import type { BlogPostData } from "@/lib/services/blog-service";
import { humanizeTagSlug } from "@/lib/utils/tag-slug";

/**
 * Shared styling constants for blog card components
 * Organized into logical groups for better maintainability
 */
export const blogCardStyles = {
  card: {
    base: "overflow-hidden rounded-lg bg-white shadow-md transition-all duration-300 hover:-translate-y-1 hover:shadow-lg",
    content: "p-6",
  },

  image: {
    container: "relative overflow-hidden",
    image: "object-cover transition-transform duration-300 hover:scale-105",
    overlay:
      "absolute inset-0 bg-gradient-to-t from-black/20 to-transparent opacity-0 transition-opacity duration-300 hover:opacity-100",
    aspectRatios: {
      video: "aspect-video",
      square: "aspect-square",
      landscape: "aspect-[4/3]",
    } as const,
  },

  badges: {
    container: "mb-3 flex flex-wrap gap-2",
  },

  content: {
    title: "mb-3 line-clamp-2 text-xl font-semibold text-gray-900",
    titleLink: "transition-colors hover:text-blue-600",
    description: "mb-4 line-clamp-3 text-sm leading-relaxed text-gray-600",
  },

  meta: {
    // The card column is narrow and an Arabic date is a wide string: the row
    // has to wrap between author and date, never inside the date itself, so
    // the date keeps `whitespace-nowrap` and the gap replaces `space-x` (which
    // only sets one physical side and misplaces the gap in RTL).
    container:
      "flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-gray-500",
    author: "font-medium",
    time: "flex items-center whitespace-nowrap",
  },
} as const;

export type ImageAspectRatio = keyof typeof blogCardStyles.image.aspectRatios;

// Shared Badge Components
interface DestinationBadgesProps {
  destinations?: string[];
  locale: string;
  showDestinations: boolean;
  ariaLabelFunction?: (destination: string) => string;
}

export function DestinationBadges({
  destinations,
  locale,
  showDestinations,
  ariaLabelFunction,
}: DestinationBadgesProps) {
  if (!showDestinations || !destinations || destinations.length === 0) {
    return null;
  }

  return (
    <>
      {destinations.slice(0, 2).map(destination => (
        <Link
          key={destination}
          href={`/${locale}/d/${destination}/blog`}
          aria-label={
            ariaLabelFunction
              ? ariaLabelFunction(destination)
              : `View blog posts for ${destination}`
          }
        >
          <Badge
            variant="secondary"
            className="hover:bg-blue-100 hover:text-blue-800"
          >
            📍 {destination}
          </Badge>
        </Link>
      ))}
    </>
  );
}

interface TagBadgesProps {
  tags?: string[];
  locale: string;
  showTags: boolean;
  /** Tag slugs indexable in this locale; non-indexable tags render as non-link badges. */
  indexableTags?: string[];
  /** Stored tag name per slug; the slug is a URL key and is never the label. */
  tagLabels?: Record<string, string>;
  ariaLabelFunction?: (tag: string) => string;
}

export function TagBadges({
  tags,
  locale,
  showTags,
  indexableTags,
  tagLabels,
  ariaLabelFunction,
}: TagBadgesProps) {
  if (!showTags || !tags || tags.length === 0) {
    return null;
  }

  return (
    <>
      {tags.slice(0, 3).map(tag => {
        const label = tagLabels?.[tag] ?? humanizeTagSlug(tag);
        const href = resolveTagLinkHref(tag, locale, indexableTags);
        const badge = (
          <Badge variant="outline" className="hover:bg-gray-100">
            #{label}
          </Badge>
        );

        if (!href) {
          return <span key={tag}>{badge}</span>;
        }

        return (
          <Link
            key={tag}
            href={href}
            aria-label={
              ariaLabelFunction
                ? ariaLabelFunction(label)
                : `View blog posts tagged with ${label}`
            }
          >
            {badge}
          </Link>
        );
      })}
    </>
  );
}

// Shared Image Component
interface BlogCardImageProps {
  post: BlogPostData;
  locale: string;
  imageAspectRatio: ImageAspectRatio;
  ariaLabel?: string;
}

export function BlogCardImage({
  post,
  locale,
  imageAspectRatio,
  ariaLabel,
}: BlogCardImageProps) {
  return (
    <Link
      href={`/${locale}/blog/${post.slug}`}
      aria-label={ariaLabel || `Read article: ${post.title}`}
      className="block"
    >
      <div
        className={cn(
          blogCardStyles.image.container,
          blogCardStyles.image.aspectRatios[imageAspectRatio]
        )}
      >
        <Image
          src={post.image}
          alt={post.title}
          fill
          className={blogCardStyles.image.image}
          sizes="(max-width: 768px) 100vw, (max-width: 1024px) 50vw, 33vw"
          loading="lazy"
          decoding="async"
        />
        {/* Overlay gradient for better text readability */}
        <div className={blogCardStyles.image.overlay} />
      </div>
    </Link>
  );
}

// Shared Title Component
interface BlogCardTitleProps {
  post: BlogPostData;
  locale: string;
  ariaLabel?: string;
  headingLevel?: "h1" | "h2" | "h3";
}

export function BlogCardTitle({
  post,
  locale,
  ariaLabel,
  headingLevel = "h2",
}: BlogCardTitleProps) {
  const HeadingTag = headingLevel;

  return (
    <HeadingTag
      id={`post-title-${post.slug}`}
      className={blogCardStyles.content.title}
    >
      <Link
        href={`/${locale}/blog/${post.slug}`}
        className={blogCardStyles.content.titleLink}
        aria-label={ariaLabel || `Read full article: ${post.title}`}
      >
        {post.title}
      </Link>
    </HeadingTag>
  );
}

// Shared Description Component
interface BlogCardDescriptionProps {
  post: BlogPostData;
}

export function BlogCardDescription({ post }: BlogCardDescriptionProps) {
  return (
    <p
      id={`post-description-${post.slug}`}
      className={blogCardStyles.content.description}
    >
      {post.description}
    </p>
  );
}

// Shared Meta Component
interface BlogCardMetaProps {
  post: BlogPostData;
  locale: string;
}

export function BlogCardMeta({ post, locale }: BlogCardMetaProps) {
  return (
    <div className={blogCardStyles.meta.container}>
      <span className={blogCardStyles.meta.author}>{post.author}</span>
      <time dateTime={post.publishedAt} className={blogCardStyles.meta.time}>
        {new Date(post.publishedAt).toLocaleDateString(locale, {
          year: "numeric",
          month: "short",
          day: "numeric",
        })}
      </time>
    </div>
  );
}

// Shared Badge Container Component
interface BlogCardBadgesProps {
  post: BlogPostData;
  locale: string;
  showDestinations: boolean;
  showTags: boolean;
  /** Tag slugs indexable in this locale; non-indexable tags render as non-link badges. */
  indexableTags?: string[];
  destinationAriaLabel?: (destination: string) => string;
  tagAriaLabel?: (tag: string) => string;
}

export function BlogCardBadges({
  post,
  locale,
  showDestinations,
  showTags,
  indexableTags,
  destinationAriaLabel,
  tagAriaLabel,
}: BlogCardBadgesProps) {
  return (
    <div className={blogCardStyles.badges.container}>
      <DestinationBadges
        destinations={post.destinations}
        locale={locale}
        showDestinations={showDestinations}
        ariaLabelFunction={destinationAriaLabel}
      />
      <TagBadges
        tags={post.tags}
        tagLabels={post.tagLabels}
        locale={locale}
        showTags={showTags}
        indexableTags={indexableTags}
        ariaLabelFunction={tagAriaLabel}
      />
    </div>
  );
}
