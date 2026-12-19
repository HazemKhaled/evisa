import {
  compareIndexNames,
  getIndexLetter,
  getIndexLetterSet,
  getIndexSortKey,
  OTHER_LETTER,
  stripArabicDefiniteArticle,
} from "../index-letter";

/**
 * Arabic country names carry the definite article, so the index must drop it
 * before taking the letter: اليمن belongs under ي, not under ا.
 */
describe("getIndexLetter (Arabic)", () => {
  it.each([
    ["اليمن", "ي"],
    ["اليابان", "ي"],
    ["اليونان", "ي"],
    ["الإمارات العربية المتحدة", "ا"],
    ["السعودية", "س"],
    ["الولايات المتحدة", "و"],
    ["الجزائر", "ج"],
    ["البحرين", "ب"],
    ["المغرب", "م"],
    ["الكويت", "ك"],
    ["قطر", "ق"],
    ["مصر", "م"],
    ["عمان", "ع"],
    ["تركيا", "ت"],
  ])("files %s under %s", (name, letter) => {
    expect(getIndexLetter(name, "ar")).toBe(letter);
  });

  it("keeps hamza forms under their bare letter", () => {
    expect(getIndexLetter("أذربيجان", "ar")).toBe("ا");
    expect(getIndexLetter("إسبانيا", "ar")).toBe("ا");
    expect(getIndexLetter("آيسلندا", "ar")).toBe("ا");
  });

  it("puts names the alphabet cannot file in the trailing bucket", () => {
    expect(getIndexLetter("Algeria", "ar")).toBe(OTHER_LETTER);
    expect(getIndexLetter("3M", "ar")).toBe(OTHER_LETTER);
    expect(getIndexLetter("", "ar")).toBe(OTHER_LETTER);
  });
});

describe("getIndexLetter (Latin)", () => {
  it("keeps the existing behaviour", () => {
    expect(getIndexLetter("Spain", "en")).toBe("S");
    expect(getIndexLetter("Éspaña", "en")).toBe("E");
    expect(getIndexLetter("brasil", "pt")).toBe("B");
    expect(getIndexLetter("3M", "en")).toBe(OTHER_LETTER);
  });

  it("does not strip a leading article from Latin names", () => {
    expect(getIndexLetter("Albania", "en")).toBe("A");
    expect(getIndexSortKey("Albania", "en")).toBe("Albania");
  });
});

describe("stripArabicDefiniteArticle", () => {
  it("removes only a leading article", () => {
    expect(stripArabicDefiniteArticle("اليمن")).toBe("يمن");
    expect(stripArabicDefiniteArticle("ماليزيا")).toBe("ماليزيا");
    expect(stripArabicDefiniteArticle("ال")).toBe("ال");
  });
});

describe("getIndexSortKey", () => {
  it("sorts Arabic by the indexed name, so group order and letter agree", () => {
    const names = ["اليمن", "اليابان", "اليونان"];
    const sorted = [...names].sort((a, b) => compareIndexNames(a, b, "ar"));
    expect(sorted).toEqual(["اليابان", "اليمن", "اليونان"]);
    sorted.forEach(name => expect(getIndexLetter(name, "ar")).toBe("ي"));
  });
});

describe("index coverage", () => {
  const destinations = [
    { name: "اليمن" },
    { name: "اليابان" },
    { name: "الإمارات العربية المتحدة" },
    { name: "السعودية" },
    { name: "الولايات المتحدة" },
    { name: "الجزائر" },
    { name: "مصر" },
    { name: "تركيا" },
    { name: "Algeria" },
  ];

  const letters = destinations.map(d => getIndexLetter(d.name, "ar"));
  const enabled = new Set(letters);

  it("enables exactly the letters that have a destination", () => {
    getIndexLetterSet("ar").forEach(letter => {
      const count = letters.filter(l => l === letter).length;
      if (enabled.has(letter)) {
        expect(count).toBeGreaterThan(0);
      } else {
        expect(count).toBe(0);
      }
    });
  });

  it("loses no destination to the index", () => {
    const bucketed = new Set(getIndexLetterSet("ar"));
    const lost = destinations.filter(d => {
      const letter = getIndexLetter(d.name, "ar");
      return letter !== OTHER_LETTER && !bucketed.has(letter);
    });
    expect(lost).toEqual([]);
    expect(letters.filter(l => l === OTHER_LETTER)).toEqual([OTHER_LETTER]);
  });

  it("puts اليمن and اليابان under the same enabled letter", () => {
    expect(getIndexLetter("اليمن", "ar")).toBe("ي");
    expect(getIndexLetter("اليابان", "ar")).toBe("ي");
    expect(enabled.has("ي")).toBe(true);
  });
});
