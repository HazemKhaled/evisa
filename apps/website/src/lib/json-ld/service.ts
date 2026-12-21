/**
 * Service schema.
 */

import type { Organization } from "./organization";
import { generateOrganizationJsonLd } from "./organization";

/**
 * Generate service JSON-LD
 */
export function generateServiceJsonLd(service: {
  name: string;
  description: string;
  provider: Organization;
  areaServed?: string;
  serviceType?: string;
}) {
  return {
    "@context": "https://schema.org",
    "@type": "Service",
    name: service.name,
    description: service.description,
    provider: generateOrganizationJsonLd(service.provider),
    ...(service.areaServed && { areaServed: service.areaServed }),
    ...(service.serviceType && { serviceType: service.serviceType }),
  };
}

/**
 * Generate service data with translations
 */
export function generateServiceData(
  t: (key: string) => string,
  organization: Organization
) {
  return {
    name: t("jsonld.service.name"),
    description: t("jsonld.service.description"),
    provider: organization,
    areaServed: t("jsonld.service.area_served"),
    serviceType: t("jsonld.service.service_type"),
  };
}
