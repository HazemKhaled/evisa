const PARTNER_BASE_URLS: Record<string, string> = {
  iVisa: "https://www.ivisa.com",
  veezaportal: "https://veezaportal.com",
  airalo: "https://airalo.com",
  safetywing: "https://www.safetywing.com",
  welcomepickups: "https://www.welcomepickups.com",
};

function getPartnerAffiliateId(partnerSlug: string): string | undefined {
  // Next.js only inlines NEXT_PUBLIC_* when referenced as literals.
  let value: string | undefined;
  switch (partnerSlug) {
    case "iVisa":
      value = process.env.NEXT_PUBLIC_IVISA_AFFILIATE_ID;
      break;
    case "veezaportal":
      value = process.env.NEXT_PUBLIC_VEEZAPORTAL_AFFILIATE_ID;
      break;
    case "airalo":
      value = process.env.NEXT_PUBLIC_AIRALO_AFFILIATE_ID;
      break;
    case "safetywing":
      value = process.env.NEXT_PUBLIC_SAFETYWING_AFFILIATE_ID;
      break;
    case "welcomepickups":
      value = process.env.NEXT_PUBLIC_WELCOMEPICKUPS_AFFILIATE_ID;
      break;
    default:
      return undefined;
  }

  const trimmed = value?.trim();
  return trimmed ? trimmed : undefined;
}

/**
 * Generate an affiliate routing URL for a specific visa type with UTM tracking.
 * Pure helper — safe for client and server. Affiliate IDs are included only when
 * the matching NEXT_PUBLIC_* env var is set.
 *
 * `path` selects the landing path on the partner site; it defaults to "apply"
 * for visa application funnels and may be set to "" for partner homepages.
 */
export function generateAffiliateUrl({
  partnerSlug,
  destinationCode,
  passportCode,
  visaType,
  content,
  locale,
  path = "apply",
}: {
  partnerSlug: string;
  destinationCode: string;
  passportCode?: string;
  visaType?: string;
  content?: string;
  locale: string;
  /** Landing path on the partner site, without leading/trailing slashes. */
  path?: string;
}): string {
  const utmParams = new URLSearchParams({
    utm_source: "gettravelvisa.com",
    utm_medium: "referral",
    utm_campaign: "affiliate_cta",
    utm_term: locale,
    destination_code: destinationCode,
  });

  if (passportCode) {
    utmParams.set("passport_code", passportCode);
  }

  if (visaType) {
    utmParams.set("visa_type", visaType);
  }

  if (content) {
    utmParams.set("utm_content", content);
  }

  // Only include when configured — never invent partner IDs.
  const affiliateId = getPartnerAffiliateId(partnerSlug);
  if (affiliateId) {
    utmParams.set("affiliate_id", affiliateId);
  }

  const baseUrl =
    PARTNER_BASE_URLS[partnerSlug] || `https://${partnerSlug}.com`;

  const trimmedPath = path.replace(/^\/+|\/+$/g, "");

  return trimmedPath
    ? `${baseUrl}/${trimmedPath}?${utmParams.toString()}`
    : `${baseUrl}?${utmParams.toString()}`;
}
