import { render, screen } from "@testing-library/react";

import LocaleNotFound, { generateMetadata } from "../not-found";

jest.mock("@/app/i18n", () => ({
  __esModule: true,
  getTranslation: jest.fn(async () => ({ t: (key: string) => key })),
}));

let metadata: Awaited<ReturnType<typeof generateMetadata>>;

beforeAll(async () => {
  metadata = await generateMetadata({
    params: Promise.resolve({ locale: "en" }),
  });
});

jest.mock("@/components/errors/error-page", () => ({
  __esModule: true,
  default: () => <div data-testid="error-page">not-found</div>,
}));

describe("locale not-found metadata", () => {
  it("sets noindex and clears canonical so layout /en is not emitted", () => {
    expect(metadata).toMatchObject({
      robots: { index: false, follow: false },
      alternates: { canonical: null },
    });
  });

  it("does not set openGraph.url (undefined crashes OpenNext metadata merge)", () => {
    expect(metadata).not.toHaveProperty("openGraph");
  });

  it("takes its title from the route locale instead of a hardcoded English one", () => {
    expect(metadata.title).toBe("notFound.title");
  });

  it("renders the shared error page", () => {
    render(<LocaleNotFound />);
    expect(screen.getByTestId("error-page")).toBeInTheDocument();
  });
});
