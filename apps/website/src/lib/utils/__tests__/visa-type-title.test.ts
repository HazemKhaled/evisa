import {
  formatVisaTypeTitle,
  visaTypeArticle,
} from "@/lib/utils/visa-type-utils";

describe("formatVisaTypeTitle", () => {
  it("appends the word visa to an ordinary type label", () => {
    expect(formatVisaTypeTitle("tourist")).toBe("Tourist visa");
    expect(formatVisaTypeTitle("business_visa")).toBe("Business Visa");
  });

  it("never doubles the word for a type whose label already carries it", () => {
    expect(formatVisaTypeTitle("evisa")).toBe("Evisa");
    expect(formatVisaTypeTitle("eVisa")).toBe("EVisa");
  });
});

describe("visaTypeArticle", () => {
  it("picks the article by the first letter of the title", () => {
    expect(visaTypeArticle("Evisa")).toBe("an");
    expect(visaTypeArticle("E-visa")).toBe("an");
    expect(visaTypeArticle("Tourist visa")).toBe("a");
  });
});
