import { render, screen, within } from "@testing-library/react";

import {
  PassportHubClient,
  type PassportHubTranslations,
} from "../passport-hub-client";

const translations: PassportHubTranslations = {
  statusLabels: {
    visa_free: "Visa-free",
    on_arrival: "Visa on arrival",
    eta: "e-Visa",
    required: "Visa required",
    not_allowed: "Not allowed",
    unknown: "No data",
  },
  tabs: {
    all: "All",
    visaFree: "Visa-free",
    onArrival: "On arrival",
    eta: "e-Visa",
    required: "Required",
    notAllowed: "Not allowed",
    unknown: "No data",
  },
  regions: {},
  resultsTemplate: "{{count}} destinations",
  empty: "Nothing here",
  maxStayLabel: "Max stay",
  daysTemplate: "{{days}} days",
  sourceLabels: {
    verified: "Verified by us against government sources",
    verifiedWithDate: "Verified by us against government sources on {{date}}",
    compiled:
      "Compiled from aggregated datasets, not checked against a government source",
    compiledWithDate:
      "Compiled from aggregated datasets, not checked against a government source, updated {{date}}",
  },
  viewDetails: "View details",
};

const sourced = {
  destinationCode: "FR",
  destinationName: "France",
  continent: "Europe",
  eligibilityStatus: "visa_free" as const,
  maxStayDays: 90,
};

const unsourced = {
  destinationCode: "NC",
  destinationName: "New Caledonia",
  continent: "Oceania",
  eligibilityStatus: "unknown" as const,
};

function renderHub() {
  return render(
    <PassportHubClient
      locale="en"
      passportCode="EG"
      destinations={[sourced, unsourced]}
      translations={translations}
    />
  );
}

describe("PassportHubClient with a destination we hold no row for", () => {
  it("keeps the unsourced card but does not link it to an unpublished page", () => {
    renderHub();

    // The card is still listed: "no data" is the honest answer, and dropping it
    // would make the hub's counts disagree with the list.
    const unsourcedName = screen.getByText("New Caledonia");
    expect(unsourcedName).toBeInTheDocument();

    const unsourcedCard = unsourcedName.closest("li");
    expect(unsourcedCard).not.toBeNull();
    expect(within(unsourcedCard as HTMLElement).queryByRole("link")).toBeNull();

    // The sourced destination keeps its link.
    const sourcedCard = screen.getByText("France").closest("li") as HTMLElement;
    expect(within(sourcedCard).getByRole("link")).toBeInTheDocument();

    // Both cards render, but only the sourced one is a link.
    expect(screen.getAllByTestId("passport-hub-destination-card")).toHaveLength(
      2
    );
    const list = screen.getByTestId("passport-hub-destination-list");
    expect(within(list).getAllByRole("link")).toHaveLength(1);
  });
});
