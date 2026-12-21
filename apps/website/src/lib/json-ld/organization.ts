/**
 * Organization schema.
 */

import { env } from "../consts";

export interface Organization {
  name: string;
  url: string;
  logo?: string;
  description?: string;
  contactPoint?: {
    telephone?: string;
    contactType: string;
    email?: string;
  };
  address?: {
    streetAddress?: string;
    addressLocality?: string;
    addressRegion?: string;
    postalCode?: string;
    addressCountry: string;
  };
}

/**
 * Generate organization JSON-LD
 */
export function generateOrganizationJsonLd(organization: Organization) {
  return {
    "@context": "https://schema.org",
    "@type": "Organization",
    name: organization.name,
    url: organization.url,
    ...(organization.logo && { logo: organization.logo }),
    ...(organization.description && { description: organization.description }),
    ...(organization.contactPoint && {
      contactPoint: organization.contactPoint,
    }),
    ...(organization.address && { address: organization.address }),
  };
}

/**
 * Generate organization data with translations
 */
export function generateOrganizationData(
  t: (key: string) => string
): Organization {
  const baseUrl = env.baseUrl;
  return {
    name: t("jsonld.organization.name"),
    url: baseUrl,
    logo: `${baseUrl}/logo.png`,
    description: t("jsonld.organization.description"),
    contactPoint: {
      contactType: t("jsonld.organization.contact_type"),
      email: "info@gettravelvisa.com",
    },
  };
}
