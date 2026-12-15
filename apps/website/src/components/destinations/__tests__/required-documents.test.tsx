import { render, screen } from "@testing-library/react";

import { RequiredDocuments } from "../required-documents";

const mockGetTranslation = jest.fn();

jest.mock("@/app/i18n", () => ({
  getTranslation: (...args: unknown[]) => mockGetTranslation(...args),
}));

const visaType = {
  id: 1,
  type: "tourist",
  documents: null,
  requirements: null,
  requiresInterview: false,
} as never;

describe("RequiredDocuments", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockGetTranslation.mockResolvedValue({
      t: (key: string) => key,
    });
  });

  it("links document services to the affiliate URL, never to example.com", async () => {
    const ui = await RequiredDocuments({
      visaType,
      locale: "en",
      destinationCode: "US",
      passportCode: "GB",
    });
    render(ui);

    const links = screen.getAllByRole("link");
    expect(links).toHaveLength(4);

    const hrefs = links.map(link => link.getAttribute("href"));
    for (const href of hrefs) {
      expect(href).toContain("https://www.ivisa.com/apply?");
      expect(href).toContain("destination_code=US");
      expect(href).toContain("passport_code=GB");
      expect(href).not.toContain("example.com");
    }

    const contents = hrefs.map(href =>
      new URL(href ?? "").searchParams.get("utm_content")
    );
    expect(contents).toEqual([
      "passport",
      "application",
      "photo",
      "financialProof",
    ]);

    for (const link of links) {
      expect(link).toHaveAttribute("rel", "sponsored noopener noreferrer");
    }
  });

  it("renders document services without outbound links when no destination is known", async () => {
    const ui = await RequiredDocuments({ visaType, locale: "en" });
    render(ui);

    expect(screen.queryAllByRole("link")).toHaveLength(0);
    expect(screen.getAllByText("passportlink")).toHaveLength(1);
    expect(document.body.innerHTML).not.toContain("example.com");
  });
});
