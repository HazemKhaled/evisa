import { type Metadata } from "next";
import { notFound, redirect } from "next/navigation";

import { getTranslation } from "@/app/i18n";
import { languages } from "@/app/i18n/settings";
import { BlogCatalogServer } from "@/components/blog/blog-catalog-server";
import { env } from "@/lib/consts";
import { getAllBlogPosts } from "@/lib/services/blog-service";
import { generateAlternatesMetadata } from "@/lib/utils";
import {
  BLOG_POSTS_PER_PAGE,
  buildBlogPagePath,
  parsePageSegment,
  totalPagesFor,
} from "@/lib/utils/catalog-pagination";

export const revalidate = 86400;

export async function generateStaticParams(): Promise<
  { locale: string; n: string }[]
> {
  const params: { locale: string; n: string }[] = [];

  for (const locale of languages) {
    try {
      const posts = await getAllBlogPosts(locale);
      const totalPages = totalPagesFor(posts.length, BLOG_POSTS_PER_PAGE);
      for (let page = 2; page <= totalPages; page++) {
        params.push({ locale, n: String(page) });
      }
    } catch {
      // Build without DATABASE_URL — on-demand ISR still works at runtime.
    }
  }

  return params;
}

interface BlogPageProps {
  params: Promise<{ locale: string; n: string }>;
}

export async function generateMetadata({
  params,
}: BlogPageProps): Promise<Metadata> {
  const { locale, n } = await params;
  const page = parsePageSegment(n);
  if (page === null) {
    return {};
  }
  if (page === 1) {
    return {};
  }

  const [{ t }, { t: tCommon }] = await Promise.all([
    getTranslation(locale, "blog"),
    getTranslation(locale, "common"),
  ]);

  const path = `blog/page/${page}`;
  const alternates = generateAlternatesMetadata(env.baseUrl, path, locale);
  const title = `${t("title")} – ${tCommon("pagination.page")} ${page}`;

  return {
    title,
    description: t("subtitle"),
    keywords: t("keywords"),
    alternates,
    openGraph: {
      url: alternates.canonical,
      title,
    },
  };
}

export default async function BlogPaginatedPage({ params }: BlogPageProps) {
  const { locale, n } = await params;
  const page = parsePageSegment(n);
  if (page === null) {
    notFound();
  }
  if (page === 1) {
    redirect(buildBlogPagePath(locale, 1));
  }

  return BlogCatalogServer({ locale, page });
}
