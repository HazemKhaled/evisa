import { Badge } from "@repo/ui";
import { cn } from "@repo/utils";
import { ArrowLeftRight, Calendar, Clock, DollarSign } from "lucide-react";
import Link from "next/link";

import { getTranslation } from "@/app/i18n";
import type {
  DestinationWithVisaTypes,
  VisaTypeInfo,
} from "@/lib/services/country-service";
import { getAffiliatePartnersForVisaType } from "@/lib/services/visa-service";
import { humanizeKey, translateWithFallback } from "@/lib/utils/humanize-key";
import {
  formatVisaDaysLabel,
  formatVisaFeeLabel,
  visaVerifiedFromRecord,
} from "@/lib/utils/visa-display";
import {
  getCountryFlagEmoji,
  getVisaCategoryConfig,
  toVisaSlug,
} from "@/lib/utils/visa-type-utils";

import { AffiliatePartnerButton } from "./affiliate-partner-button";
import { RequiredDocuments } from "./required-documents";

interface VisaTypeDetailCardProps {
  visaType: VisaTypeInfo;
  destination: DestinationWithVisaTypes;
  locale: string;
  passportCode?: string;
  pairPage?: boolean;
  className?: string;
}

export async function VisaTypeDetailCard({
  visaType,
  destination,
  locale,
  passportCode,
  pairPage = false,
  className,
}: VisaTypeDetailCardProps) {
  const [{ t }, { t: tPage }] = await Promise.all([
    getTranslation(locale, "destination-page", {
      keyPrefix: "visaCard",
    }),
    getTranslation(locale, "destination-page"),
  ]);
  const flagEmoji = getCountryFlagEmoji(destination.code);
  const config = getVisaCategoryConfig(visaType.type);
  const typeLabel = translateWithFallback(
    tPage,
    `visaTypes.${visaType.type}`,
    humanizeKey(visaType.type)
  );
  const visaDetailUrl = `/${locale}/d/${destination.code}/v/${toVisaSlug(visaType.type)}`;
  // The localized template appends the word for "visa"; a label that already
  // carries it (the `evisa` token) would render "Evisa visa".
  const typeTitle = /visa$/i.test(typeLabel)
    ? typeLabel
    : t("visaType", { type: typeLabel });
  const verified = visaVerifiedFromRecord(visaType);
  const feeLabel = formatVisaFeeLabel(visaType, t, {
    free: "free",
    unknown: "notYetVerified",
  });
  // A value we do not have is not shown at all: a "not yet verified" tile
  // reads as a claim with no source behind it, and the board's rule is to hide
  // the field rather than invent or hedge a number.
  const processingLabel =
    verified && visaType.processingTime != null
      ? formatVisaDaysLabel(visaType.processingTime, true, t, {
          day: "days",
          days: "days",
          unknown: "notYetVerified",
        })
      : null;
  const durationLabel =
    verified && visaType.duration != null
      ? formatVisaDaysLabel(visaType.duration, true, t, {
          day: "days",
          days: "days",
          unknown: "notYetVerified",
        })
      : null;

  // Affiliate CTAs are secondary; DB errors must not 500 the destination page.
  let affiliatePartners: Awaited<
    ReturnType<typeof getAffiliatePartnersForVisaType>
  > = { primaryPartner: null, fallbackPartners: [] };
  try {
    affiliatePartners = await getAffiliatePartnersForVisaType(
      visaType.id,
      pairPage
    );
  } catch (error) {
    console.error(
      `Failed to load affiliate partners for visa type ${visaType.id}:`,
      error
    );
  }

  return (
    <div
      className={cn(
        "bg-card rounded-lg border transition-all duration-200 hover:shadow-lg",
        className
      )}
    >
      {/* Card Header */}
      <div className="border-b p-6">
        <div className="mb-2 flex items-start justify-between">
          <div className="flex items-center gap-2">
            <span aria-hidden="true" className="text-2xl">
              {flagEmoji}
            </span>
            <h3 className={cn("text-xl font-semibold", config.textClass)}>
              <Link href={visaDetailUrl} className="hover:underline">
                {t("visaType", { type: typeLabel })}
              </Link>
            </h3>
          </div>

          {/* Category Badge */}
          <Badge
            variant="secondary"
            className={cn("bg-primary/10 text-primary", config.badgeBgClass)}
          >
            {typeTitle}
          </Badge>
        </div>

        {/* Visa Type Badge */}
        <div className="inline-flex items-center gap-2">
          <Badge variant="secondary">{typeLabel}</Badge>
          {visaType.requiresInterview && (
            <Badge
              variant="destructive"
              className="bg-orange-100 text-orange-800 hover:bg-orange-200"
            >
              {t("interviewRequired")}
            </Badge>
          )}
        </div>
      </div>

      {/* Card Content */}
      <div className="space-y-4 p-6">
        {/* Key Details Grid */}
        <div className="grid grid-cols-2 gap-4">
          {/* Fee */}
          <div className="bg-muted/50 rounded-lg p-3 text-center">
            <div className="mb-1 flex items-center justify-center gap-1 text-xs text-gray-500">
              <DollarSign className="h-3 w-3" aria-hidden="true" />
              <span>{t("fee")}</span>
            </div>
            <div className="text-lg font-bold">{feeLabel}</div>
          </div>

          {/* Processing Time: only when a verified value exists */}
          {processingLabel && (
            <div className="bg-muted/50 rounded-lg p-3 text-center">
              <div className="mb-1 flex items-center justify-center gap-1 text-xs text-gray-500">
                <Clock className="h-3 w-3" aria-hidden="true" />
                <span>{t("processing")}</span>
              </div>
              <div className="text-lg font-bold">{processingLabel}</div>
            </div>
          )}

          {/* Duration: only when a verified value exists */}
          {durationLabel && (
            <div className="bg-muted/50 rounded-lg p-3 text-center">
              <div className="mb-1 flex items-center justify-center gap-1 text-xs text-gray-500">
                <Calendar className="h-3 w-3" aria-hidden="true" />
                <span>{t("validFor")}</span>
              </div>
              <div className="text-lg font-bold">{durationLabel}</div>
            </div>
          )}

          {/* Entry Type */}
          <div className="bg-muted/50 rounded-lg p-3 text-center">
            <div className="mb-1 flex items-center justify-center gap-1 text-xs text-gray-500">
              <ArrowLeftRight className="h-3 w-3" aria-hidden="true" />
              <span>{t("entryType")}</span>
            </div>
            <div className="text-lg font-bold">
              {visaType.isMultiEntry ? t("multiple") : t("single")}
            </div>
          </div>
        </div>

        {/* Additional Details */}
        <div className="space-y-3 text-sm">
          {/* Requirements Preview */}
          <div className="flex items-start gap-2">
            <svg
              className="text-muted-foreground mt-0.5 h-4 w-4 flex-shrink-0"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"
              />
            </svg>
            <div>
              <div className="text-foreground mb-1 font-medium">
                {t("requirements")}
              </div>
              <RequiredDocuments
                visaType={visaType}
                compact={true}
                locale={locale}
                destinationCode={destination.code}
                passportCode={passportCode}
              />
            </div>
          </div>

          {/* Interview Notice */}
          {visaType.requiresInterview && (
            <div className="flex items-start gap-2 rounded-lg border border-orange-200 bg-orange-50 p-3">
              <svg
                className="mt-0.5 h-4 w-4 flex-shrink-0 text-orange-600"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4c-.77-.833-1.964-.833-2.732 0L3.732 16.5c-.77.833.192 2.5 1.732 2.5z"
                />
              </svg>
              <div className="text-orange-800">
                <div className="font-medium">{t("interviewNote")}</div>
                <div className="mt-1 text-xs">{t("interviewDescription")}</div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Card Footer */}
      <div className="bg-muted/20 border-t p-6">
        <AffiliatePartnerButton
          partnerSlug={affiliatePartners.primaryPartner?.slug ?? "iVisa"}
          partnerName={affiliatePartners.primaryPartner?.name ?? "iVisa"}
          label={t("applyNow")}
          destinationCode={destination.code}
          locale={locale}
          passportCode={passportCode}
          visaType={visaType.name}
          size="sm"
          variant="default"
        />
      </div>
    </div>
  );
}
