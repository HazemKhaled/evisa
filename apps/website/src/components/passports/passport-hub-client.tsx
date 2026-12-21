"use client";

import {
  Badge,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Tabs,
  TabsList,
  TabsTrigger,
} from "@repo/ui";
import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";

import {
  type ProvenanceLabels,
  SourceBadge,
} from "@/components/system/source-badge";
import type {
  PassportDestinationEntry,
  PassportDestinationStatus,
} from "@/lib/services/visa-service";
import { resolveProvenance, type SourceKind } from "@/lib/system/provenance";
import { stayAppliesTo } from "@/lib/utils/visa-display";

import { CountryFlag } from "../ui/country-flag";

export const PASSPORT_HUB_STATUS_STYLES: Record<
  PassportDestinationStatus,
  string
> = {
  visa_free: "border-green-300 bg-green-100 text-green-800",
  on_arrival: "border-blue-300 bg-blue-100 text-blue-800",
  eta: "border-amber-300 bg-amber-100 text-amber-800",
  required: "border-orange-300 bg-orange-100 text-orange-800",
  not_allowed: "border-red-300 bg-red-300/60 text-red-900",
  // No data, not a verdict: a neutral grey so it never reads as a refusal.
  unknown: "border-gray-300 bg-gray-100 text-gray-700",
};

export interface PassportHubTranslations {
  statusLabels: Record<PassportDestinationStatus, string>;
  tabs: {
    all: string;
    visaFree: string;
    onArrival: string;
    eta: string;
    required: string;
    notAllowed: string;
    unknown: string;
  };
  regions: Record<string, string>;
  resultsTemplate: string;
  empty: string;
  maxStayLabel: string;
  daysTemplate: string;
  viewDetails: string;
  /** The provenance sentence in this locale, for the source badge on each row. */
  sourceLabels: ProvenanceLabels;
}

export interface PassportHubClientProps {
  locale: string;
  passportCode: string;
  destinations: PassportDestinationEntry[];
  translations: PassportHubTranslations;
}

const STATUS_ORDER: PassportDestinationStatus[] = [
  "visa_free",
  "on_arrival",
  "eta",
  "required",
  "unknown",
  "not_allowed",
];

const STATUS_TAB_KEYS: Record<
  PassportDestinationStatus,
  keyof PassportHubTranslations["tabs"]
> = {
  visa_free: "visaFree",
  on_arrival: "onArrival",
  eta: "eta",
  required: "required",
  not_allowed: "notAllowed",
  unknown: "unknown",
};

/** "North America" (DB continent) → "north_america" (translation key). */
function continentToRegionKey(continent: string): string {
  return continent
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_|_$/g, "");
}

/**
 * Client-side filtering for the passport hub: status tabs plus a region
 * select, both as local state so switching filters never re-renders the
 * server component.
 */
export function PassportHubClient({
  locale,
  passportCode,
  destinations,
  translations,
}: PassportHubClientProps) {
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [regionFilter, setRegionFilter] = useState<string>("all");

  const regionOptions = useMemo(() => {
    const seen = new Set<string>();
    for (const destination of destinations) {
      if (destination.continent) {
        seen.add(continentToRegionKey(destination.continent));
      }
    }
    return [...seen].sort((a, b) =>
      (translations.regions[a] ?? a).localeCompare(translations.regions[b] ?? b)
    );
  }, [destinations, translations.regions]);

  const countsByStatus = useMemo(() => {
    const counts: Record<PassportDestinationStatus, number> = {
      visa_free: 0,
      on_arrival: 0,
      eta: 0,
      required: 0,
      unknown: 0,
      not_allowed: 0,
    };
    for (const destination of destinations) {
      counts[destination.eligibilityStatus] += 1;
    }
    return counts;
  }, [destinations]);

  const visibleDestinations = useMemo(
    () =>
      destinations.filter(
        destination =>
          (statusFilter === "all" ||
            destination.eligibilityStatus === statusFilter) &&
          (regionFilter === "all" ||
            continentToRegionKey(destination.continent ?? "") === regionFilter)
      ),
    [destinations, statusFilter, regionFilter]
  );

  return (
    <div>
      {/* Status filter tabs */}
      <Tabs
        value={statusFilter}
        onValueChange={setStatusFilter}
        className="mb-6"
      >
        <TabsList
          className="h-auto flex-wrap"
          aria-label={translations.tabs.all}
        >
          <TabsTrigger value="all">
            {translations.tabs.all} ({destinations.length})
          </TabsTrigger>
          {STATUS_ORDER.map(status => (
            <TabsTrigger key={status} value={status}>
              {translations.tabs[STATUS_TAB_KEYS[status]]} (
              {countsByStatus[status]})
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>

      {/* Region filter */}
      <div className="mb-6 flex items-center gap-3">
        <label
          htmlFor="passport-hub-region"
          className="text-sm font-medium whitespace-nowrap"
        >
          {translations.regions.label}
        </label>
        <Select value={regionFilter} onValueChange={setRegionFilter}>
          <SelectTrigger
            id="passport-hub-region"
            className="w-56"
            aria-label={translations.regions.label}
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">{translations.regions.all}</SelectItem>
            {regionOptions.map(regionKey => (
              <SelectItem key={regionKey} value={regionKey}>
                {translations.regions[regionKey] ?? regionKey}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <span
          data-testid="passport-hub-results-count"
          className="text-muted-foreground text-sm"
        >
          {translations.resultsTemplate.replace(
            "{{count}}",
            String(visibleDestinations.length)
          )}
        </span>
      </div>

      {/* Destination cards */}
      {visibleDestinations.length === 0 ? (
        <p
          data-testid="passport-hub-empty"
          className="text-muted-foreground rounded-lg border border-dashed p-8 text-center"
        >
          {translations.empty}
        </p>
      ) : (
        <ul
          data-testid="passport-hub-destination-list"
          className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3"
        >
          {visibleDestinations.map(destination => {
            const href = `/${locale}/d/${destination.destinationCode}/p/${passportCode}`;
            // A destination we hold no eligibility row for has no page to open:
            // its pair URL is not published, so the card must not link there.
            // It stays in the list because "we have no data" is the honest
            // answer, and it keeps the counts on this hub reconcilable.
            const hasSourcedRecord =
              destination.eligibilityStatus !== "unknown";

            const card = (
              <>
                <div className="mb-2 flex items-center justify-between gap-2">
                  <span className="flex items-center gap-2 font-semibold">
                    <CountryFlag code={destination.destinationCode} />
                    {destination.destinationName}
                  </span>
                  <Badge
                    variant="outline"
                    className={`me-7 ${PASSPORT_HUB_STATUS_STYLES[destination.eligibilityStatus]}`}
                  >
                    {translations.statusLabels[destination.eligibilityStatus]}
                  </Badge>
                </div>
                <div className="flex items-center justify-between text-sm">
                  {/* This slot answers "how long can I stay". A region here
                      read as a duration ("Max stay: Asia"), so when there is
                      no permitted stay we leave the slot empty rather than
                      fill it with something else. */}
                  <span className="text-muted-foreground">
                    {destination.maxStayDays &&
                    stayAppliesTo(destination.eligibilityStatus)
                      ? `${translations.maxStayLabel}: ${translations.daysTemplate.replace("{{days}}", String(destination.maxStayDays))}`
                      : null}
                  </span>
                  {hasSourcedRecord && (
                    <span className="text-primary inline-flex items-center gap-1 text-sm font-medium">
                      {translations.viewDetails}
                      <ArrowRight className="h-3.5 w-3.5 rtl:-scale-x-100" />
                    </span>
                  )}
                </div>
              </>
            );

            // Where the status came from, on the row itself. It sits outside
            // the card's <Link> on purpose: a button inside an anchor is
            // invalid, and a tap on the mark must not navigate.
            const provenance = resolveProvenance(
              {
                sourceKind: destination.sourceKind as SourceKind | null,
                sourceUrls: destination.sourceUrls,
                lastVerifiedAt: destination.lastVerifiedAt,
                lastUpdatedAt: destination.lastUpdated,
              },
              locale
            );

            return (
              <li key={destination.destinationCode} className="relative">
                {hasSourcedRecord ? (
                  <Link
                    href={href}
                    data-testid="passport-hub-destination-card"
                    data-destination={destination.destinationCode}
                    className="hover:border-primary/50 block h-full rounded-xl border p-4 transition-all hover:shadow-md"
                  >
                    {card}
                  </Link>
                ) : (
                  <div
                    data-testid="passport-hub-destination-card"
                    data-destination={destination.destinationCode}
                    data-sourced="false"
                    className="block h-full rounded-xl border border-dashed p-4"
                  >
                    {card}
                  </div>
                )}
                <SourceBadge
                  provenance={provenance}
                  labels={translations.sourceLabels}
                  align="end"
                  className="absolute end-3 top-3"
                />
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
