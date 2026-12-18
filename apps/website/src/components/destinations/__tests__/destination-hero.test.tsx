import { render, screen } from "@testing-library/react";

import { DestinationHero } from "../destination-hero";

const mockGetTranslation = jest.fn();

jest.mock("@/app/i18n", () => ({
  getTranslation: (...args: unknown[]) => mockGetTranslation(...args),
}));

jest.mock("../destination-hero-badge", () => ({
  DestinationHeroBadge: () => null,
}));

jest.mock("next/image", () => ({
  __esModule: true,
  default: (props: { alt: string }) => (
    // eslint-disable-next-line @next/next/no-img-element
    <img alt={props.alt} />
  ),
}));

const destination = {
  code: "SI",
  name: "SI",
  localizedName: "Slovenia",
  heroImage: null,
  about: null,
  continent: "Europe",
  region: "Southern Europe",
  visaTypes: [],
  totalVisaTypes: 0,
  hasVisaFreeEntry: false,
  hasVisaOnArrival: false,
};

describe("DestinationHero travel guides link", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockGetTranslation.mockResolvedValue({
      t: (key: string) => key,
    });
  });

  it("hides View Travel Guides by default when showTravelGuides is omitted", async () => {
    const ui = await DestinationHero({
      destination,
      locale: "en",
    });

    render(ui);

    expect(
      screen.queryByRole("link", { name: "viewTravelGuides" })
    ).not.toBeInTheDocument();
  });

  it("hides View Travel Guides when the destination has no posts", async () => {
    const ui = await DestinationHero({
      destination,
      locale: "en",
      showTravelGuides: false,
    });

    render(ui);

    expect(
      screen.queryByRole("link", { name: "viewTravelGuides" })
    ).not.toBeInTheDocument();
  });

  it("renders View Travel Guides when the destination has posts", async () => {
    const ui = await DestinationHero({
      destination,
      locale: "en",
      showTravelGuides: true,
    });

    render(ui);

    const link = screen.getByRole("link", { name: "viewTravelGuides" });
    expect(link).toHaveAttribute("href", "/en/d/SI/blog");
  });
});
