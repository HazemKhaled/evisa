"use client";

import { Button } from "@repo/ui";
import { ExternalLink } from "lucide-react";
import Link from "next/link";

import { useTranslation } from "@/app/i18n/client";
import { pushAffiliateClick } from "@/lib/analytics/affiliate-click";
import { generateAffiliateUrl } from "@/lib/services/affiliate-url";

interface VisaTypeAffiliateCtaProps {
  visaType: string;
  destinationCode: string;
  locale: string;
}

/**
 * VisaTypeAffiliateCta renders the dynamic affiliate routing CTA on a visa
 * detail page. It falls back to a plain "Start Your Application" button when
 * no partner is available for this visa type.
 */
export function VisaTypeAffiliateCta({
  visaType,
  destinationCode,
  locale,
}: VisaTypeAffiliateCtaProps) {
  const { t } = useTranslation(locale, "common");
  const affiliateUrl = generateAffiliateUrl({
    partnerSlug: "iVisa",
    destinationCode,
    visaType,
    locale,
  });

  return (
    <Link
      href={affiliateUrl}
      target="_blank"
      rel="sponsored noopener noreferrer"
      onClick={() =>
        pushAffiliateClick({
          partner: "iVisa",
          destination: destinationCode,
          visa_type: visaType,
          locale,
          cta_location: "visa_detail",
        })
      }
    >
      <Button size="lg" className="w-full sm:w-auto">
        {t("buttons.startApplication")}{" "}
        <ExternalLink className="ms-2 h-4 w-4" />
      </Button>
    </Link>
  );
}
