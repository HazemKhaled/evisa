import {
  generateAlternatesMetadata,
  generateLanguageAlternates,
} from "@/lib/utils";

describe("generateLanguageAlternates", () => {
  const baseUrl = "https://gettravelvisa.com";

  it("emits all supported locales when availability is omitted", () => {
    const alternates = generateLanguageAlternates(baseUrl, "blog/post");

    expect(alternates.en).toBe("https://gettravelvisa.com/en/blog/post");
    expect(alternates.es).toBe("https://gettravelvisa.com/es/blog/post");
    expect(alternates["x-default"]).toBe(
      "https://gettravelvisa.com/en/blog/post"
    );
    expect(Object.keys(alternates).filter(k => k !== "x-default")).toHaveLength(
      8
    );
  });

  it("emits only existing translations for partial availability", () => {
    const alternates = generateLanguageAlternates(
      baseUrl,
      "blog/visa-usa-turista",
      ["es"]
    );

    expect(alternates).toEqual({
      es: "https://gettravelvisa.com/es/blog/visa-usa-turista",
      "x-default": "https://gettravelvisa.com/es/blog/visa-usa-turista",
    });
  });

  it("prefers en for x-default when en is among available locales", () => {
    const alternates = generateLanguageAlternates(baseUrl, "blog/guide", [
      "es",
      "en",
      "fr",
    ]);

    expect(alternates["x-default"]).toBe(
      "https://gettravelvisa.com/en/blog/guide"
    );
    expect(alternates).toMatchObject({
      en: "https://gettravelvisa.com/en/blog/guide",
      es: "https://gettravelvisa.com/es/blog/guide",
      fr: "https://gettravelvisa.com/fr/blog/guide",
    });
    expect(alternates.de).toBeUndefined();
  });

  it("omits x-default when no locales are available", () => {
    const alternates = generateLanguageAlternates(baseUrl, "blog/missing", []);

    expect(alternates).toEqual({});
  });

  it("normalizes paths that omit a leading slash", () => {
    const alternates = generateLanguageAlternates(baseUrl, "blog/guide", [
      "de",
    ]);

    expect(alternates.de).toBe("https://gettravelvisa.com/de/blog/guide");
    expect(alternates["x-default"]).toBe(
      "https://gettravelvisa.com/de/blog/guide"
    );
  });
});

describe("generateAlternatesMetadata", () => {
  it("passes available locales through to language alternates", () => {
    const result = generateAlternatesMetadata(
      "https://gettravelvisa.com",
      "blog/visa-usa-turista",
      "es",
      ["es"]
    );

    expect(result.canonical).toBe(
      "https://gettravelvisa.com/es/blog/visa-usa-turista"
    );
    expect(result.languages).toEqual({
      es: "https://gettravelvisa.com/es/blog/visa-usa-turista",
      "x-default": "https://gettravelvisa.com/es/blog/visa-usa-turista",
    });
  });
});
