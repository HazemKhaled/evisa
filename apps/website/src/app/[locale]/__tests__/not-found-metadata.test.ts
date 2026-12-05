import { generateMetadata } from "../not-found";

jest.mock("next/headers", () => ({
  cookies: jest.fn(async () => ({
    get: jest.fn(() => ({ value: "en" })),
  })),
  headers: jest.fn(async () => ({
    get: jest.fn(() => "/en/d/SA/v/nonexistent"),
  })),
}));

jest.mock("@/app/i18n", () => ({
  getTranslation: jest.fn(async () => ({
    t: (key: string) => key,
  })),
}));

describe("locale not-found metadata", () => {
  it("sets noindex and clears canonical so layout /en is not emitted", async () => {
    const metadata = await generateMetadata();

    expect(metadata).toMatchObject({
      title: "errors.notFound.title",
      robots: { index: false, follow: false },
      alternates: { canonical: null },
    });
  });
});
