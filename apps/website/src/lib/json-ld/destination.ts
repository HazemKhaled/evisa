/**
 * Destination (Place / TouristDestination) schema.
 */

import { env } from "../consts";
import type { DestinationWithVisaTypes } from "../services/country-service";
import { isVisaRecordVerified } from "../utils/visa-verification";

/**
 * Destination JSON-LD interface
 */
export interface DestinationPlace {
  name: string;
  description?: string;
  geo: {
    latitude?: number;
    longitude?: number;
  };
  address: {
    addressCountry: string;
    addressRegion?: string;
  };
  url: string;
  image?: string;
  containsPlace?: {
    name: string;
    description: string;
    priceRange?: string;
    processingTime?: string;
  }[];
}

/**
 * Generate destination place JSON-LD with visa information
 */
export function generateDestinationJsonLd(
  destination: DestinationWithVisaTypes,
  locale: string,
  travelToLabel = "Travel to",
  labels?: {
    travelDescriptionTemplate?: string;
    touristTypeAudience?: string;
    additionalPropertyTotalVisaTypes?: string;
    additionalPropertyVisaFreeEntry?: string;
    additionalPropertyVisaOnArrival?: string;
    visaDescriptionTemplate?: string;
    visaServiceType?: string;
    visaOfferDescriptionTemplate?: string;
    additionalPropertyProcessingTime?: string;
  }
): Record<string, unknown> {
  const baseUrl = env.baseUrl;
  const destinationUrl = `${baseUrl}/${locale}/d/${destination.code}`;

  const touristDestination = {
    "@id": `${destinationUrl}#tourist-destination`,
    "@type": "TouristDestination",
    name: destination.localizedName,
    description: destination.about,
    url: destinationUrl,
    ...(destination.heroImage && { image: destination.heroImage }),
    ...(destination.continent && {
      containedInPlace: {
        "@type": "AdministrativeArea",
        name: destination.continent,
      },
    }),
    touristType: {
      "@type": "Audience",
      audienceType: labels?.touristTypeAudience || "Tourists",
    },
    additionalProperty: [
      {
        "@type": "PropertyValue",
        name: labels?.additionalPropertyTotalVisaTypes || "Total Visa Types",
        value: destination.totalVisaTypes.toString(),
      },
      {
        "@type": "PropertyValue",
        name: labels?.additionalPropertyVisaFreeEntry || "Visa Free Entry",
        value: destination.hasVisaFreeEntry.toString(),
      },
      {
        "@type": "PropertyValue",
        name: labels?.additionalPropertyVisaOnArrival || "Visa on Arrival",
        value: destination.hasVisaOnArrival.toString(),
      },
    ],
  };

  const travelAction = {
    "@type": "TravelAction",
    name: `${travelToLabel} ${destination.localizedName}`,
    description:
      labels?.travelDescriptionTemplate?.replace(
        "{destination}",
        destination.localizedName
      ) ||
      `Visa requirements and travel information for ${destination.localizedName}`,
    object: {
      "@id": `${destinationUrl}#tourist-destination`,
    },
    ...(destination.hasVisaFreeEntry && {
      additionalType: "https://schema.org/VisaFreeTravel",
    }),
  };

  const visaServices = destination.visaTypes.map(visa => {
    const verified = isVisaRecordVerified(visa);
    const offerPrice =
      verified && visa.isFree
        ? "0"
        : verified && typeof visa.fee === "number" && visa.fee > 0
          ? visa.fee.toString()
          : null;

    return {
      "@type": "Service",
      name: visa.name,
      description:
        labels?.visaDescriptionTemplate
          ?.replace("{type}", visa.type)
          .replace("{destination}", destination.localizedName) ||
        `${visa.type} visa for ${destination.localizedName}`,
      serviceType: labels?.visaServiceType || "Visa Application Service",
      areaServed: {
        "@id": `${destinationUrl}#tourist-destination`,
      },
      ...(offerPrice != null
        ? {
            hasOfferCatalog: {
              "@type": "OfferCatalog",
              name: `${visa.name} Offers`,
              itemListElement: [
                {
                  "@type": "Offer",
                  itemOffered: {
                    "@id": `${destinationUrl}#service-${visa.name.toLowerCase().replace(/\s+/g, "-")}`,
                  },
                  price: offerPrice,
                  priceCurrency: visa.currency,
                  availability: "https://schema.org/InStock",
                  description:
                    visa.duration != null
                      ? labels?.visaOfferDescriptionTemplate?.replace(
                          "{days}",
                          visa.duration.toString()
                        ) || `Valid for ${visa.duration} days`
                      : undefined,
                },
              ],
            },
          }
        : {}),
      ...(verified && visa.processingTime != null
        ? {
            additionalProperty: [
              {
                "@type": "PropertyValue",
                name:
                  labels?.additionalPropertyProcessingTime || "Processing Time",
                value: `P${visa.processingTime}D`,
                valueReference: "https://schema.org/Duration",
              },
            ],
          }
        : {}),
    };
  });

  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Country",
        "@id": `${destinationUrl}#country`,
        name: destination.localizedName,
        alternateName: destination.code,
      },
      touristDestination,
      travelAction,
      ...visaServices,
    ],
  };
}
