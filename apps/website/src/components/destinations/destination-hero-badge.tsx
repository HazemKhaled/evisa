"use client";

import { cn } from "@repo/utils";
import { useEffect, useState } from "react";

import { useTranslation } from "@/app/i18n/client";
import {
  provenanceLabels,
  SourceBadge,
} from "@/components/system/source-badge";
import { resolveProvenance, type SourceKind } from "@/lib/system/provenance";
import { stayAppliesTo } from "@/lib/utils/visa-display";

interface DestinationHeroBadgeProps {
  destinationCode: string;
  locale: string;
}

interface EligibilityBadge {
  passportCode: string;
  passportName: string;
  eligibilityStatus: string;
  maxStayDays?: number;
  /** Where the status came from; all four are null when we hold nothing. */
  sourceKind?: string | null;
  sourceUrls?: string[] | null;
  lastVerifiedAt?: string | null;
  lastUpdated?: string | null;
}

const PASSPORT_COOKIE = "gtv_passport";
const ISO2 = /^[A-Z]{2}$/;

const ELIGIBILITY_BG: Record<string, string> = {
  visa_free: "bg-green-500/10",
  on_arrival: "bg-blue-500/10",
  eta: "bg-amber-500/10",
  required: "bg-orange-500/10",
  not_allowed: "bg-red-500/10",
};

const STATUS_LABEL_KEYS: Record<string, string> = {
  visa_free: "visaFreeStatus",
  on_arrival: "visaOnArrivalStatus",
  eta: "etaStatus",
  required: "visaRequiredStatus",
  not_allowed: "notAllowedStatus",
};

/**
 * Flag emoji for an ISO 3166-1 alpha-2 code. Kept local so this client
 * component does not pull the visa-type icon module into the browser bundle.
 */
function countryFlagEmoji(code: string): string {
  if (!ISO2.test(code)) return "";
  return [...code]
    .map(character => String.fromCodePoint(character.charCodeAt(0) + 0x1f1a5))
    .join("");
}

function readCookie(name: string): string | undefined {
  if (typeof document === "undefined") return undefined;
  const prefix = `${name}=`;
  const found = document.cookie
    .split(";")
    .map(part => part.trim())
    .find(part => part.startsWith(prefix));
  if (!found) return undefined;
  try {
    return decodeURIComponent(found.slice(prefix.length));
  } catch {
    return found.slice(prefix.length);
  }
}

function normalizePassport(
  value: string | null | undefined
): string | undefined {
  const normalized = value?.trim().toUpperCase();
  return normalized && ISO2.test(normalized) ? normalized : undefined;
}

/**
 * URL `?passport=` wins, then the sticky cookie, then localStorage.
 * Matches the previous server precedence without reading `cookies()`/`headers()`.
 */
function resolveClientPassport(): string | undefined {
  const fromUrl = normalizePassport(
    new URLSearchParams(window.location.search).get("passport")
  );
  if (fromUrl) return fromUrl;

  const fromCookie = normalizePassport(readCookie(PASSPORT_COOKIE));
  if (fromCookie) return fromCookie;

  try {
    return normalizePassport(window.localStorage.getItem(PASSPORT_COOKIE));
  } catch {
    return undefined;
  }
}

function persistPassport(passportCode: string): void {
  try {
    window.localStorage.setItem(PASSPORT_COOKIE, passportCode);
  } catch {
    // Non-fatal if storage is blocked.
  }
  try {
    document.cookie = `${PASSPORT_COOKIE}=${passportCode}; path=/; max-age=31536000; SameSite=Lax`;
  } catch {
    // Non-fatal if cookies are blocked.
  }
}

/**
 * Personalized eligibility chip for an ISR destination page.
 * Resolves the traveller's passport in the browser and loads status from
 * `/api/eligibility`, so the route itself stays statically cacheable.
 */
export function DestinationHeroBadge({
  destinationCode,
  locale,
}: DestinationHeroBadgeProps) {
  const { t } = useTranslation(locale, "destination-page", {
    keyPrefix: "meta",
  });
  const { t: tCommon } = useTranslation(locale, "common");
  const [badge, setBadge] = useState<EligibilityBadge | null>(null);

  useEffect(() => {
    const passportCode = resolveClientPassport();
    if (!passportCode) {
      setBadge(null);
      return;
    }

    persistPassport(passportCode);

    let cancelled = false;
    const url = `/api/eligibility?passport=${encodeURIComponent(passportCode)}&destination=${encodeURIComponent(destinationCode)}&locale=${encodeURIComponent(locale)}`;

    void fetch(url)
      .then(async response => {
        if (!response.ok) {
          throw new Error(
            `Eligibility request failed with status ${response.status}`
          );
        }
        return (await response.json()) as {
          passportName?: string;
          eligibilityStatus?: string;
          maxStayDays?: number;
          sourceKind?: string | null;
          sourceUrls?: string[] | null;
          lastVerifiedAt?: string | null;
          lastUpdated?: string | null;
        };
      })
      .then(result => {
        if (cancelled || !result.eligibilityStatus) return;
        setBadge({
          passportCode,
          passportName: result.passportName || passportCode,
          eligibilityStatus: result.eligibilityStatus,
          maxStayDays: result.maxStayDays,
          sourceKind: result.sourceKind ?? null,
          sourceUrls: result.sourceUrls ?? null,
          lastVerifiedAt: result.lastVerifiedAt ?? null,
          lastUpdated: result.lastUpdated ?? null,
        });
      })
      .catch(error => {
        if (cancelled) return;
        console.error(
          `Failed to fetch eligibility for passport ${passportCode}:`,
          error
        );
        setBadge(null);
      });

    return () => {
      cancelled = true;
    };
  }, [destinationCode, locale]);

  if (!badge) return null;

  const statusKey = STATUS_LABEL_KEYS[badge.eligibilityStatus];
  const statusLabel = statusKey ? t(statusKey) : badge.eligibilityStatus;

  return (
    <div className="absolute start-6 top-6 z-10">
      <div
        className={cn(
          "inline-flex items-center gap-2 rounded-lg px-3 py-2 backdrop-blur-sm",
          ELIGIBILITY_BG[badge.eligibilityStatus] ?? "bg-gray-500/10"
        )}
      >
        <span className="text-sm">
          {countryFlagEmoji(badge.passportCode)}
          {badge.passportName}
        </span>
        <span className="text-xs font-semibold">{statusLabel}</span>
        {badge.maxStayDays && stayAppliesTo(badge.eligibilityStatus) ? (
          <span className="ms-2 text-xs opacity-80">
            ({t("maxStayDays", { days: badge.maxStayDays })})
          </span>
        ) : null}
      </div>
      {/* The claim is the first sentence on the page, so its provenance is
          always open here: a popover at the top would cover what follows. */}
      <SourceBadge
        provenance={resolveProvenance(
          {
            sourceKind: badge.sourceKind as SourceKind | null,
            sourceUrls: badge.sourceUrls,
            lastVerifiedAt: badge.lastVerifiedAt,
            lastUpdatedAt: badge.lastUpdated,
          },
          locale
        )}
        labels={provenanceLabels(tCommon)}
        tone="photo"
        className="mt-1.5 block w-fit"
      />
    </div>
  );
}
