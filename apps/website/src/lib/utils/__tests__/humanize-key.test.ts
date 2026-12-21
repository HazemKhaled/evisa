import {
  humanizeKey,
  labelOrSentence,
  translateWithFallback,
} from "../humanize-key";
import { formatVisaTypeLabel } from "../visa-type-utils";

describe("humanizeKey", () => {
  it("humanizes snake_case and kebab-case keys", () => {
    expect(humanizeKey("passport_copy")).toBe("Passport Copy");
    expect(humanizeKey("flight-booking")).toBe("Flight Booking");
  });
});

describe("translateWithFallback", () => {
  it("returns the translation when present", () => {
    const t = (key: string) =>
      key === "passport_copy" ? "Passport Copy" : key;
    expect(translateWithFallback(t, "passport_copy")).toBe("Passport Copy");
  });

  it("humanizes when the key is missing", () => {
    const t = (key: string) => key;
    expect(translateWithFallback(t, "hotel_reservation")).toBe(
      "Hotel Reservation"
    );
  });

  it("uses an explicit fallback when provided", () => {
    const t = (key: string) => key;
    expect(translateWithFallback(t, "visaTypes.tourist", "Tourist")).toBe(
      "Tourist"
    );
  });
});

describe("formatVisaTypeLabel", () => {
  it("capitalizes visa type slugs", () => {
    expect(formatVisaTypeLabel("tourist")).toBe("Tourist");
    expect(formatVisaTypeLabel("work_permit")).toBe("Work Permit");
  });
});

describe("labelOrSentence", () => {
  it("keeps a short label in title case", () => {
    expect(labelOrSentence("valid passport")).toBe("Valid Passport");
  });

  it("renders a sentence as written", () => {
    const sentence =
      "A Schengen visa does not allow entry to New Caledonia. You need a French overseas visa.";
    expect(labelOrSentence(sentence)).toBe(sentence);
  });

  it("renders anything long as written", () => {
    const long =
      "Visa-free only for diplomatic passport holders and holders of an ordinary passport carrying a French multiple-entry visa";
    expect(labelOrSentence(long)).toBe(long);
  });

  it("never touches Arabic", () => {
    const arabic = "تأشيرة شنغن لا تسمح بالدخول إلى كاليدونيا الجديدة";
    expect(labelOrSentence(arabic)).toBe(arabic);
  });
});
