import { fireEvent, render, screen } from "@testing-library/react";

import { AffiliatePartnerButton } from "../affiliate-partner-button";

describe("AffiliatePartnerButton", () => {
  beforeEach(() => {
    window.dataLayer = [];
  });

  afterEach(() => {
    delete window.dataLayer;
  });

  it("renders a non-empty affiliate href without relying on window", () => {
    render(
      <AffiliatePartnerButton
        partnerSlug="iVisa"
        partnerName="iVisa"
        label="Apply Now"
        destinationCode="SA"
        visaType="tourist"
        locale="en"
      />
    );

    const link = screen.getByRole("link");
    const href = link.getAttribute("href");

    expect(href).toBeTruthy();
    expect(href).toContain("https://www.ivisa.com/apply?");
    expect(href).toContain("utm_term=en");
    expect(href).toContain("destination_code=SA");
    expect(href).toContain("visa_type=tourist");
    expect(link).toHaveAttribute("rel", "sponsored noopener noreferrer");
    expect(link).toHaveTextContent("Apply Now");
    expect(link).not.toHaveTextContent("iVisa");
  });

  it("pushes affiliate_click to dataLayer on click", () => {
    render(
      <AffiliatePartnerButton
        partnerSlug="iVisa"
        partnerName="iVisa"
        label="Apply Now"
        destinationCode="SA"
        visaType="tourist"
        locale="en"
      />
    );

    fireEvent.click(screen.getByRole("link"));

    expect(window.dataLayer).toEqual([
      {
        event: "affiliate_click",
        partner: "iVisa",
        destination: "SA",
        visa_type: "tourist",
        locale: "en",
        cta_location: "destination_card",
      },
    ]);
  });
});
