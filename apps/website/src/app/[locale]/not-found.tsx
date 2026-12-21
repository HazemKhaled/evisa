import type { Metadata } from "next";

import { getTranslation } from "@/app/i18n";
import ErrorPage from "@/components/errors/error-page";
import { notFoundMetadata } from "@/lib/metadata/page-metadata";
import { ERROR_TYPE } from "@/lib/types/errors";

/**
 * Locale-scoped not-found so `notFound()` under `[locale]` clears the layout
 * `/en` canonical.
 *
 * The title used to be the literal "Not Found", which shipped an English
 * `<title>` on every 404 in all eight locales. It is read from the route's own
 * locale now. `params` only, never `cookies()`/`headers()`: the latter has been
 * implicated in Workers 500s on the visa `notFound()` path.
 *
 * Visible copy is still localized by `ErrorPage` via the `[locale]` param.
 */
export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const { t } = await getTranslation(locale, "common");
  return notFoundMetadata(t("notFound.title"));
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
