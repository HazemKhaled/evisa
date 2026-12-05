import { resolveDestinationDisplayName } from "../country-display-name";

describe("resolveDestinationDisplayName", () => {
  it("keeps a real localized name", () => {
    expect(resolveDestinationDisplayName("SA", "Saudi Arabia", "en")).toBe(
      "Saudi Arabia"
    );
  });

  it("falls back via Intl when localizedName is the ISO code", () => {
    expect(resolveDestinationDisplayName("SA", "SA", "en")).toBe(
      "Saudi Arabia"
    );
  });

  it("falls back via Intl when localizedName is missing", () => {
    expect(resolveDestinationDisplayName("JP", null, "en")).toBe("Japan");
  });
});
