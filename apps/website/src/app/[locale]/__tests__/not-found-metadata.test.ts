import { metadata } from "../not-found";

describe("locale not-found metadata", () => {
  it("sets noindex and clears canonical so layout /en is not emitted", () => {
    expect(metadata).toMatchObject({
      robots: { index: false, follow: false },
      alternates: { canonical: null },
    });
  });
});
