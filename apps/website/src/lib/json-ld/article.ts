/**
 * Article schema.
 */

export interface Article {
  headline: string;
  description: string;
  image:
    | string
    | {
        url: string;
        width?: number;
        height?: number;
      };
  author: {
    name: string;
    type?: string;
    "@type"?: string;
  };
  publisher: {
    name: string;
    logo: {
      url: string;
      width: number;
      height: number;
    };
  };
  datePublished: string;
  dateModified?: string;
  mainEntityOfPage: {
    "@type": string;
    "@id": string;
  };
  articleSection?: string;
  keywords?: string;
}

/**
 * Generate article JSON-LD
 */
export function generateArticleJsonLd(article: Article) {
  const imageObject =
    typeof article.image === "string"
      ? { "@type": "ImageObject", url: article.image }
      : {
          "@type": "ImageObject",
          url: article.image.url,
          ...(article.image.width && { width: article.image.width }),
          ...(article.image.height && { height: article.image.height }),
        };

  const authorType = article.author["@type"] ?? article.author.type;
  const normalizedAuthor = {
    ...article.author,
    "@type": authorType || "Person",
  };

  return {
    "@context": "https://schema.org",
    "@type": "Article",
    headline: article.headline,
    description: article.description,
    ...(article.image ? { image: imageObject } : {}),
    author: normalizedAuthor,
    publisher: {
      "@type": "Organization",
      name: article.publisher.name,
      logo: {
        "@type": "ImageObject",
        url: article.publisher.logo.url,
        width: article.publisher.logo.width,
        height: article.publisher.logo.height,
      },
    },
    datePublished: article.datePublished,
    ...(article.dateModified && { dateModified: article.dateModified }),
    mainEntityOfPage: article.mainEntityOfPage,
    ...(article.articleSection && { articleSection: article.articleSection }),
    ...(article.keywords && { keywords: article.keywords }),
  };
}
