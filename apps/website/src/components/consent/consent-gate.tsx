"use client";

import Script from "next/script";
import { useEffect, useState } from "react";

import { ConsentBanner } from "@/components/consent/consent-banner";
import type { ConsentVerdict } from "@/lib/consent/resolve";
import type { ConsentDecision } from "@/lib/consent/types";

interface ConsentGateProps {
  adsenseClient: string;
  locale: string;
}

function fetchConsentVerdict(): Promise<ConsentVerdict> {
  return fetch("/api/consent", { cache: "no-store" }).then(r => r.json());
}

/**
 * Client-side gate that only injects the AdSense script after the visitor's
 * consent decision has been read from the `/api/consent` endpoint.
 *
 * This keeps the page shell statically generated (the layout is ISR) while ad
 * serving is per-visitor and consent-gated. The script is rendered with
 * strategy="lazyOnload" to avoid blocking LCP.
 */
export function ConsentGate({ adsenseClient, locale }: ConsentGateProps) {
  const [verdict, setVerdict] = useState<ConsentVerdict | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetchConsentVerdict()
      .then(setVerdict)
      .catch(err => setError(err.message));
  }, []);

  if (verdict === null && error === null) {
    return null; // Still loading
  }

  // The prompt shows for consent-required visitors with no decision yet.
  if (verdict?.showPrompt) {
    const handleDecision = (_decision: ConsentDecision) => {
      fetchConsentVerdict()
        .then(setVerdict)
        .catch(() => undefined);
    };

    return (
      <ConsentBanner
        locale={locale}
        privacyHref={`/${locale}/privacy`}
        onDecision={handleDecision}
        consentRecord={null}
      />
    );
  }

  // Ads may only load when the server-verified consent allows them
  if (!verdict?.allowed) {
    return null;
  }

  return (
    <Script
      id="adsense-auto-ads"
      async
      src={`https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${adsenseClient}`}
      crossOrigin="anonymous"
      strategy="lazyOnload"
    />
  );
}
