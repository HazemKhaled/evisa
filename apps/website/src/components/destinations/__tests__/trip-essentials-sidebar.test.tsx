import { fireEvent, render, screen } from "@testing-library/react";

import { useTranslation } from "../../../app/i18n/client";
import {
  getDayOfYear,
  rotateSlots,
  TripEssentialsSidebar,
} from "../trip-essentials-sidebar";

/**
 * Resolves a translation key against the real locale catalogues, mirroring
 * the fallback behaviour configured in `app/i18n/settings.ts` (English
 * fallback). A missing namespace or key resolves to the key itself, exactly
 * like i18next, so an inverted `useTranslation(lng, ns)` call surfaces as raw
 * keys on screen.
 */
jest.mock("../../../app/i18n/client", () => {
  const load = (path: string): Record<string, unknown> => {
    const loaded: Record<string, unknown> & {
      default?: Record<string, unknown>;
    } = jest.requireActual(path);
    return loaded.default ?? loaded;
  };

  const catalogues: Record<string, Record<string, unknown>> = {
    en: {
      "trip-essentials": load(
        "../../../../public/locales/en/trip-essentials.json"
      ),
    },
    ar: {
      "trip-essentials": load(
        "../../../../public/locales/ar/trip-essentials.json"
      ),
    },
  };

  const lookup = (locale: string, namespace: string, key: string) => {
    const read = (catalogue: unknown, path: string): unknown =>
      path
        .split(".")
        .reduce<unknown>(
          (node, part) =>
            node && typeof node === "object"
              ? (node as Record<string, unknown>)[part]
              : undefined,
          catalogue
        );

    return (
      read(catalogues[locale]?.[namespace], key) ??
      read(catalogues.en[namespace], key) ??
      key
    );
  };

  return {
    useTranslation: jest.fn((locale: string, namespace = "common") => ({
      t: (key: string) => lookup(locale, namespace, key),
    })),
  };
});

const mockedUseTranslation = useTranslation as jest.MockedFunction<
  typeof useTranslation
>;

const defaultProps = {
  destinationCode: "AE",
  locale: "en",
};

describe("TripEssentialsSidebar", () => {
  beforeEach(() => {
    window.dataLayer = [];
    mockedUseTranslation.mockClear();
  });

  afterEach(() => {
    delete window.dataLayer;
  });

  it("renders the translated title and all three slot labels", () => {
    render(<TripEssentialsSidebar {...defaultProps} />);

    expect(
      screen.getByRole("heading", { name: "Trip Essentials" })
    ).toBeInTheDocument();
    expect(screen.getByText("Travel eSIM")).toBeInTheDocument();
    expect(screen.getByText("Travel Insurance")).toBeInTheDocument();
    expect(screen.getByText("Airport Transfer")).toBeInTheDocument();
  });

  it("requests the trip-essentials namespace for the active locale", () => {
    render(<TripEssentialsSidebar {...defaultProps} />);

    expect(mockedUseTranslation).toHaveBeenCalledWith("en", "trip-essentials");
  });

  it("renders Arabic copy from the trip-essentials namespace", () => {
    render(<TripEssentialsSidebar {...defaultProps} locale="ar" />);

    expect(
      screen.getByRole("heading", { name: "أساسيات الرحلة" })
    ).toBeInTheDocument();
    expect(screen.getByText("شريحة eSIM للسفر")).toBeInTheDocument();
    expect(screen.getByText("تأمين السفر")).toBeInTheDocument();
    expect(screen.queryByText(/^esim\./)).not.toBeInTheDocument();
  });

  it("renders exactly three outbound affiliate links", () => {
    render(<TripEssentialsSidebar {...defaultProps} />);

    const links = screen.getAllByRole("link");
    expect(links).toHaveLength(3);
    for (const link of links) {
      expect(link).toHaveAttribute("target", "_blank");
      expect(link).toHaveAttribute(
        "rel",
        "sponsored nofollow ugc noopener noreferrer"
      );
    }
  });

  it("routes the eSIM slot to the Airalo homepage with attribution params", () => {
    render(<TripEssentialsSidebar {...defaultProps} />);

    const link = screen.getByRole("link", { name: /Travel eSIM/ });
    const href = link.getAttribute("href");

    expect(href).toContain("https://airalo.com?");
    expect(href).toContain("utm_source=gettravelvisa.com");
    expect(href).toContain("utm_medium=referral");
    expect(href).toContain("utm_campaign=affiliate_cta");
    expect(href).toContain("utm_term=en");
    expect(href).toContain("utm_content=sidebar");
    expect(href).toContain("destination_code=AE");
    expect(href).not.toContain("affiliate_id=");
  });

  it("routes the insurance and transfer slots to their partners", () => {
    render(<TripEssentialsSidebar {...defaultProps} />);

    const insuranceHref = screen
      .getByRole("link", { name: /Travel Insurance/ })
      .getAttribute("href");
    const transferHref = screen
      .getByRole("link", { name: /Airport Transfer/ })
      .getAttribute("href");

    expect(insuranceHref).toContain("https://www.safetywing.com?");
    expect(insuranceHref).toContain("destination_code=AE");
    expect(transferHref).toContain("https://www.welcomepickups.com?");
    expect(transferHref).toContain("destination_code=AE");
  });

  it("includes passport_code and visa_type in the URL when provided", () => {
    render(
      <TripEssentialsSidebar
        {...defaultProps}
        passportCode="US"
        visaType="tourist"
      />
    );

    const href = screen
      .getByRole("link", { name: /Travel eSIM/ })
      .getAttribute("href");

    expect(href).toContain("passport_code=US");
    expect(href).toContain("visa_type=tourist");
  });

  it("pushes an affiliate_click event with the sidebar cta_location", () => {
    render(<TripEssentialsSidebar {...defaultProps} />);

    fireEvent.click(screen.getByRole("link", { name: /Travel eSIM/ }));

    expect(window.dataLayer).toHaveLength(1);
    expect(window.dataLayer?.[0]).toMatchObject({
      event: "affiliate_click",
      partner: "airalo",
      destination: "AE",
      locale: "en",
      cta_location: "trip_essentials_sidebar",
    });
  });

  it("rotates the slot order so each partner reaches the first position", () => {
    const { rerender } = render(
      <TripEssentialsSidebar {...defaultProps} rotationOffset={0} />
    );
    let firstLabel = screen.getAllByRole("link")[0]?.textContent;
    expect(firstLabel).toContain("Travel eSIM");

    rerender(<TripEssentialsSidebar {...defaultProps} rotationOffset={1} />);
    firstLabel = screen.getAllByRole("link")[0]?.textContent;
    expect(firstLabel).toContain("Travel Insurance");

    rerender(<TripEssentialsSidebar {...defaultProps} rotationOffset={2} />);
    firstLabel = screen.getAllByRole("link")[0]?.textContent;
    expect(firstLabel).toContain("Airport Transfer");
  });

  it("keeps all three slots visible in every rotation", () => {
    render(<TripEssentialsSidebar {...defaultProps} rotationOffset={1} />);

    expect(screen.getAllByRole("link")).toHaveLength(3);
    expect(screen.getByText("Travel eSIM")).toBeInTheDocument();
    expect(screen.getByText("Travel Insurance")).toBeInTheDocument();
    expect(screen.getByText("Airport Transfer")).toBeInTheDocument();
  });

  it("keeps the default rotation stable across renders on the same day", () => {
    const { rerender } = render(<TripEssentialsSidebar {...defaultProps} />);
    const first = screen.getAllByRole("link").map(l => l.getAttribute("href"));

    rerender(<TripEssentialsSidebar {...defaultProps} />);
    const second = screen.getAllByRole("link").map(l => l.getAttribute("href"));

    expect(second).toEqual(first);
  });
});

describe("getDayOfYear", () => {
  it("returns 1-based UTC day of year", () => {
    expect(getDayOfYear(new Date(Date.UTC(2026, 0, 1)))).toBe(1);
    expect(getDayOfYear(new Date(Date.UTC(2026, 11, 31)))).toBe(365);
    expect(getDayOfYear(new Date(Date.UTC(2024, 11, 31)))).toBe(366);
  });
});

describe("rotateSlots", () => {
  const slots = ["a", "b", "c"];

  it("returns the same order for a zero offset", () => {
    expect(rotateSlots(slots, 0)).toEqual(["a", "b", "c"]);
  });

  it("wraps offsets larger than the list length", () => {
    expect(rotateSlots(slots, 3)).toEqual(["a", "b", "c"]);
    expect(rotateSlots(slots, 4)).toEqual(["b", "c", "a"]);
  });

  it("normalises negative offsets", () => {
    expect(rotateSlots(slots, -1)).toEqual(["c", "a", "b"]);
  });

  it("does not mutate the input list", () => {
    rotateSlots(slots, 1);
    expect(slots).toEqual(["a", "b", "c"]);
  });

  it("returns an empty list for empty input", () => {
    expect(rotateSlots([], 1)).toEqual([]);
  });
});
