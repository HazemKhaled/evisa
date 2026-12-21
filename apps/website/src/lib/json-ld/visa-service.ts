/**
 * Visa service schema.
 */

/**
 * Generate visa service JSON-LD for visa details pages.
 * Offer / price values are omitted for unverified records.
 */
export function generateVisaServiceJsonLd(service: {
  name: string;
  description: string;
  url: string;
  destinationName: string;
  destinationCode: string;
  providerName: string;
  providerUrl: string;
  fee?: number | null;
  currency: string;
  processingDays?: number | null;
  durationDays?: number | null;
  verified?: boolean;
  isFree?: boolean;
  image?: string;
  localizedServiceType?: string;
  localizedDestinationName?: string;
  localizedOfferDescription?: string;
  localizedProcessingTime?: string;
  localizedVisaTypeLabel?: string;
  localizedFeeLabel?: string;
  localizedDurationLabel?: string;
  localizedProcessingLabel?: string;
}) {
  const serviceType = service.localizedServiceType || service.name;
  const destinationName =
    service.localizedDestinationName || service.destinationName;
  const verified = service.verified === true;
  const offerDescription =
    service.localizedOfferDescription ||
    (service.durationDays != null
      ? `Valid for ${service.durationDays} days`
      : undefined);

  const offerPrice =
    service.isFree === true
      ? "0"
      : typeof service.fee === "number" && service.fee > 0
        ? service.fee.toString()
        : null;

  const additionalProperty: {
    "@type": string;
    name: string;
    value: string;
    valueReference?: string;
  }[] = [
    {
      "@type": "PropertyValue",
      name: service.localizedVisaTypeLabel || "Visa Type",
      value: service.name,
    },
  ];

  if (verified && offerPrice != null) {
    additionalProperty.push({
      "@type": "PropertyValue",
      name: service.localizedFeeLabel || "Fee",
      value:
        service.isFree === true ? "0" : `${service.fee} ${service.currency}`,
    });
  }

  if (verified && service.durationDays != null) {
    additionalProperty.push({
      "@type": "PropertyValue",
      name: service.localizedDurationLabel || "Duration",
      value: `${service.durationDays}`,
    });
  }

  if (verified && service.processingDays != null) {
    additionalProperty.push({
      "@type": "PropertyValue",
      name: service.localizedProcessingLabel || "Processing Time",
      value: service.localizedProcessingTime || `P${service.processingDays}D`,
      valueReference: "https://schema.org/Duration",
    });
  }

  return {
    "@context": "https://schema.org",
    "@type": "Service",
    name: service.name,
    description: service.description,
    url: service.url,
    ...(service.image && { image: service.image }),
    serviceType,
    provider: {
      "@type": "Organization",
      name: service.providerName,
      url: service.providerUrl,
    },
    areaServed: {
      "@type": "Country",
      name: destinationName,
      identifier: service.destinationCode,
    },
    ...(verified && offerPrice != null
      ? {
          offers: {
            "@type": "Offer",
            price: offerPrice,
            priceCurrency: service.currency,
            availability: "https://schema.org/InStock",
            ...(offerDescription ? { description: offerDescription } : {}),
          },
        }
      : {}),
    additionalProperty,
  };
}
