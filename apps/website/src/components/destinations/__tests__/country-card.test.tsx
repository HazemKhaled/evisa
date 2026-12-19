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
  it("renders the name, link, and flag image", () => {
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

  it("uses the ISO code to source the flag image", () => {
    render(
      <CountryCard
        code="br"
        localizedName="Brasil"
        visaType="visa"
        href="/en/d/BR"
        heroImage={null}
        visaBadges={visaBadges}
      />
    );

    expect(
      document.querySelector('img[src="https://flagcdn.com/w320/br.png"]')
    ).not.toBeNull();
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
