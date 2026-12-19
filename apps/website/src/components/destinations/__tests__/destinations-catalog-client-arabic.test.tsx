import { fireEvent, render, screen, within } from "@testing-library/react";
import type { ComponentProps } from "react";

import type { DestinationMetadata } from "@/lib/services/country-service";

import { DestinationsCatalogClient } from "../destinations-catalog-client";

type CatalogProps = ComponentProps<typeof DestinationsCatalogClient>;

const translations: CatalogProps["translations"] = {
  heroTitle: "استكشف الوجهات العالمية",
  heroDescription: "اكتشف متطلبات التأشيرة",
  searchPlaceholder: "البحث عن وجهات...",
  searchLabel: "البحث",
  continentLabel: "كل القارات",
  regionLabel: "المنطقة",
  groupByRegion: "تجميع حسب المنطقة",
  groupAlphabetically: "تجميع أبجديًا",
  resultsShowingTemplate: "عرض __COUNT__ من __TOTAL__ وجهة",
  visaTypes: "أنواع التأشيرات",
  processingTime: "مدة المعالجة",
  viewDetails: "عرض التفاصيل",
  days: "أيام",
  notAvailable: "غير متاح",
  emptyTitle: "لم يتم العثور على وجهات",
  emptyDescription: "جرب مرشحات أخرى",
  emptyClearFilters: "مسح جميع المرشحات",
  jumpToLetter: "انتقل إلى",
  popularDestinations: "وجهات شائعة",
  loading: "جارٍ التحميل",
  // Added by the catalog i18n work that landed after this test was written.
  visaBadges: {
    evisa: "تأشيرة إلكترونية",
    eta: "تصريح سفر إلكتروني",
    visaFree: "بدون تأشيرة",
    checkRequirements: "تحقق من المتطلبات",
    onArrival: "تأشيرة عند الوصول",
    visa: "تأشيرة",
  },
  aria: {
    clearSearch: "مسح البحث",
    removeSearchFilter: "إزالة عامل تصفية البحث",
    removeRegionFilter: "إزالة عامل تصفية المنطقة",
    destinationsByRegion: "الوجهات حسب المنطقة",
    destinationsByLetter: "الوجهات حسب الحرف",
  },
  activeFilters: "عوامل التصفية النشطة:",
  other: "أخرى",
  regionLabels: {},
};

const makeDestination = (
  overrides: Partial<DestinationMetadata> = {}
): DestinationMetadata => ({
  code: "YE",
  name: "Yemen",
  localizedName: "اليمن",
  heroImage: null,
  about: null,
  continent: "Asia",
  region: "Western Asia",
  totalVisaTypes: 2,
  avgProcessingTime: 5,
  minVisaFee: 25,
  hasVisaFreeOptions: false,
  ...overrides,
});

const destinations: DestinationMetadata[] = [
  makeDestination({ code: "YE", localizedName: "اليمن" }),
  makeDestination({ code: "JP", name: "Japan", localizedName: "اليابان" }),
  makeDestination({
    code: "AE",
    name: "United Arab Emirates",
    localizedName: "الإمارات العربية المتحدة",
  }),
  makeDestination({
    code: "SA",
    name: "Saudi Arabia",
    localizedName: "السعودية",
  }),
  // A destination without an Arabic translation must still appear.
  makeDestination({ code: "DZ", name: "Algeria", localizedName: "Algeria" }),
];

const renderCatalog = () =>
  render(
    <DestinationsCatalogClient
      locale="ar"
      destinations={destinations}
      translations={translations}
    />
  );

describe("DestinationsCatalogClient in Arabic", () => {
  beforeEach(() => {
    jest.useFakeTimers();
  });

  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it("files اليمن under ي and renders it in that group", () => {
    renderCatalog();

    const main = within(screen.getByRole("main"));
    const yaaHeading = main.getByRole("heading", { name: "ي" });
    expect(yaaHeading).toBeInTheDocument();
    expect(main.getByText("اليمن")).toBeInTheDocument();
    expect(main.getByText("اليابان")).toBeInTheDocument();
  });

  it("does not pile article-prefixed names under ا", () => {
    renderCatalog();

    const main = within(screen.getByRole("main"));
    const alefHeading = main.getByRole("heading", { name: "ا" });
    const alefSection = alefHeading.closest("section");
    expect(alefSection).not.toBeNull();
    expect(
      within(alefSection as HTMLElement).getByText("الإمارات العربية المتحدة")
    ).toBeInTheDocument();
    expect(within(alefSection as HTMLElement).queryByText("اليمن")).toBeNull();
  });

  it("keeps a destination without an Arabic name visible in the # bucket", () => {
    renderCatalog();

    const main = within(screen.getByRole("main"));
    expect(main.getByRole("heading", { name: "#" })).toBeInTheDocument();
    expect(main.getByText("Algeria")).toBeInTheDocument();
  });

  it("enables exactly the letters that have a destination", () => {
    renderCatalog();

    const nav = screen.getAllByRole("navigation")[0];
    const enabled = within(nav)
      .getAllByRole("button")
      .filter(button => !button.hasAttribute("disabled"))
      .map(button => button.textContent?.trim());

    expect(enabled).toEqual(["ا", "س", "ي", "#"]);
  });

  it("shows every destination in exactly one group", () => {
    renderCatalog();

    const main = within(screen.getByRole("main"));
    destinations.forEach(destination => {
      expect(main.getAllByText(destination.localizedName)).toHaveLength(1);
    });
  });

  it("marks the group heading as a letter the browser must not translate", () => {
    renderCatalog();

    const heading = document.getElementById("heading-ي") as HTMLElement;
    expect(heading).toHaveAttribute("translate", "no");
    expect(heading).toHaveAttribute("lang", "ar");
    expect(heading.className).toContain("notranslate");
  });

  it("scrolls the group clear of the pinned bar and moves focus to its heading", () => {
    const scrollTo = jest
      .spyOn(window, "scrollTo")
      .mockImplementation(() => undefined);

    renderCatalog();

    const bar = document.querySelector(
      "[data-letter-index-bar]"
    ) as HTMLElement;
    Object.defineProperty(bar, "offsetHeight", {
      value: 57,
      configurable: true,
    });

    const section = document.getElementById("letter-ي") as HTMLElement;
    section.getBoundingClientRect = () =>
      ({
        top: 500,
        bottom: 900,
        height: 400,
        left: 0,
        right: 0,
        width: 0,
        x: 0,
        y: 500,
        toJSON: () => ({}),
      }) as DOMRect;

    const button = screen
      .getAllByRole("button")
      .find(el => el.textContent?.trim() === "ي") as HTMLElement;
    fireEvent.click(button);

    // 500 (section top) - 57 (bar) - 8 (gap)
    expect(scrollTo).toHaveBeenCalledWith({ top: 435, behavior: "smooth" });
    expect(document.activeElement).toBe(document.getElementById("heading-ي"));
    expect(document.getElementById("heading-ي")).toHaveAttribute(
      "tabindex",
      "-1"
    );
  });
});
