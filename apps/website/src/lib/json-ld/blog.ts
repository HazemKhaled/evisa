/**
 * BlogPosting and Blog schemas.
 */

import type { BlogPostData } from "../services/blog-service";
import type { Article } from "./article";

export interface BlogSchemaPost {
  headline: string;
  url: string;
  image?: string;
  datePublished?: string;
}

/**
 * Generate Blog JSON-LD for blog listing pages
 */
export function generateBlogJsonLd(blog: {
  name: string;
  description?: string;
  url: string;
  posts: BlogSchemaPost[];
}) {
  return {
    "@context": "https://schema.org",
    "@type": "Blog",
    name: blog.name,
    ...(blog.description && { description: blog.description }),
    url: blog.url,
    blogPost: blog.posts.map(post => ({
      "@type": "BlogPosting",
      headline: post.headline,
      url: post.url,
      ...(post.image && { image: post.image }),
      ...(post.datePublished && { datePublished: post.datePublished }),
    })),
  };
}

/**
 * Generate blog post article JSON-LD from BlogPostData
 */
export function generateBlogPostJsonLd(
  post: BlogPostData,
  locale: string,
  baseUrl: string,
  t: (key: string) => string
): Article {
  const postUrl = `${baseUrl}/${locale}/blog/${post.slug}`;

  return {
    headline: post.title,
    description: post.description,
    image: {
      url: post.image,
      width: 1200,
      height: 630,
    },
    author: {
      name: post.author,
      "@type": "Person",
    },
    publisher: {
      name: t("jsonld.organization.name"),
      logo: {
        url: `${baseUrl}/logo.png`,
        width: 200,
        height: 60,
      },
    },
    datePublished: post.publishedAt,
    dateModified: post.lastUpdated || post.publishedAt,
    mainEntityOfPage: {
      "@type": "WebPage",
      "@id": postUrl,
    },
    articleSection: t("jsonld.blog.article_section"),
    keywords: Array.isArray(post.tags) ? post.tags.join(", ") : "",
  };
}
