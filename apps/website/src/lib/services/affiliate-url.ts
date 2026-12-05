const PARTNER_AFFILIATE_ID_ENV: Record<string, string> = {
  iVisa: "NEXT_PUBLIC_IVISA_AFFILIATE_ID",
  veezaportal: "NEXT_PUBLIC_VEEZAPORTAL_AFFILIATE_ID",
  airalo: "NEXT_PUBLIC_AIRALO_AFFILIATE_ID",
};

const PARTNER_BASE_URLS: Record<string, string> = {
  iVisa: "https://www.ivisa.com",
  veezaportal: "https://veezaportal.com",
  airalo: "https://airalo.com",
};

function getPartnerAffiliateId(partnerSlug: string): string | undefined {
  const envKey = PARTNER_AFFILIATE_ID_ENV[partnerSlug];
  if (!envKey) {
    return undefined;
  }

  const value = process.env[envKey]?.trim();
  return value ? value : undefined;
}

/**
 * Generate an affiliate routing URL for a specific visa type with UTM tracking.
 * Pure helper — safe for client and server. Affiliate IDs are included only when
 * the matching NEXT_PUBLIC_* env var is set.
 */
export function generateAffiliateUrl({
  partnerSlug,
  destinationCode,
  passportCode,
  visaType,
  locale,
}: {
  partnerSlug: string;
  destinationCode: string;
  passportCode?: string;
  visaType?: string;
  locale: string;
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

  // Only include when configured — never invent partner IDs.
  const affiliateId = getPartnerAffiliateId(partnerSlug);
  if (affiliateId) {
    utmParams.set("affiliate_id", affiliateId);
  }

  const baseUrl =
    PARTNER_BASE_URLS[partnerSlug] || `https://${partnerSlug}.com`;

  return `${baseUrl}/apply?${utmParams.toString()}`;
}
