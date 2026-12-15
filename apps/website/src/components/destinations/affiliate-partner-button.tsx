"use client";

import { Button } from "@repo/ui";
import { cn } from "@repo/utils";
import { ExternalLink } from "lucide-react";
import Link from "next/link";

import { pushAffiliateClick } from "@/lib/analytics/affiliate-click";
import { generateAffiliateUrl } from "@/lib/services/affiliate-url";

interface AffiliatePartnerButtonProps {
  partnerSlug: string;
  partnerName: string;
  label: string;
  destinationCode: string;
  locale: string;
  passportCode?: string;
  visaType?: string;
  size?: "default" | "sm" | "lg";
  variant?: "default" | "outline" | "secondary";
  className?: string;
}

/**
 * AffiliatePartnerButton renders a CTA button that routes the user through an
 * affiliate tracking URL to a partner service (iVisa, Veeza.ai, Airalo, etc.).
 *
 * The button opens in a new tab to preserve the user's research session on
 * GetTravelVisa.com. UTM parameters are injected for commission attribution.
 */
export function AffiliatePartnerButton({
  partnerSlug,
  partnerName,
  label,
  destinationCode,
  locale,
  passportCode,
  visaType,
  size = "default",
  variant = "default",
  className,
}: AffiliatePartnerButtonProps) {
  const url = generateAffiliateUrl({
    partnerSlug,
    destinationCode,
    passportCode,
    visaType,
    locale,
  });

  return (
    <Link
      href={url}
      target="_blank"
      rel="sponsored noopener noreferrer"
      className={cn("w-full", className)}
      title={partnerName}
      aria-label={label}
      onClick={() =>
        pushAffiliateClick({
          partner: partnerSlug,
          destination: destinationCode,
          visa_type: visaType,
          locale,
          cta_location: "destination_card",
        })
      }
    >
      <Button size={size} variant={variant} className="w-full">
        {label} <ExternalLink className="ms-2 h-4 w-4" aria-hidden="true" />
      </Button>
    </Link>
  );
}
