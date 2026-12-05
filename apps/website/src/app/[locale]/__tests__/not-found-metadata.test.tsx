import { render, screen } from "@testing-library/react";

import LocaleNotFound, { generateMetadata } from "../not-found";

const mockCookiesGet = jest.fn();
const mockHeadersGet = jest.fn();

jest.mock("next/headers", () => ({
  cookies: jest.fn(async () => ({
    get: (...args: unknown[]) => mockCookiesGet(...args),
  })),
  headers: jest.fn(async () => ({
    get: (...args: unknown[]) => mockHeadersGet(...args),
  })),
}));

jest.mock("@/app/i18n", () => ({
  getTranslation: jest.fn(async () => ({
    t: (key: string) => key,
  })),
}));

jest.mock("@/components/errors/error-page", () => ({
  __esModule: true,
  default: () => <div data-testid="error-page">not-found</div>,
}));

describe("locale not-found metadata", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockCookiesGet.mockReturnValue({ value: "en" });
    mockHeadersGet.mockReturnValue("/en/d/SA/v/nonexistent");
  });

  it("sets noindex and clears canonical so layout /en is not emitted", async () => {
    const metadata = await generateMetadata();

    expect(metadata).toMatchObject({
      title: "errors.notFound.title",
      robots: { index: false, follow: false },
      alternates: { canonical: null },
    });
  });

  it("falls back to cookie locale when path has no locale", async () => {
    mockHeadersGet.mockReturnValue("");
    mockCookiesGet.mockReturnValue({ value: "ar" });

    const metadata = await generateMetadata();
    expect(metadata.title).toBe("errors.notFound.title");
  });

  it("falls back to default locale when cookie is missing", async () => {
    mockHeadersGet.mockReturnValue("");
    mockCookiesGet.mockReturnValue(undefined);

    const metadata = await generateMetadata();
    expect(metadata.title).toBe("errors.notFound.title");
  });

  it("renders the shared error page", () => {
    render(<LocaleNotFound />);
    expect(screen.getByTestId("error-page")).toBeInTheDocument();
  });
});
