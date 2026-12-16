import { generateAffiliateUrl } from "../affiliate-url";
import { getAffiliateCtaUrl, getVisaEligibility } from "../visa-service";

describe("generateAffiliateUrl", () => {
  const defaultArgs = {
    partnerSlug: "iVisa",
    destinationCode: "AE",
    locale: "en",
  };

  const originalEnv = process.env;

  beforeEach(() => {
    process.env = { ...originalEnv };
    delete process.env.NEXT_PUBLIC_IVISA_AFFILIATE_ID;
    delete process.env.NEXT_PUBLIC_VEEZAPORTAL_AFFILIATE_ID;
    delete process.env.NEXT_PUBLIC_AIRALO_AFFILIATE_ID;
    delete process.env.NEXT_PUBLIC_SAFETYWING_AFFILIATE_ID;
    delete process.env.NEXT_PUBLIC_WELCOMEPICKUPS_AFFILIATE_ID;
  });

  afterAll(() => {
    process.env = originalEnv;
  });

  it("should generate iVisa URL with default UTM params", () => {
    const url = generateAffiliateUrl(defaultArgs);

    expect(url).toContain("https://www.ivisa.com/apply?");
    expect(url).toContain("utm_source=gettravelvisa.com");
    expect(url).toContain("utm_medium=referral");
    expect(url).toContain("utm_campaign=affiliate_cta");
    expect(url).toContain("utm_term=en");
    expect(url).toContain("destination_code=AE");
  });

  it("should use locale as utm_term, not destination code", () => {
    const url = generateAffiliateUrl({
      partnerSlug: "iVisa",
      destinationCode: "SA",
      visaType: "tourist",
      locale: "es",
    });

    expect(url).toContain("utm_term=es");
    expect(url).not.toContain("utm_term=SA");
  });

  it("should never return an empty URL", () => {
    const url = generateAffiliateUrl(defaultArgs);

    expect(url).toBeTruthy();
    expect(url.startsWith("https://")).toBe(true);
  });

  it("should include passport_code when provided", () => {
    const url = generateAffiliateUrl({
      ...defaultArgs,
      passportCode: "US",
    });

    expect(url).toContain("passport_code=US");
  });

  it("should include visa_type when provided", () => {
    const url = generateAffiliateUrl({
      ...defaultArgs,
      visaType: "tourist",
    });

    expect(url).toContain("visa_type=tourist");
  });

  it("should include utm_content when provided", () => {
    const url = generateAffiliateUrl({
      ...defaultArgs,
      content: "passport",
    });

    expect(url).toContain("utm_content=passport");
  });

  it("should omit utm_content when not provided", () => {
    const url = generateAffiliateUrl(defaultArgs);

    expect(url).not.toContain("utm_content=");
  });

  it("should generate Veeza.ai URL with consistent host", () => {
    const url = generateAffiliateUrl({
      partnerSlug: "veezaportal",
      destinationCode: "AE",
      locale: "en",
    });

    expect(url).toContain("https://veezaportal.com/apply?");
    expect(url).not.toContain("www.veezaportal.com");
    expect(url).not.toContain("passport_code=");
  });

  it("should generate Airalo URL with consistent host", () => {
    const url = generateAffiliateUrl({
      partnerSlug: "airalo",
      destinationCode: "AE",
      locale: "en",
    });

    expect(url).toContain("https://airalo.com/apply?");
    expect(url).not.toContain("www.airalo.com");
  });

  it("should fall back to slug-based domain for unknown partners", () => {
    const url = generateAffiliateUrl({
      partnerSlug: "custom-partner",
      destinationCode: "AE",
      locale: "en",
    });

    expect(url).toContain("https://custom-partner.com/apply?");
  });

  it("should encode spaces as + in form-urlencoded format", () => {
    const url = generateAffiliateUrl({
      ...defaultArgs,
      visaType: "tourist visa",
    });

    // URLSearchParams encodes spaces as + (application/x-www-form-urlencoded)
    expect(url).toContain("visa_type=tourist+visa");
  });

  it("should not include optional params when undefined", () => {
    const url = generateAffiliateUrl(defaultArgs);

    expect(url).not.toContain("passport_code=");
    expect(url).not.toContain("visa_type=");
    expect(url).not.toContain("affiliate_id=");
  });

  it("should omit affiliate_id when the partner env var is unset", () => {
    const url = generateAffiliateUrl(defaultArgs);

    expect(url).not.toContain("affiliate_id=");
  });

  it("should append affiliate_id only when the partner env var is set", () => {
    process.env.NEXT_PUBLIC_IVISA_AFFILIATE_ID = "test-aff-123";

    const url = generateAffiliateUrl(defaultArgs);

    expect(url).toContain("affiliate_id=test-aff-123");
  });

  it("should not leak another partner's affiliate id", () => {
    process.env.NEXT_PUBLIC_IVISA_AFFILIATE_ID = "ivisa-only";

    const url = generateAffiliateUrl({
      partnerSlug: "airalo",
      destinationCode: "AE",
      locale: "en",
    });

    expect(url).not.toContain("affiliate_id=");
  });

  it("should default to the partner apply path", () => {
    const url = generateAffiliateUrl(defaultArgs);

    expect(url).toContain("https://www.ivisa.com/apply?");
  });

  it("should use a custom landing path when provided", () => {
    const url = generateAffiliateUrl({
      ...defaultArgs,
      path: "nomad-insurance",
    });

    expect(url).toContain("https://www.ivisa.com/nomad-insurance?");
    expect(url).not.toContain("/apply");
  });

  it("should link the partner homepage when the path is empty", () => {
    const url = generateAffiliateUrl({
      ...defaultArgs,
      path: "",
    });

    expect(url).toContain("https://www.ivisa.com?");
    expect(url).not.toContain("https://www.ivisa.com/");
  });

  it("should trim surrounding slashes from a custom path", () => {
    const url = generateAffiliateUrl({
      ...defaultArgs,
      path: "/en/travel-insurance/",
    });

    expect(url).toContain("https://www.ivisa.com/en/travel-insurance?");
  });

  it("should resolve registered sidebar partners to their canonical hosts", () => {
    const safetywing = generateAffiliateUrl({
      partnerSlug: "safetywing",
      destinationCode: "AE",
      locale: "en",
      path: "",
    });
    const welcomepickups = generateAffiliateUrl({
      partnerSlug: "welcomepickups",
      destinationCode: "AE",
      locale: "en",
      path: "",
    });

    expect(safetywing).toContain("https://www.safetywing.com?");
    expect(welcomepickups).toContain("https://www.welcomepickups.com?");
  });

  it("should append affiliate_id for sidebar partners when their env var is set", () => {
    process.env.NEXT_PUBLIC_SAFETYWING_AFFILIATE_ID = "sw-123";

    const url = generateAffiliateUrl({
      partnerSlug: "safetywing",
      destinationCode: "AE",
      locale: "en",
      path: "",
    });

    expect(url).toContain("affiliate_id=sw-123");
  });

  it("should not leak a safetywing id to another partner", () => {
    process.env.NEXT_PUBLIC_SAFETYWING_AFFILIATE_ID = "sw-123";

    const url = generateAffiliateUrl({
      partnerSlug: "welcomepickups",
      destinationCode: "AE",
      locale: "en",
      path: "",
    });

    expect(url).not.toContain("affiliate_id=");
  });
});

describe("getAffiliateCtaUrl", () => {
  it("routes visa_free eligibility to Airalo with destination and passport pre-populated", () => {
    const url = getAffiliateCtaUrl({
      destinationCode: "AE",
      passportCode: "US",
      eligibilityStatus: "visa_free",
      locale: "en",
    });

    expect(url).toContain("https://airalo.com/apply?");
    expect(url).toContain("destination_code=AE");
    expect(url).toContain("passport_code=US");
    expect(url).toContain("utm_term=en");
  });

  it("routes requiresInterview visas to Veeza.ai partner URL with destination and passport pre-populated", () => {
    const url = getAffiliateCtaUrl({
      destinationCode: "DE",
      passportCode: "EG",
      eligibilityStatus: "required",
      requiresInterview: true,
      visaType: "Schengen Tourist Visa",
      locale: "ar",
    });

    expect(url).toContain("https://veezaportal.com/apply?");
    expect(url).toContain("destination_code=DE");
    expect(url).toContain("passport_code=EG");
    expect(url).toContain("utm_term=ar");
  });

  it("routes standard e-Visa / eta / required visas to iVisa with destination and passport pre-populated", () => {
    const url = getAffiliateCtaUrl({
      destinationCode: "TR",
      passportCode: "PK",
      eligibilityStatus: "eta",
      visaType: "e-Visa",
      locale: "en",
    });

    expect(url).toContain("https://www.ivisa.com/apply?");
    expect(url).toContain("destination_code=TR");
    expect(url).toContain("passport_code=PK");
    expect(url).toContain("visa_type=e-Visa");
  });

  it("exposes getVisaEligibility helper in visa-service", () => {
    expect(typeof getVisaEligibility).toBe("function");
  });
});
