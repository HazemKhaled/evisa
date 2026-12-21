"use client";

import Link from "next/link";
import { useParams } from "next/navigation";

import { useTranslation } from "@/app/i18n/client";
import { languages } from "@/app/i18n/settings";

/**
 * 404 for a passport-destination pair we do not publish.
 *
 * A pair with no sourced eligibility row is not a page we serve: rendering it
 * meant inventing a status, a processing time and a fee. This boundary says
 * that plainly and offers the two honest ways onward (the destination's own
 * page, and the passport hub), instead of the generic "page not found" that
 * leaves a visitor guessing whether the URL was mistyped.
 *
 * It is a client component because a not-found boundary receives no route
 * params; `useParams` reads them from the URL.
 */
export default function PassportDestinationNotFound() {
  const params = useParams<{
    locale?: string;
    destination?: string;
    passport?: string;
  }>();

  const locale =
    typeof params?.locale === "string" && languages.includes(params.locale)
      ? params.locale
      : "en";
  const destination =
    typeof params?.destination === "string"
      ? params.destination.toUpperCase()
      : "";
  const passport =
    typeof params?.passport === "string" ? params.passport.toUpperCase() : "";

  const { t } = useTranslation(locale, "destination-page", {
    keyPrefix: "passportDestinationPage.notAvailable",
  });

  return (
    <main
      id="main-content"
      className="container mx-auto max-w-2xl px-4 py-24 text-center"
    >
      <p className="text-muted-foreground text-sm font-medium">
        {passport && destination ? `${passport} → ${destination}` : null}
      </p>
      <h1 className="mt-3 text-3xl font-bold sm:text-4xl">{t("title")}</h1>
      <p className="text-muted-foreground mx-auto mt-4 max-w-xl">
        {t("description")}
      </p>
      <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
        {destination && (
          <Link
            href={`/${locale}/d/${destination}`}
            className="bg-primary text-primary-foreground inline-flex items-center justify-center rounded-md px-4 py-2 text-sm font-medium"
          >
            {t("destinationCta")}
          </Link>
        )}
        {passport && (
          <Link
            href={`/${locale}/passport/${passport}`}
            className="bg-secondary text-secondary-foreground inline-flex items-center justify-center rounded-md px-4 py-2 text-sm font-medium"
          >
            {t("passportCta")}
          </Link>
        )}
      </div>
    </main>
  );
}
