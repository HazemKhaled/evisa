import { notFound } from "next/navigation";

import LocaleCatchAll from "../page";

jest.mock("next/navigation", () => ({
  notFound: jest.fn(() => {
    throw new Error("NEXT_NOT_FOUND");
  }),
}));

describe("locale catch-all", () => {
  it("turns an unmatched path under a locale into that locale's 404", () => {
    // Throwing notFound() is what keeps the miss inside the [locale] segment,
    // so the 404 renders in the visitor's language instead of the root
    // not-found's English.
    expect(() => LocaleCatchAll()).toThrow("NEXT_NOT_FOUND");
    expect(notFound).toHaveBeenCalled();
  });
});
