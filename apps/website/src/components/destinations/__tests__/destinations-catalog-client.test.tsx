import { act, fireEvent, render, screen, within } from "@testing-library/react";
import type { ComponentProps } from "react";

import type { DestinationMetadata } from "@/lib/services/country-service";

import { DestinationsCatalogClient } from "../destinations-catalog-client";

type CatalogProps = ComponentProps<typeof DestinationsCatalogClient>;

const translations: CatalogProps["translations"] = {
  heroTitle: "Explore Destinations",
  heroDescription: "Find visa requirements",
  searchPlaceholder: "Search destinations",
  searchLabel: "Search",
  continentLabel: "All continents",
  regionLabel: "Region",
  groupByRegion: "Group by region",
  groupAlphabetically: "Group alphabetically",
  resultsShowingTemplate: "Showing __COUNT__ of __TOTAL__ destinations",
  visaTypes: "Visa types",
  processingTime: "Processing time",
  viewDetails: "View details",
  days: "days",
  notAvailable: "Not available",
  emptyTitle: "No destinations found",
  emptyDescription: "Try different filters",
  emptyClearFilters: "Clear filters",
  jumpToLetter: "Jump to",
  popularDestinations: "Popular destinations",
  loading: "Loading",
  visaBadges: {
    evisa: "eVisa",
    eta: "ETA",
    visaFree: "Visa-free",
    checkRequirements: "Check requirements",
    onArrival: "On Arrival",
    visa: "Visa",
  },
  aria: {
    clearSearch: "Clear search",
    removeSearchFilter: "Remove search filter",
    removeRegionFilter: "Remove region filter",
    destinationsByRegion: "Destinations by region",
    destinationsByLetter: "Destinations by letter",
  },
  activeFilters: "Active filters:",
  other: "Other",
  regionLabels: {
    Asia: "Asia",
    Europe: "Europe",
    "Eastern Asia": "Eastern Asia",
    "Western Europe": "Western Europe",
    "South America": "South America",
  },
};

const makeDestination = (
  overrides: Partial<DestinationMetadata> = {}
): DestinationMetadata => ({
  code: "JP",
  name: "Japan",
  localizedName: "Japan",
  heroImage: null,
  about: null,
  continent: "Asia",
  region: "Eastern Asia",
  totalVisaTypes: 3,
  avgProcessingTime: 5,
  minVisaFee: 25,
  hasVisaFreeOptions: false,
  ...overrides,
});

const destinations: DestinationMetadata[] = [
  makeDestination({ code: "JP", localizedName: "Japan" }),
  makeDestination({
    code: "FR",
    name: "France",
    localizedName: "France",
    continent: "Europe",
    region: "Western Europe",
  }),
  makeDestination({
    code: "BR",
    name: "Brazil",
    localizedName: "Brasil",
    continent: "South America",
    region: null,
  }),
  makeDestination({
    code: "3X",
    name: "3M",
    localizedName: "3M",
    continent: "Other",
    region: null,
  }),
];

const renderCatalog = (
  overrides: Partial<CatalogProps> = {},
  destinationList: DestinationMetadata[] = destinations
) =>
  render(
    <DestinationsCatalogClient
      locale="en"
      destinations={destinationList}
      translations={translations}
      {...overrides}
    />
  );

const openRegionDropdown = () => {
  fireEvent.click(screen.getByRole("button", { name: "Region" }));
};

class FakeIntersectionObserver {
  static instances: FakeIntersectionObserver[] = [];
  callback: IntersectionObserverCallback;
  observe = jest.fn();
  unobserve = jest.fn();
  disconnect = jest.fn();

  constructor(callback: IntersectionObserverCallback) {
    this.callback = callback;
    FakeIntersectionObserver.instances.push(this);
  }

  takeRecords(): IntersectionObserverEntry[] {
    return [];
  }
}

describe("DestinationsCatalogClient", () => {
  beforeEach(() => {
    jest.useFakeTimers();
  });

  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it("renders the hero, results count, and alphabetical groups", () => {
    renderCatalog();

    expect(
      screen.getByRole("heading", { name: "Explore Destinations" })
    ).toBeInTheDocument();
    expect(screen.getByText("Showing 4 of 4 destinations")).toBeInTheDocument();
    const main = within(screen.getByRole("main"));
    expect(main.getByRole("heading", { name: "J" })).toBeInTheDocument();
    expect(main.getByRole("heading", { name: "F" })).toBeInTheDocument();
    expect(main.getByRole("heading", { name: "B" })).toBeInTheDocument();
    expect(main.getByText("Japan")).toBeInTheDocument();
    expect(main.getByText("France")).toBeInTheDocument();
    expect(main.getByText("Brasil")).toBeInTheDocument();
  });

  it("puts non-alphabetic names into the # bucket", () => {
    renderCatalog();

    const main = within(screen.getByRole("main"));
    expect(main.getByRole("heading", { name: "#" })).toBeInTheDocument();
    expect(main.getByText("3M")).toBeInTheDocument();
  });

  it("folds Latin diacritics into their base letter", () => {
    renderCatalog({}, [
      makeDestination({
        code: "EG",
        name: "Égypte",
        localizedName: "Égypte",
        continent: "Africa",
        region: null,
      }),
    ]);

    const main = within(screen.getByRole("main"));
    expect(main.getByRole("heading", { name: "E" })).toBeInTheDocument();
    expect(main.getByText("Égypte")).toBeInTheDocument();
  });

  it("groups Arabic names under Arabic letters, mapping hamza variants", () => {
    renderCatalog({ locale: "ar" }, [
      makeDestination({
        code: "DE",
        name: "Germany",
        localizedName: "ألمانيا",
        continent: "Europe",
        region: null,
      }),
      makeDestination({
        code: "QA",
        name: "Qatar",
        localizedName: "قطر",
        continent: "Asia",
        region: null,
      }),
    ]);

    const main = within(screen.getByRole("main"));
    expect(main.getByRole("heading", { name: "ا" })).toBeInTheDocument();
    expect(main.getByRole("heading", { name: "ق" })).toBeInTheDocument();
    expect(main.getByText("ألمانيا")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Jump to ب" })
    ).toBeInTheDocument();
  });

  it("filters by name after the search debounce", () => {
    renderCatalog();

    fireEvent.change(screen.getByLabelText("Search"), {
      target: { value: "jap" },
    });
    expect(screen.getByText("France")).toBeInTheDocument();

    act(() => {
      jest.advanceTimersByTime(200);
    });

    expect(screen.queryByText("France")).not.toBeInTheDocument();
    expect(screen.getByText("Japan")).toBeInTheDocument();
    expect(screen.getByText("Showing 1 of 4 destinations")).toBeInTheDocument();
  });

  it("filters by code after the search debounce", () => {
    renderCatalog();

    fireEvent.change(screen.getByLabelText("Search"), {
      target: { value: "3x" },
    });
    act(() => {
      jest.advanceTimersByTime(200);
    });

    expect(screen.getByText("3M")).toBeInTheDocument();
    expect(screen.queryByText("Japan")).not.toBeInTheDocument();
  });

  it("clears the query with the search reset button", () => {
    renderCatalog();

    fireEvent.change(screen.getByLabelText("Search"), {
      target: { value: "jap" },
    });
    act(() => {
      jest.advanceTimersByTime(200);
    });
    fireEvent.click(screen.getByRole("button", { name: "Clear search" }));
    act(() => {
      jest.advanceTimersByTime(200);
    });

    expect(screen.getByLabelText("Search")).toHaveValue("");
    expect(screen.getByText("France")).toBeInTheDocument();
    expect(screen.getByText("Showing 4 of 4 destinations")).toBeInTheDocument();
  });

  it("removes the search filter chip", () => {
    renderCatalog();

    fireEvent.change(screen.getByLabelText("Search"), {
      target: { value: "jap" },
    });
    act(() => {
      jest.advanceTimersByTime(200);
    });
    expect(screen.getByText('Search: "jap"')).toBeInTheDocument();

    fireEvent.click(
      screen.getByRole("button", { name: "Remove search filter" })
    );
    act(() => {
      jest.advanceTimersByTime(200);
    });

    expect(screen.getByText("France")).toBeInTheDocument();
    expect(screen.getByText("Showing 4 of 4 destinations")).toBeInTheDocument();
  });

  it("opens the region dropdown and filters by region", () => {
    renderCatalog();

    const trigger = screen.getByRole("button", { name: "Region" });
    fireEvent.click(trigger);
    expect(trigger).toHaveAttribute("aria-expanded", "true");

    fireEvent.click(screen.getByRole("button", { name: "Eastern Asia" }));

    expect(trigger).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByText("France")).not.toBeInTheDocument();
    expect(screen.getByText("Japan")).toBeInTheDocument();
    expect(screen.getByText("Region: Eastern Asia")).toBeInTheDocument();
  });

  it("lists regions for destinations without a region", () => {
    renderCatalog();

    openRegionDropdown();

    expect(
      screen.getByRole("button", { name: "South America" })
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Other" })).toBeInTheDocument();
  });

  it("resets the region through the all-continents option", () => {
    renderCatalog();

    openRegionDropdown();
    fireEvent.click(screen.getByRole("button", { name: "Eastern Asia" }));
    expect(screen.queryByText("France")).not.toBeInTheDocument();

    openRegionDropdown();
    fireEvent.click(
      screen.getByRole("button", {
        name: "All continents (Group alphabetically)",
      })
    );

    expect(screen.getByText("France")).toBeInTheDocument();
    expect(screen.getByText("Showing 4 of 4 destinations")).toBeInTheDocument();
    expect(screen.queryByText("Region: Eastern Asia")).not.toBeInTheDocument();
  });

  it("removes the region filter chip", () => {
    renderCatalog();

    openRegionDropdown();
    fireEvent.click(screen.getByRole("button", { name: "Eastern Asia" }));

    fireEvent.click(
      screen.getByRole("button", { name: "Remove region filter" })
    );

    expect(screen.getByText("France")).toBeInTheDocument();
    expect(screen.getByText("Showing 4 of 4 destinations")).toBeInTheDocument();
  });

  it("clears every filter from the active filters bar", () => {
    renderCatalog();

    openRegionDropdown();
    fireEvent.click(screen.getByRole("button", { name: "Eastern Asia" }));
    fireEvent.click(screen.getByRole("button", { name: "Clear filters" }));

    expect(screen.getByText("France")).toBeInTheDocument();
    expect(screen.getByText("Showing 4 of 4 destinations")).toBeInTheDocument();
  });

  it("switches to region grouping and back", () => {
    const { container } = renderCatalog();

    const toggle = screen.getByRole("button", { name: "Group by region" });
    fireEvent.click(toggle);

    expect(toggle).toHaveAttribute("aria-pressed", "true");
    const main = within(screen.getByRole("main"));
    expect(
      main.getByRole("heading", { name: "Eastern Asia" })
    ).toBeInTheDocument();
    expect(
      main.getByRole("heading", { name: "Western Europe" })
    ).toBeInTheDocument();
    expect(
      main.getByRole("heading", { name: "South America" })
    ).toBeInTheDocument();
    expect(container.querySelector('[id^="region-"]')).toBeInTheDocument();

    fireEvent.click(toggle);

    expect(toggle).toHaveAttribute("aria-pressed", "false");
    expect(main.getByRole("heading", { name: "J" })).toBeInTheDocument();
  });

  it("renders the empty state and recovers after clearing filters", () => {
    renderCatalog();

    fireEvent.change(screen.getByLabelText("Search"), {
      target: { value: "zzz" },
    });
    act(() => {
      jest.advanceTimersByTime(200);
    });

    expect(
      screen.getByRole("heading", { name: "No destinations found" })
    ).toBeInTheDocument();
    expect(screen.getByText("Try different filters")).toBeInTheDocument();

    fireEvent.click(
      within(screen.getByRole("main")).getByRole("button", {
        name: "Clear filters",
      })
    );
    act(() => {
      jest.advanceTimersByTime(200);
    });

    expect(screen.getByText("Japan")).toBeInTheDocument();
    expect(screen.getByText("Showing 4 of 4 destinations")).toBeInTheDocument();
  });

  it("jumps to a letter, marking it active and updating the hash", () => {
    const scrollTo = jest
      .spyOn(window, "scrollTo")
      .mockImplementation(() => undefined);
    const replaceState = jest
      .spyOn(window.history, "replaceState")
      .mockImplementation(() => undefined);
    renderCatalog();

    const bar = document.querySelector(
      "[data-letter-index-bar]"
    ) as HTMLElement;
    Object.defineProperty(bar, "offsetHeight", {
      value: 57,
      configurable: true,
    });

    fireEvent.click(screen.getByRole("button", { name: "Jump to J" }));

    // The group stops below the pinned bar rather than under it.
    // jsdom reports the section at the top of the page, so the offset clamps to 0.
    expect(scrollTo).toHaveBeenCalledWith({ top: 0, behavior: "smooth" });
    expect(replaceState).toHaveBeenCalledWith(null, "", "#letter-J");
    expect(screen.getByRole("button", { name: "Jump to J" })).toHaveAttribute(
      "aria-current",
      "location"
    );
    // Focus follows the reader to the group heading.
    expect(document.activeElement).toBe(document.getElementById("heading-J"));
  });

  it("marks the filter bar sticky once the header scrolls past", () => {
    const { container } = renderCatalog();

    expect(container.querySelector(".top-4")).not.toBeInTheDocument();

    act(() => {
      window.dispatchEvent(new Event("scroll"));
    });

    expect(container.querySelector(".top-4")).toBeInTheDocument();
  });

  it("tracks the visible letter with the intersection observer", () => {
    const original = globalThis.IntersectionObserver;
    (globalThis as Record<string, unknown>).IntersectionObserver =
      FakeIntersectionObserver;
    FakeIntersectionObserver.instances = [];
    try {
      renderCatalog();

      const letterObserver = FakeIntersectionObserver.instances.find(inst =>
        inst.observe.mock.calls.some((call: unknown[]) =>
          call.some((el: unknown) => {
            const id = (el as { id?: string } | null)?.id;
            return typeof id === "string" && id.startsWith("letter-");
          })
        )
      );
      const observer =
        letterObserver ?? FakeIntersectionObserver.instances.at(-1);
      expect(observer).toBeDefined();
      if (!observer) return;

      act(() => {
        observer.callback(
          [
            { isIntersecting: false, target: { id: "letter-F" } },
            { isIntersecting: true, target: { id: "letter-J" } },
          ] as unknown as IntersectionObserverEntry[],
          observer as unknown as IntersectionObserver
        );
      });

      expect(screen.getByRole("button", { name: "Jump to J" })).toHaveAttribute(
        "aria-current",
        "location"
      );
    } finally {
      globalThis.IntersectionObserver = original;
    }
  });

  it("does not claim eVisa for a destination that merely has visa type rows", () => {
    // Austria, Belgium, Belarus, Afghanistan, North Korea and Turkmenistan each
    // have a visa type row and no eligibility rows, so the old ternary read
    // "eVisa" for all six. A count of rows is not a fact about the channel.
    const withTypesOnly = [
      makeDestination({
        code: "AT",
        name: "Austria",
        localizedName: "Austria",
        hasVisaFreeOptions: false,
        totalVisaTypes: 2,
      }),
    ];

    renderCatalog({}, withTypesOnly);

    expect(screen.getByText("Check requirements")).toBeInTheDocument();
    expect(screen.queryByText("eVisa")).not.toBeInTheDocument();
  });

  it("shows no pill for a destination with nothing recorded", () => {
    const empty = [
      makeDestination({
        code: "KI",
        name: "Kiribati",
        localizedName: "Kiribati",
        hasVisaFreeOptions: false,
        totalVisaTypes: 0,
      }),
    ];

    renderCatalog({}, empty);

    expect(screen.queryByText("Visa")).not.toBeInTheDocument();
    expect(screen.queryByText("eVisa")).not.toBeInTheDocument();
    expect(screen.queryByText("Check requirements")).not.toBeInTheDocument();
  });

  it("asks for the eligibility check on a destination that has visa-free options", () => {
    // #226's reasoning: a passport-independent card cannot claim visa-free,
    // because the answer depends on the visitor's passport. This asserts the
    // choice where it is made, not just inside the card component, which is
    // the gap that let a later change flip it back unnoticed.
    const withVisaFree = [
      makeDestination({
        code: "AZ",
        name: "Azerbaijan",
        localizedName: "Azerbaijan",
        hasVisaFreeOptions: true,
        totalVisaTypes: 2,
      }),
    ];

    renderCatalog({}, withVisaFree);

    expect(screen.getByText("Check requirements")).toBeInTheDocument();
    expect(screen.queryByText("Visa-free")).not.toBeInTheDocument();
  });
});
