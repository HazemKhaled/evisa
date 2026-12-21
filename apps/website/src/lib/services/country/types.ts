/**
 * Domain types for the country/destination service.
 */

export interface Country {
  code: string;
  name: string;
}

export interface CountryWithI18n extends Country {
  localizedName: string;
  heroImage: string | null;
  about: string | null;
  /**
   * When the destination's catalog row was last modified, so consumers (e.g.
   * the MCP endpoint) can expose a `lastUpdated` value.
   */
  updatedAt?: Date | string | null;
}

/**
 * Enhanced destination interface with visa type relationships
 */
export interface DestinationWithVisaTypes extends CountryWithI18n {
  visaTypes: VisaTypeInfo[];
  totalVisaTypes: number;
  hasVisaFreeEntry: boolean;
  hasVisaOnArrival: boolean;
  continent?: string;
  region?: string | null;
}

/**
 * Visa type information for destinations
 */
export interface VisaTypeInfo {
  id: number;
  type: string;
  name: string;
  duration: number | null;
  fee: number | null;
  currency: string;
  processingTime: number | null;
  maxStay: number | null;
  requiresInterview: boolean;
  isMultiEntry: boolean;
  documents: string[] | null;
  requirements: string[] | null;
  isFree: boolean;
}

/**
 * Destination metadata for catalog listings
 */
export interface DestinationMetadata {
  code: string;
  name: string;
  localizedName: string;
  heroImage: string | null;
  about: string | null;
  continent: string;
  region: string | null;
  totalVisaTypes: number;
  avgProcessingTime: number;
  minVisaFee: number;
  hasVisaFreeOptions: boolean;
}

export interface PaginatedDestinationsResponse {
  destinations: DestinationMetadata[];
  total: number;
  hasMore: boolean;
  currentPage: number;
  totalPages: number;
}
