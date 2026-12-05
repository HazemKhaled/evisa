import { generateVisaServiceJsonLd } from "../json-ld";

describe("generateVisaServiceJsonLd", () => {
  const service = {
    name: "tourist",
    description: "Tourist visa description",
    url: "https://gettravelvisa.com/en/d/JP/v/tourist",
    destinationName: "Japan",
    destinationCode: "JP",
    providerName: "GetTravelVisa.com",
    providerUrl: "https://gettravelvisa.com",
    fee: 15000,
    currency: "JPY",
    processingDays: 14,
    durationDays: 30,
    verified: true,
    isFree: false,
    localizedProcessingLabel: "Processing Time",
  };

  it("should not include top-level processingTime property", () => {
    const result = generateVisaServiceJsonLd(service);
    expect(result).not.toHaveProperty("processingTime");
  });

  it("should include processing time in additionalProperty with ISO 8601 duration and valueReference", () => {
    const result = generateVisaServiceJsonLd(service);
    const processingTimeProp = result.additionalProperty.find(
      p => p.name === "Processing Time"
    ) as { value: string; valueReference: string } | undefined;

    expect(processingTimeProp).toBeDefined();
    expect(processingTimeProp?.value).toBe("P14D");
    expect(processingTimeProp?.valueReference).toBe(
      "https://schema.org/Duration"
    );
  });

  it("should use localizedProcessingTime if provided", () => {
    const localizedService = {
      ...service,
      localizedProcessingTime: "PT24H",
    };
    const result = generateVisaServiceJsonLd(localizedService);
    const processingTimeProp = result.additionalProperty.find(
      p => p.name === "Processing Time"
    ) as { value: string } | undefined;

    expect(processingTimeProp?.value).toBe("PT24H");
  });

  it("emits Offer/price only for verified records", () => {
    const verified = generateVisaServiceJsonLd(service);
    expect(verified.offers).toEqual(
      expect.objectContaining({
        "@type": "Offer",
        price: "15000",
        priceCurrency: "JPY",
      })
    );

    const unverified = generateVisaServiceJsonLd({
      ...service,
      verified: false,
      fee: 0,
    });
    expect(unverified).not.toHaveProperty("offers");
    expect(unverified.additionalProperty.some(p => p.name === "Fee")).toBe(
      false
    );
  });

  it("emits free Offer when verified and explicitly free", () => {
    const result = generateVisaServiceJsonLd({
      ...service,
      fee: 0,
      isFree: true,
      verified: true,
    });
    expect(result.offers).toEqual(
      expect.objectContaining({
        "@type": "Offer",
        price: "0",
        priceCurrency: "JPY",
      })
    );
  });
});
