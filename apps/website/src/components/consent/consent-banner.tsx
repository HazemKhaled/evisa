"use client";

import { Button } from "@repo/ui";
import Link from "next/link";

import { useTranslation } from "@/app/i18n/client";
import { writeConsentCookie } from "@/lib/consent/cookie";
import type { ConsentDecision, ConsentRecord } from "@/lib/consent/types";

interface ConsentBannerProps {
  locale: string;
  /** Absolute path of the cookie policy the prompt links to. */
  privacyHref: string;
  /** Called after the choice is recorded, so the gate can re-evaluate. */
  onDecision?: (decision: ConsentDecision) => void;
  /** Existing consent record — when present, the banner does not render. */
  consentRecord?: ConsentRecord | null;
}

/**
 * Cookie-consent prompt shown to consent-required (EEA/UK or undeterminable)
 * visitors who have not yet decided.
 *
 * The choice is written to the first-party `gtv_consent` cookie stamped with
 * the moment it was made and the CMP version, so it survives reloads and is
 * readable server-side on the next request. Granting is what lets the ad and
 * analytics scripts load; rejecting keeps them off.
 *
 * Copy is deliberately descriptive rather than legal: it states what the site
 * does and links to the Privacy Policy instead of asserting a legal position.
 */
export function ConsentBanner({
  locale,
  privacyHref,
  onDecision,
  consentRecord,
}: ConsentBannerProps) {
  const { t } = useTranslation(locale, "consent");

  // If consent is already recorded, don't show the banner
  if (consentRecord?.decision) {
    return null;
  }

  const decide = (decision: ConsentDecision) => {
    // Local write makes the choice effective on this page immediately; the POST
    // records it server-side (decision, timestamp, CMP version) so the verdict
    // the next request resolves from is the same one.
    writeConsentCookie(document, decision);
    fetch("/api/consent", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ decision }),
      cache: "no-store",
    }).catch(() => undefined);
    onDecision?.(decision);
  };

  return (
    <section
      role="region"
      aria-label={t("banner.policyLink")}
      className="fixed inset-x-0 bottom-0 z-50 border-t bg-white p-4 shadow-lg sm:p-6"
    >
      <div className="mx-auto flex max-w-4xl flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm text-gray-700">
          {t("banner.message")}{" "}
          <Link
            href={privacyHref}
            className="font-medium text-blue-700 underline hover:text-blue-800"
          >
            {t("banner.policyLink")}
          </Link>
        </p>

        <div className="flex shrink-0 gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => decide("rejected")}
          >
            {t("banner.reject")}
          </Button>
          <Button type="button" size="sm" onClick={() => decide("granted")}>
            {t("banner.accept")}
          </Button>
        </div>
      </div>
    </section>
  );
}
