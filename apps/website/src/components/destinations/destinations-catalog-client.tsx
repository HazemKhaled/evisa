"use client";

import { cn } from "@repo/utils";
import { ChevronDown, ChevronRight, Globe } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import type { DestinationMetadata } from "@/lib/services/country-service";

import { CountryCard, type VisaBadgeLabels } from "./country-card";
import { LetterIndexBar } from "./letter-index-bar";

export interface DestinationsCatalogTranslations {
  heroTitle: string;
  heroDescription: string;
  searchPlaceholder: string;
  searchLabel: string;
  continentLabel: string;
  regionLabel: string;
  groupByRegion: string;
  groupAlphabetically: string;
  resultsShowingTemplate: string;
  visaTypes: string;
  processingTime: string;
  viewDetails: string;
  days: string;
  notAvailable: string;
  emptyTitle: string;
  emptyDescription: string;
  emptyClearFilters: string;
  jumpToLetter: string;
  popularDestinations: string;
  loading: string;
  /** Badge copy for the catalog cards' visa-type pill. */
  visaBadges: VisaBadgeLabels;
  /** Screen-reader copy for controls that show only an icon. */
  aria: {
    clearSearch: string;
    removeSearchFilter: string;
    removeRegionFilter: string;
    destinationsByRegion: string;
    destinationsByLetter: string;
  };
  activeFilters: string;
  /** Label for destinations with no stored region ("Other"). */
  other: string;
  /** Stored continent/region value to localized label. */
  regionLabels: Record<string, string>;
}

export interface DestinationsCatalogProps {
  locale: string;
  destinations: DestinationMetadata[];
  translations: DestinationsCatalogTranslations;
}

interface GroupedDestinations {
  letter: string;
  items: DestinationMetadata[];
}

const LATIN_LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("");
const ARABIC_LETTERS = [
  "ا",
  "ب",
  "ت",
  "ث",
  "ج",
  "ح",
  "خ",
  "د",
  "ذ",
  "ر",
  "ز",
  "س",
  "ش",
  "ص",
  "ض",
  "ط",
  "ظ",
  "ع",
  "غ",
  "ف",
  "ق",
  "ك",
  "ل",
  "م",
  "ن",
  "ه",
  "و",
  "ي",
];

function getLetterSet(locale: string): string[] {
  if (locale === "ar") return ARABIC_LETTERS;
  return LATIN_LETTERS;
}

function getFirstLetter(name: string, locale: string): string {
  if (!name) return "#";
  const firstChar = name.trim().charAt(0).toUpperCase();

  if (locale === "ar") {
    // For Arabic, map to the closest Arabic letter
    const arabicMap: Record<string, string> = {
      أ: "ا",
      إ: "ا",
      آ: "ا",
      ء: "ا",
      ب: "ب",
      ت: "ت",
      ث: "ث",
      ج: "ج",
      ح: "ح",
      خ: "خ",
      د: "د",
      ذ: "ذ",
      ر: "ر",
      ز: "ز",
      س: "س",
      ش: "ش",
      ص: "ص",
      ض: "ض",
      ط: "ط",
      ظ: "ظ",
      ع: "ع",
      غ: "غ",
      ف: "ف",
      ق: "ق",
      ك: "ك",
      ل: "ل",
      م: "م",
      ن: "ن",
      ه: "ه",
      و: "و",
      ي: "ي",
      ى: "ي",
    };
    return arabicMap[firstChar] || "#";
  }

  // Latin diacritics folding
  const latinMap: Record<string, string> = {
    Á: "A",
    À: "A",
    Â: "A",
    Ä: "A",
    Ã: "A",
    Å: "A",
    Ć: "C",
    Ĉ: "C",
    Ċ: "C",
    Č: "C",
    Ď: "D",
    Đ: "D",
    É: "E",
    È: "E",
    Ê: "E",
    Ë: "E",
    Ĝ: "G",
    Ğ: "G",
    Ġ: "G",
    Ģ: "G",
    Ĥ: "H",
    Ħ: "H",
    Í: "I",
    Ì: "I",
    Î: "I",
    Ï: "I",
    Ĵ: "J",
    Ķ: "K",
    Ĺ: "L",
    Ļ: "L",
    Ľ: "L",
    Ŀ: "L",
    Ł: "L",
    Ñ: "N",
    Ń: "N",
    Ņ: "N",
    Ň: "N",
    Ó: "O",
    Ò: "O",
    Ô: "O",
    Ö: "O",
    Õ: "O",
    Ø: "O",
    Ŕ: "R",
    Ŗ: "R",
    Ř: "R",
    Ś: "S",
    Ŝ: "S",
    Ş: "S",
    Š: "S",
    ß: "S",
    Ţ: "T",
    Ť: "T",
    Ŧ: "T",
    Ú: "U",
    Ù: "U",
    Û: "U",
    Ü: "U",
    Ũ: "U",
    Ū: "U",
    Ŭ: "U",
    Ů: "U",
    Ŵ: "W",
    Ý: "Y",
    Ÿ: "Y",
    Ź: "Z",
    Ż: "Z",
    Ž: "Z",
  };

  return latinMap[firstChar] || firstChar || "#";
}

function groupByLetter(
  destinations: DestinationMetadata[],
  locale: string
): GroupedDestinations[] {
  const letterSet = getLetterSet(locale);
  const groups = new Map<string, DestinationMetadata[]>();

  destinations.forEach(dest => {
    const letter = getFirstLetter(dest.localizedName, locale);
    if (!groups.has(letter)) {
      groups.set(letter, []);
    }
    groups.get(letter)?.push(dest);
  });

  // Ensure all letters in the set have an entry (even if empty)
  const result: GroupedDestinations[] = letterSet.map(letter => ({
    letter,
    items: groups.get(letter) || [],
  }));

  // Add # bucket for non-alphabetic
  const otherItems: DestinationMetadata[] = [];
  groups.forEach((items, letter) => {
    if (!letterSet.includes(letter) && letter !== "#") {
      otherItems.push(...items);
    }
  });
  if (otherItems.length > 0) {
    result.push({ letter: "#", items: otherItems });
  }

  return result;
}

function groupByRegion(
  destinations: DestinationMetadata[],
  otherLabel: string
): Record<string, DestinationMetadata[]> {
  const groups: Record<string, DestinationMetadata[]> = {};
  destinations.forEach(dest => {
    const region = dest.region || dest.continent || otherLabel;
    if (!groups[region]) groups[region] = [];
    groups[region].push(dest);
  });
  return groups;
}

export function DestinationsCatalogClient({
  locale,
  destinations,
  translations,
}: DestinationsCatalogProps) {
  // State
  const [searchQuery, setSearchQuery] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [selectedRegion, setSelectedRegion] = useState<string>("all");
  const [groupBy, setGroupBy] = useState<"alphabetical" | "region">(
    "alphabetical"
  );
  const [activeLetter, setActiveLetter] = useState<string | null>(null);
  const [isSticky, setIsSticky] = useState(false);
  const [showRegionDropdown, setShowRegionDropdown] = useState(false);

  // Refs
  const headerRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  // Debounce search
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchQuery.trim().toLowerCase());
    }, 150);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  // Sticky header on scroll
  useEffect(() => {
    const handleScroll = () => {
      const header = headerRef.current;
      if (header) {
        const rect = header.getBoundingClientRect();
        setIsSticky(rect.bottom <= 0);
      }
    };
    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  // Scroll to letter
  const scrollToLetter = useCallback((letter: string) => {
    const element = document.getElementById(`letter-${letter}`);
    if (element) {
      element.scrollIntoView({ behavior: "smooth", block: "start" });
      setActiveLetter(letter);
      // Update URL hash without reload
      if (typeof window !== "undefined") {
        history.replaceState(null, "", `#letter-${letter}`);
      }
    }
  }, []);

  // Handle scroll spy for active letter
  useEffect(() => {
    const observer = new IntersectionObserver(
      entries => {
        entries.forEach(entry => {
          if (entry.isIntersecting) {
            const letter = entry.target.id.replace("letter-", "");
            setActiveLetter(letter);
          }
        });
      },
      { rootMargin: "-100px 0px -66% 0px", threshold: 0 }
    );

    document
      .querySelectorAll('[id^="letter-"]')
      .forEach(el => observer.observe(el));
    return () => observer.disconnect();
  }, []);

  // Filter destinations
  const filteredDestinations = useMemo(() => {
    let result = destinations;

    if (debouncedSearch) {
      result = result.filter(
        d =>
          d.localizedName.toLowerCase().includes(debouncedSearch) ||
          d.code.toLowerCase().includes(debouncedSearch)
      );
    }

    if (selectedRegion !== "all") {
      result = result.filter(
        d =>
          (d.region || d.continent)?.toLowerCase() ===
          selectedRegion.toLowerCase()
      );
    }

    return result;
  }, [destinations, debouncedSearch, selectedRegion]);

  // Group destinations
  const grouped = useMemo(():
    GroupedDestinations[] | Record<string, DestinationMetadata[]> => {
    if (groupBy === "region") {
      return groupByRegion(filteredDestinations, translations.other);
    }
    return groupByLetter(filteredDestinations, locale);
  }, [filteredDestinations, groupBy, locale, translations.other]);

  // Get available letters for the index bar
  const availableLetters = useMemo(() => {
    if (groupBy === "region") return [];
    const letters = new Set<string>();
    filteredDestinations.forEach(d => {
      letters.add(getFirstLetter(d.localizedName, locale));
    });
    return Array.from(letters);
  }, [filteredDestinations, groupBy, locale]);

  // Get unique regions for dropdown
  const regions = useMemo(() => {
    const regionSet = new Set<string>();
    destinations.forEach(d => {
      if (d.region) regionSet.add(d.region);
      else if (d.continent) regionSet.add(d.continent);
    });
    return Array.from(regionSet).sort();
  }, [destinations]);

  const totalFiltered = filteredDestinations.length;
  const resultsText = translations.resultsShowingTemplate
    .replace("__COUNT__", String(totalFiltered))
    .replace("__TOTAL__", String(destinations.length));

  const handleSearchChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setSearchQuery(e.target.value);
    setActiveLetter(null);
  };

  const handleClearFilters = () => {
    setSearchQuery("");
    setSelectedRegion("all");
    setGroupBy("alphabetical");
    setActiveLetter(null);
  };

  const hasActiveFilters = searchQuery || selectedRegion !== "all";

  return (
    <div className="bg-background min-h-screen">
      {/* Hero Section */}
      <header ref={headerRef} className="relative">
        <section className="from-primary/5 relative bg-gradient-to-br via-blue-50 to-purple-50 py-12 sm:py-16 lg:py-20">
          <div className="container mx-auto px-4">
            <div className="mx-auto max-w-4xl text-center">
              <h1 className="hero-gradient-heading from-primary mb-6 bg-gradient-to-r via-blue-600 to-purple-600 bg-clip-text text-4xl font-bold text-transparent sm:text-5xl lg:text-6xl">
                {translations.heroTitle}
              </h1>
              <p className="text-muted-foreground mx-auto mb-8 max-w-2xl text-xl">
                {translations.heroDescription}
              </p>

              {/* Search & Filter Bar */}
              <div
                className={cn(
                  "flex flex-col gap-4",
                  isSticky && "sticky top-4 z-50"
                )}
              >
                <div className="relative">
                  <label htmlFor="destination-search" className="sr-only">
                    {translations.searchLabel}
                  </label>
                  <input
                    ref={searchRef}
                    id="destination-search"
                    type="search"
                    placeholder={translations.searchPlaceholder}
                    value={searchQuery}
                    onChange={handleSearchChange}
                    className="focus:ring-primary focus:border-primary w-full rounded-lg border bg-white/80 px-4 py-3 ps-10 shadow-sm backdrop-blur-sm focus:ring-2"
                    autoComplete="off"
                    aria-autocomplete="list"
                  />
                  <svg
                    className="text-muted-foreground absolute start-3 top-1/2 h-5 w-5 -translate-y-1/2"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                    aria-hidden="true"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"
                    />
                  </svg>
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery("")}
                      className="text-muted-foreground hover:text-foreground absolute end-3 top-1/2 -translate-y-1/2"
                      aria-label={translations.aria.clearSearch}
                    >
                      <svg
                        className="h-5 w-5"
                        fill="none"
                        stroke="currentColor"
                        viewBox="0 0 24 24"
                        aria-hidden="true"
                      >
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          strokeWidth={2}
                          d="M6 18L18 6M6 6l12 12"
                        />
                      </svg>
                    </button>
                  )}
                </div>

                <div className="flex flex-col items-stretch gap-3 sm:flex-row">
                  {/* Region Filter */}
                  <div className="relative flex-1">
                    <label htmlFor="region-filter" className="sr-only">
                      {translations.regionLabel}
                    </label>
                    <div className="relative">
                      <button
                        id="region-filter"
                        type="button"
                        onClick={() =>
                          setShowRegionDropdown(!showRegionDropdown)
                        }
                        className={cn(
                          "w-full rounded-lg border bg-white/80 px-4 py-3 shadow-sm backdrop-blur-sm",
                          "flex items-center justify-between gap-2",
                          "focus:ring-primary focus:border-primary focus:ring-2",
                          selectedRegion !== "all" &&
                            "border-primary text-primary"
                        )}
                        aria-expanded={showRegionDropdown}
                        aria-haspopup="listbox"
                      >
                        <Globe className="h-4 w-4" aria-hidden="true" />
                        <span className="flex-1 truncate text-start">
                          {selectedRegion === "all"
                            ? translations.continentLabel
                            : (translations.regionLabels[selectedRegion] ??
                              selectedRegion)}
                        </span>
                        <ChevronDown
                          className={cn(
                            "text-muted-foreground h-4 w-4 transition-transform",
                            showRegionDropdown && "rotate-180"
                          )}
                          aria-hidden="true"
                        />
                      </button>

                      {showRegionDropdown && (
                        <div className="absolute z-50 mt-1 max-h-60 w-full overflow-auto rounded-lg border bg-white shadow-lg">
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedRegion("all");
                              setShowRegionDropdown(false);
                            }}
                            className={cn(
                              "hover:bg-muted w-full px-4 py-2 text-start",
                              selectedRegion === "all" &&
                                "bg-primary/10 text-primary"
                            )}
                          >
                            {translations.continentLabel} (
                            {translations.groupAlphabetically})
                          </button>
                          {regions.map(region => (
                            <button
                              key={region}
                              type="button"
                              onClick={() => {
                                setSelectedRegion(region);
                                setShowRegionDropdown(false);
                              }}
                              className={cn(
                                "hover:bg-muted w-full px-4 py-2 text-start",
                                selectedRegion === region &&
                                  "bg-primary/10 text-primary"
                              )}
                            >
                              {translations.regionLabels[region] ?? region}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Group By Toggle */}
                  <div className="relative">
                    <label htmlFor="group-toggle" className="sr-only">
                      {translations.groupByRegion}
                    </label>
                    <button
                      id="group-toggle"
                      type="button"
                      onClick={() =>
                        setGroupBy(g =>
                          g === "alphabetical" ? "region" : "alphabetical"
                        )
                      }
                      className={cn(
                        "w-full rounded-lg border bg-white/80 px-4 py-3 shadow-sm backdrop-blur-sm sm:w-auto",
                        "flex items-center justify-center gap-2",
                        "focus:ring-primary focus:border-primary focus:ring-2",
                        groupBy === "region" &&
                          "border-primary bg-primary/10 text-primary"
                      )}
                      aria-pressed={groupBy === "region"}
                    >
                      <ChevronRight
                        className={cn(
                          "h-4 w-4 transition-transform",
                          groupBy === "region" && "rotate-90 rtl:-rotate-90"
                        )}
                        aria-hidden="true"
                      />
                      <span>
                        {groupBy === "alphabetical"
                          ? translations.groupByRegion
                          : translations.groupAlphabetically}
                      </span>
                    </button>
                  </div>
                </div>

                {/* Active Filters */}
                {hasActiveFilters && (
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-muted-foreground text-sm">
                      {translations.activeFilters}
                    </span>
                    {searchQuery && (
                      <span className="bg-primary/10 text-primary inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs">
                        {translations.searchLabel}: "{searchQuery}"
                        <button
                          type="button"
                          onClick={() => setSearchQuery("")}
                          aria-label={translations.aria.removeSearchFilter}
                        >
                          <svg
                            className="h-3 w-3"
                            fill="none"
                            stroke="currentColor"
                            viewBox="0 0 24 24"
                          >
                            <path
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              strokeWidth={2}
                              d="M6 18L18 6M6 6l12 12"
                            />
                          </svg>
                        </button>
                      </span>
                    )}
                    {selectedRegion !== "all" && (
                      <span className="bg-primary/10 text-primary inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs">
                        {translations.regionLabel}:{" "}
                        {translations.regionLabels[selectedRegion] ??
                          selectedRegion}
                        <button
                          type="button"
                          onClick={() => setSelectedRegion("all")}
                          aria-label={translations.aria.removeRegionFilter}
                        >
                          <svg
                            className="h-3 w-3"
                            fill="none"
                            stroke="currentColor"
                            viewBox="0 0 24 24"
                          >
                            <path
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              strokeWidth={2}
                              d="M6 18L18 6M6 6l12 12"
                            />
                          </svg>
                        </button>
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={handleClearFilters}
                      className="text-muted-foreground hover:text-foreground text-sm"
                    >
                      {translations.emptyClearFilters}
                    </button>
                  </div>
                )}
              </div>

              <div
                className="text-muted-foreground mt-4 text-sm"
                aria-live="polite"
              >
                {resultsText}
              </div>
            </div>
          </div>
        </section>
      </header>

      {/* Letter Index Bar */}
      {(groupBy === "alphabetical" || totalFiltered > 0) && (
        <LetterIndexBar
          locale={locale}
          activeLetter={activeLetter}
          onLetterClick={scrollToLetter}
          availableLetters={availableLetters}
          translations={{
            jumpTo: translations.jumpToLetter,
            ariaLabel: translations.aria.destinationsByLetter,
          }}
        />
      )}

      {/* Destinations Grid */}
      <main id="main-content" className="container mx-auto px-4 py-12">
        {totalFiltered === 0 ? (
          <div className="py-16 text-center">
            <div className="bg-muted mx-auto mb-6 flex h-24 w-24 items-center justify-center rounded-full">
              <svg
                className="text-muted-foreground h-12 w-12"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
                aria-hidden="true"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"
                />
              </svg>
            </div>
            <h2 className="mb-2 text-2xl font-semibold">
              {translations.emptyTitle}
            </h2>
            <p className="text-muted-foreground mx-auto mb-6 max-w-md">
              {translations.emptyDescription}
            </p>
            <button
              type="button"
              onClick={handleClearFilters}
              className="bg-primary text-primary-foreground hover:bg-primary/90 inline-flex items-center rounded-lg px-6 py-3 transition-colors"
            >
              {translations.emptyClearFilters}
            </button>
          </div>
        ) : groupBy === "region" ? (
          <div
            className="space-y-12"
            role="list"
            aria-label={translations.aria.destinationsByRegion}
          >
            {Object.entries(
              grouped as Record<string, DestinationMetadata[]>
            ).map(([region, items]) => (
              <section
                key={region}
                id={`region-${region.toLowerCase().replace(/\s+/g, "-")}`}
                className="space-y-6"
                role="listitem"
              >
                <h2 className="text-foreground border-b pb-2 text-2xl font-bold">
                  {translations.regionLabels[region] ?? region}
                </h2>
                <div
                  className={cn(
                    "grid gap-6",
                    "sm:grid-cols-2",
                    "md:grid-cols-3",
                    "lg:grid-cols-4",
                    "xl:grid-cols-5"
                  )}
                  role="list"
                >
                  {items.map((destination: DestinationMetadata) => (
                    <CountryCard
                      key={destination.code}
                      code={destination.code}
                      localizedName={destination.localizedName}
                      visaType={
                        destination.hasVisaFreeOptions
                          ? "check-requirements"
                          : destination.totalVisaTypes > 0
                            ? "evisa"
                            : "visa"
                      }
                      href={`/${locale}/d/${destination.code}`}
                      heroImage={destination.heroImage}
                      visaBadges={translations.visaBadges}
                    />
                  ))}
                </div>
              </section>
            ))}
          </div>
        ) : (
          <div
            className="space-y-8"
            role="list"
            aria-label={translations.aria.destinationsByLetter}
          >
            {(grouped as GroupedDestinations[]).map(
              ({ letter, items }) =>
                items.length > 0 && (
                  <section
                    key={letter}
                    id={`letter-${letter}`}
                    className="space-y-6"
                    role="listitem"
                  >
                    <h2
                      className="text-foreground border-b pb-2 text-2xl font-bold"
                      id={`heading-${letter}`}
                    >
                      {letter}
                    </h2>
                    <div
                      className={cn(
                        "grid gap-6",
                        "sm:grid-cols-2",
                        "md:grid-cols-3",
                        "lg:grid-cols-4",
                        "xl:grid-cols-5"
                      )}
                      role="list"
                    >
                      {items.map((destination: DestinationMetadata) => (
                        <CountryCard
                          key={destination.code}
                          code={destination.code}
                          localizedName={destination.localizedName}
                          visaType={
                            destination.hasVisaFreeOptions
                              ? "check-requirements"
                              : destination.totalVisaTypes > 0
                                ? "evisa"
                                : "visa"
                          }
                          href={`/${locale}/d/${destination.code}`}
                          heroImage={destination.heroImage}
                          visaBadges={translations.visaBadges}
                        />
                      ))}
                    </div>
                  </section>
                )
            )}
          </div>
        )}
      </main>
    </div>
  );
}
