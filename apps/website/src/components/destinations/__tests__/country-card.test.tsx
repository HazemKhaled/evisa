import { render, screen } from "@testing-library/react";

import { CountryCard, type VisaBadgeLabels } from "../country-card";

const visaBadges: VisaBadgeLabels = {
  evisa: "eVisa",
  eta: "ETA",
  visaFree: "Visa-free",
  checkRequirements: "Check requirements",
  onArrival: "On Arrival",
  visa: "Visa",
};

describe("CountryCard", () => {
  it("renders the name, link, and badge", () => {
    render(
      <CountryCard
        code="jp"
        localizedName="Japan"
        visaType="evisa"
        href="/en/d/JP"
        heroImage={null}
        visaBadges={visaBadges}
      />
    );

    const link = screen.getByRole("link", { name: "Japan eVisa" });
    expect(link).toHaveAttribute("href", "/en/d/JP");
    expect(screen.getByRole("heading", { name: "Japan" })).toBeInTheDocument();
    expect(screen.getByText("eVisa")).toBeInTheDocument();
  });

  it("hides the decorative country code from the accessible name", () => {
    render(
      <CountryCard
        code="jp"
        localizedName="Japan"
        visaType="evisa"
        href="/en/d/JP"
        heroImage={null}
        visaBadges={visaBadges}
      />
    );

    expect(screen.getByText("jp")).toHaveAttribute("aria-hidden", "true");
    expect(screen.getByRole("link")).toHaveAccessibleName("Japan eVisa");
  });

  it("renders no badge when the caller does not ask for one", () => {
    render(
      <CountryCard
        code="jp"
        localizedName="Japan"
        href="/en/d/JP"
        heroImage={null}
      />
    );

    expect(screen.getByRole("link")).toHaveAccessibleName("Japan");
    expect(screen.queryByText("eVisa")).not.toBeInTheDocument();
    expect(screen.queryByText("Check requirements")).not.toBeInTheDocument();
  });

  it("normalizes supported visa types to display labels", () => {
    const { rerender } = render(
      <CountryCard
        code="jp"
        localizedName="Japan"
        visaType="VISA_FREE"
        href="/en/d/JP"
        heroImage={null}
        visaBadges={visaBadges}
      />
    );
    expect(screen.getByText("Visa-free")).toBeInTheDocument();

    rerender(
      <CountryCard
        code="jp"
        localizedName="Japan"
        visaType="On Arrival"
        href="/en/d/JP"
        heroImage={null}
        visaBadges={visaBadges}
      />
    );
    expect(screen.getByText("On Arrival")).toBeInTheDocument();
  });

  it("shows no pill when the card holds no supported claim", () => {
    // A destination with nothing recorded used to fall through to "Visa",
    // which asserts a verdict the card cannot support either.
    render(
      <CountryCard
        code="ki"
        localizedName="Kiribati"
        visaType={null}
        href="/en/d/KI"
        heroImage={null}
        visaBadges={visaBadges}
      />
    );

    const link = screen.getByRole("link", { name: "Kiribati" });
    expect(link).toHaveAttribute("href", "/en/d/KI");
    expect(screen.queryByText("Visa")).not.toBeInTheDocument();
    expect(screen.queryByText("eVisa")).not.toBeInTheDocument();
    expect(screen.queryByText("Check requirements")).not.toBeInTheDocument();
  });

  it("shows a check-requirements badge instead of claiming visa-free", () => {
    render(
      <CountryCard
        code="az"
        localizedName="Azerbaijan"
        visaType="check-requirements"
        href="/en/d/AZ"
        heroImage={null}
        visaBadges={visaBadges}
      />
    );

    expect(screen.getByText("Check requirements")).toBeInTheDocument();
    expect(screen.queryByText("Visa-free")).not.toBeInTheDocument();
  });

  it("falls back to the raw type for unknown visa types", () => {
    render(
      <CountryCard
        code="jp"
        localizedName="Japan"
        visaType="digital_nomad"
        href="/en/d/JP"
        heroImage={null}
        visaBadges={visaBadges}
      />
    );

    expect(screen.getByText("digital_nomad")).toBeInTheDocument();
  });

  it("renders the hero photo with its alt text and no floating flag", () => {
    render(
      <CountryCard
        code="br"
        localizedName="Brasil"
        visaType="visa"
        href="/en/d/BR"
        heroImage="https://images.unsplash.com/photo-1"
        imageAlt="Brasil landscape"
        visaBadges={visaBadges}
      />
    );

    const photo = screen.getByAltText("Brasil landscape");
    expect(photo).toHaveAttribute("src", "https://images.unsplash.com/photo-1");
    expect(document.querySelector('img[src*="flagcdn"]')).toBeNull();
  });

  it("falls back to the flag emoji when there is no hero photo", () => {
    render(
      <CountryCard
        code="br"
        localizedName="Brasil"
        href="/en/d/BR"
        heroImage={null}
      />
    );

    expect(screen.getByText("🇧🇷")).toBeInTheDocument();
    expect(document.querySelector("img")).toBeNull();
  });

  it("renders the description only when one is given", () => {
    const { rerender } = render(
      <CountryCard
        code="jp"
        localizedName="Japan"
        href="/en/d/JP"
        heroImage={null}
        about="An island country in East Asia."
      />
    );
    expect(
      screen.getByText("An island country in East Asia.")
    ).toBeInTheDocument();

    rerender(
      <CountryCard
        code="jp"
        localizedName="Japan"
        href="/en/d/JP"
        heroImage={null}
      />
    );
    expect(
      screen.queryByText("An island country in East Asia.")
    ).not.toBeInTheDocument();
  });

  it("renders the badge in the page language", () => {
    render(
      <CountryCard
        code="az"
        localizedName="أذربيجان"
        visaType="check-requirements"
        href="/ar/d/AZ"
        heroImage={null}
        visaBadges={{
          evisa: "تأشيرة إلكترونية",
          eta: "تصريح سفر إلكتروني",
          visaFree: "بدون تأشيرة",
          checkRequirements: "تحقق من المتطلبات",
          onArrival: "عند الوصول",
          visa: "تأشيرة",
        }}
      />
    );

    expect(screen.getByText("تحقق من المتطلبات")).toBeInTheDocument();
    expect(screen.queryByText("Check requirements")).not.toBeInTheDocument();
  });
});
