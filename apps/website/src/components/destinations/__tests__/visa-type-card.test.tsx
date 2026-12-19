import { render, screen } from "@testing-library/react";
import React from "react";

import type { VisaTypeWithI18n } from "@/lib/services/visa-service";

import { VisaTypeCard } from "../visa-type-card";

const tCommon = (key: string) => key;
const tDestinationPage = (key: string) => key;

const baseVisaType: VisaTypeWithI18n = {
  id: 1,
  destinationCode: "AZ",
  type: "tourist",
  duration: null,
  maxStay: 30,
  processingTime: null,
  fee: 25,
  currency: "USD",
  isFree: false,
  sourceUrl: null,
  lastVerifiedAt: null,
  requiresInterview: false,
  isMultiEntry: false,
  requirements: ["Passport"],
  documents: null,
  name: "Tourist visa",
  description: null,
  destinationName: "Azerbaijan",
};

describe("VisaTypeCard max stay provenance", () => {
  it("names the dataset and the read date on the max stay tile", () => {
    render(
      <VisaTypeCard
        visaType={{
          ...baseVisaType,
          maxStaySourceUrl: "https://example.com/passport-index.csv",
          maxStayUpdatedAt: "2026-12-15T03:00:00.000Z",
        }}
        locale="en"
        tCommon={tCommon}
        tDestinationPage={tDestinationPage}
      />
    );

    const tile = screen
      .getByText("labels.maxStay")
      .closest("div")?.parentElement;
    expect(tile?.getAttribute("title")).toBe(
      "https://example.com/passport-index.csv (read 2026-12-15)"
    );
  });

  it("names only the dataset when the read date is missing", () => {
    render(
      <VisaTypeCard
        visaType={{
          ...baseVisaType,
          maxStaySourceUrl: "https://example.com/passport-index.csv",
          maxStayUpdatedAt: null,
        }}
        locale="en"
        tCommon={tCommon}
        tDestinationPage={tDestinationPage}
      />
    );

    const tile = screen
      .getByText("labels.maxStay")
      .closest("div")?.parentElement;
    expect(tile?.getAttribute("title")).toBe(
      "https://example.com/passport-index.csv"
    );
  });

  it("leaves the tile without a title when no source is recorded", () => {
    render(
      <VisaTypeCard
        visaType={baseVisaType}
        locale="en"
        tCommon={tCommon}
        tDestinationPage={tDestinationPage}
      />
    );

    const tile = screen
      .getByText("labels.maxStay")
      .closest("div")?.parentElement;
    expect(tile?.getAttribute("title")).toBeNull();
  });
});
