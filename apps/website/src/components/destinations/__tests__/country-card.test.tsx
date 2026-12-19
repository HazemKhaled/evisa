import { render, screen } from "@testing-library/react";

import { CountryCard } from "../country-card";

describe("CountryCard", () => {
  it("renders the name, link, and flag image", () => {
    render(
      <CountryCard
        code="jp"
        localizedName="Japan"
        visaType="evisa"
        href="/en/d/JP"
        heroImage={null}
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
      />
    );
    expect(screen.getByText("On Arrival")).toBeInTheDocument();
  });

  it("shows a check-requirements badge instead of claiming visa-free", () => {
    render(
      <CountryCard
        code="az"
        localizedName="Azerbaijan"
        visaType="check-requirements"
        href="/en/d/AZ"
        heroImage={null}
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
      />
    );

    expect(
      document.querySelector('img[src="https://flagcdn.com/w320/br.png"]')
    ).not.toBeNull();
  });
});
