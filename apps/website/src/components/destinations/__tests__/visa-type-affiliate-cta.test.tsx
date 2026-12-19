import { fireEvent, render, screen } from "@testing-library/react";

import { VisaTypeAffiliateCta } from "../visa-type-affiliate-cta";

jest.mock("@/app/i18n/client", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

describe("VisaTypeAffiliateCta", () => {
  beforeEach(() => {
    window.dataLayer = [];
  });

  afterEach(() => {
    delete window.dataLayer;
  });

  it("renders a full iVisa apply href with locale as utm_term", () => {
    render(
      <VisaTypeAffiliateCta
        visaType="tourist"
        destinationCode="SA"
        locale="en"
      />
    );

    const link = screen.getByRole("link");
    const href = link.getAttribute("href");

    expect(href).toContain("https://www.ivisa.com/apply?");
    expect(href).toContain("utm_term=en");
    expect(href).toContain("destination_code=SA");
    expect(href).toContain("visa_type=tourist");
    expect(link).toHaveAttribute("rel", "sponsored noopener noreferrer");
  });

  it("pushes affiliate_click with cta_location visa_detail", () => {
    render(
      <VisaTypeAffiliateCta
        visaType="tourist"
        destinationCode="SA"
        locale="fr"
      />
    );

    fireEvent.click(screen.getByRole("link"));

    expect(window.dataLayer).toEqual([
      {
        event: "affiliate_click",
        partner: "iVisa",
        destination: "SA",
        visa_type: "tourist",
        locale: "fr",
        cta_location: "visa_detail",
      },
    ]);
  });
});
