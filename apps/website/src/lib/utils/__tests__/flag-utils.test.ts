import {
  getCountryFlagUrl,
  getCountryFlagUrls,
  preloadFlags,
} from "../flag-utils";

describe("flag-utils", () => {
  describe("getCountryFlagUrl", () => {
    it("builds the default 320px SVG URL from an uppercase code", () => {
      expect(getCountryFlagUrl("JP")).toBe("https://flagcdn.com/w320/jp.svg");
    });

    it("lowercases mixed-case codes", () => {
      expect(getCountryFlagUrl("jP")).toBe("https://flagcdn.com/w320/jp.svg");
    });

    it("honors an explicit size", () => {
      expect(getCountryFlagUrl("EG", "64x48")).toBe(
        "https://flagcdn.com/64x48/eg.svg"
      );
    });

    it("returns the unknown-flag placeholder for non-ISO-2 codes", () => {
      expect(getCountryFlagUrl("")).toBe("https://flagcdn.com/w320/xx.png");
      expect(getCountryFlagUrl("J")).toBe("https://flagcdn.com/w320/xx.png");
      expect(getCountryFlagUrl("JPN")).toBe("https://flagcdn.com/w320/xx.png");
      expect(getCountryFlagUrl("1A")).toBe("https://flagcdn.com/w320/xx.png");
    });
  });

  describe("getCountryFlagUrls", () => {
    it("maps each code to its flag URL", () => {
      const urls = getCountryFlagUrls(["JP", "FR"]);
      expect(urls.get("JP")).toBe("https://flagcdn.com/w320/jp.svg");
      expect(urls.get("FR")).toBe("https://flagcdn.com/w320/fr.svg");
      expect(urls.size).toBe(2);
    });

    it("returns an empty map for an empty list", () => {
      expect(getCountryFlagUrls([]).size).toBe(0);
    });
  });

  describe("preloadFlags", () => {
    it("preloads each flag as an image link", () => {
      const appendChild = jest.spyOn(document.head, "appendChild");
      preloadFlags(["JP", "FR"]);
      expect(appendChild).toHaveBeenCalledTimes(2);
      const link = appendChild.mock.calls[0][0] as HTMLLinkElement;
      expect(link.rel).toBe("preload");
      expect(link.as).toBe("image");
      expect(link.href).toBe("https://flagcdn.com/w320/jp.svg");
      appendChild.mockRestore();
    });

    it("preloads nothing for an empty list", () => {
      const appendChild = jest.spyOn(document.head, "appendChild");
      preloadFlags([]);
      expect(appendChild).not.toHaveBeenCalled();
      appendChild.mockRestore();
    });
  });
});
