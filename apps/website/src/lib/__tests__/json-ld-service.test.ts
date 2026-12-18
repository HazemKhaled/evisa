import {
  generateDestinationJsonLd,
  generateGovernmentServiceJsonLd,
  generateVisaServiceJsonLd,
} from "../json-ld";

jest.mock("../consts", () => ({
  env: { baseUrl: "https://gettravelvisa.com" },
}));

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

describe("generateDestinationJsonLd verified offers", () => {
  const destination = {
    code: "JP",
    name: "Japan",
    localizedName: "Japan",
    heroImage: null,
    about: null,
    continent: "Asia",
    region: null,
    totalVisaTypes: 2,
    hasVisaFreeEntry: false,
    hasVisaOnArrival: false,
    visaTypes: [
      {
        id: 1,
        type: "tourist",
        name: "Tourist Visa",
        duration: 90,
        fee: 15000,
        currency: "JPY",
        processingTime: 5,
        isFree: false,
        sourceUrl: "https://www.mofa.go.jp/visa",
        lastVerifiedAt: "2026-12-01T00:00:00.000Z",
        requiresInterview: false,
        isMultiEntry: false,
        documents: null,
        requirements: ["Valid passport"],
      },
      {
        id: 2,
        type: "business",
        name: "Business Visa",
        duration: 30,
        fee: 0,
        currency: "JPY",
        processingTime: 14,
        isFree: false,
        sourceUrl: null,
        lastVerifiedAt: null,
        requiresInterview: false,
        isMultiEntry: false,
        documents: null,
        requirements: null,
      },
    ],
  };

  it("emits Offer catalog only for verified visa types", () => {
    const result = generateDestinationJsonLd(destination as never, "en");
    const services = (result["@graph"] as Record<string, unknown>[]).filter(
      node => node["@type"] === "Service"
    );

    expect(services).toHaveLength(2);
    expect(services[0]).toHaveProperty("hasOfferCatalog");
    expect(services[1]).not.toHaveProperty("hasOfferCatalog");
    expect(services[0].additionalProperty).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          name: "Processing Time",
          value: "P5D",
        }),
      ])
    );
    expect(services[1]).not.toHaveProperty("additionalProperty");
  });

  it("emits free Offer for verified isFree visas", () => {
    const freeDestination = {
      ...destination,
      visaTypes: [
        {
          ...destination.visaTypes[0],
          fee: 0,
          isFree: true,
        },
      ],
    };

    const result = generateDestinationJsonLd(freeDestination as never, "en");
    const service = (result["@graph"] as Record<string, unknown>[]).find(
      node => node["@type"] === "Service"
    ) as {
      hasOfferCatalog: {
        itemListElement: { price: string }[];
      };
    };

    expect(service.hasOfferCatalog.itemListElement[0].price).toBe("0");
  });
});

describe("generateGovernmentServiceJsonLd", () => {
  it("generates a GovernmentService schema tailored to the [Passport] -> [Destination] pair", () => {
    const schema = generateGovernmentServiceJsonLd({
      name: "United States to United Arab Emirates Visa Requirements",
      description:
        "United States citizens do not need a visa for United Arab Emirates in 2026.",
      url: "https://gettravelvisa.com/en/d/ae/p/us",
      serviceType: "Visa Eligibility & Application Service",
      destinationName: "United Arab Emirates",
      destinationCode: "AE",
      passportName: "United States",
      passportCode: "US",
      eligibilityStatus: "visa_free",
      maxStayDays: 30,
      processingTimeRange: { min: 2, max: 5 },
      feeRange: { min: 50, max: 120, currency: "USD" },
    });

    expect(schema).toMatchObject({
      "@context": "https://schema.org",
      "@type": "GovernmentService",
      name: "United States to United Arab Emirates Visa Requirements",
      url: "https://gettravelvisa.com/en/d/ae/p/us",
      areaServed: {
        "@type": "Country",
        name: "United Arab Emirates",
        identifier: "AE",
      },
      audience: {
        "@type": "Audience",
        audienceType: "United States",
        geographicArea: {
          "@type": "Country",
          name: "United States",
          identifier: "US",
        },
      },
      offers: {
        "@type": "AggregateOffer",
        lowPrice: "50",
        highPrice: "120",
        priceCurrency: "USD",
      },
    });
    expect(schema.additionalProperty).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          name: "eligibilityStatus",
          value: "visa_free",
        }),
        expect.objectContaining({
          name: "maxStayDays",
          value: "30",
        }),
      ])
    );
  });
});
