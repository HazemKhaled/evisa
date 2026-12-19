import {
  getCountryFlagUrl,
  getCountryFlagUrls,
  preloadFlags,
} from "../flag-utils";

describe("flag-utils", () => {
  describe("getCountryFlagUrl", () => {
    it("builds the default 320px PNG URL from an uppercase code", () => {
      expect(getCountryFlagUrl("JP")).toBe("https://flagcdn.com/w320/jp.png");
    });

    it("lowercases mixed-case codes", () => {
      expect(getCountryFlagUrl("jP")).toBe("https://flagcdn.com/w320/jp.png");
    });

    it("honors an explicit size", () => {
      expect(getCountryFlagUrl("EG", "64x48")).toBe(
        "https://flagcdn.com/64x48/eg.png"
      );
    });

    it("returns the unknown-flag placeholder for malformed codes", () => {
      expect(getCountryFlagUrl("")).toBe("https://flagcdn.com/w320/un.png");
      expect(getCountryFlagUrl("J")).toBe("https://flagcdn.com/w320/un.png");
      expect(getCountryFlagUrl("JPN")).toBe("https://flagcdn.com/w320/un.png");
      expect(getCountryFlagUrl("1A")).toBe("https://flagcdn.com/w320/un.png");
    });

    it("returns the unknown-flag placeholder for well-formed but unknown codes", () => {
      // flagcdn serves no /w320/xx.png, so a two-letter non-country code would
      // render a broken image instead of the fallback.
      expect(getCountryFlagUrl("XX")).toBe("https://flagcdn.com/w320/un.png");
      expect(getCountryFlagUrl("ZZ")).toBe("https://flagcdn.com/w320/un.png");
      expect(getCountryFlagUrl("xx")).toBe("https://flagcdn.com/w320/un.png");
    });

    it("keeps the flag for non-ISO codes flagcdn does serve", () => {
      expect(getCountryFlagUrl("XK")).toBe("https://flagcdn.com/w320/xk.png");
    });
  });

  describe("getCountryFlagUrls", () => {
    it("maps each code to its flag URL", () => {
      const urls = getCountryFlagUrls(["JP", "FR"]);
      expect(urls.get("JP")).toBe("https://flagcdn.com/w320/jp.png");
      expect(urls.get("FR")).toBe("https://flagcdn.com/w320/fr.png");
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
      expect(link.href).toBe("https://flagcdn.com/w320/jp.png");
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
