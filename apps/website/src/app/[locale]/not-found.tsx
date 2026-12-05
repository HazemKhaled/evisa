import type { Metadata } from "next";
import { cookies, headers } from "next/headers";

import { getTranslation } from "@/app/i18n";
import { cookieName, fallbackLng, languages } from "@/app/i18n/settings";
import ErrorPage from "@/components/errors/error-page";
import { ERROR_TYPE } from "@/lib/types/errors";

/**
 * Locale-scoped not-found so `notFound()` under `[locale]` does not inherit
 * the layout's `/en` (etc.) canonical. Primary miss metadata still comes from
 * each page's `generateMetadata` (blog already works that way); this is
 * defense-in-depth when page metadata is dropped on the not-found boundary.
 */
export async function generateMetadata(): Promise<Metadata> {
  const cookieStore = await cookies();
  const headerStore = await headers();
  const path =
    headerStore.get("x-pathname") ||
    headerStore.get("x-invoke-path") ||
    headerStore.get("next-url") ||
    "";
  const pathLocale = languages.find(
    locale => path === `/${locale}` || path.startsWith(`/${locale}/`)
  );
  const cookieLocale = cookieStore.get(cookieName)?.value;
  const locale =
    pathLocale ||
    (cookieLocale && languages.includes(cookieLocale)
      ? cookieLocale
      : fallbackLng);

  const { t } = await getTranslation(locale, "common");

  return {
    title: t("errors.notFound.title"),
    robots: { index: false, follow: false },
    alternates: { canonical: null },
    openGraph: {
      url: undefined,
    },
  };
}

export default function LocaleNotFound() {
  const notFoundError = new Error("Page not found");

  return (
    <ErrorPage
      error={notFoundError}
      errorType={ERROR_TYPE.NOT_FOUND}
      statusCode={404}
      showBrowseDestinations={true}
    />
  );
}
