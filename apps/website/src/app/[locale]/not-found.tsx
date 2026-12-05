import type { Metadata } from "next";

import ErrorPage from "@/components/errors/error-page";
import { ERROR_TYPE } from "@/lib/types/errors";

/**
 * Locale-scoped not-found so `notFound()` under `[locale]` does not inherit
 * the layout's `/en` (etc.) canonical. Root `app/not-found.tsx` has no
 * metadata export; layout merge then leaves `alternates.canonical` pointing
 * at the locale home — visible on visa/blog misses that call `notFound()`.
 */
export const metadata: Metadata = {
  title: "Not Found",
  robots: { index: false, follow: false },
  alternates: { canonical: null },
  openGraph: {
    url: undefined,
  },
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
