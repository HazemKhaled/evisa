import type { Metadata } from "next";

import ErrorPage from "@/components/errors/error-page";
import { ERROR_TYPE } from "@/lib/types/errors";

/**
 * Locale-scoped not-found so `notFound()` under `[locale]` clears the layout
 * `/en` canonical. Keep this static — `cookies()`/`headers()` in
 * `generateMetadata` is unnecessary here (page-level miss metadata is primary)
 * and has been implicated in Workers 500s on the visa `notFound()` path.
 *
 * Visible copy is still localized by `ErrorPage` via the `[locale]` param.
 */
export const metadata: Metadata = {
  title: "Not Found",
  robots: { index: false, follow: false },
  alternates: { canonical: null },
};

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
