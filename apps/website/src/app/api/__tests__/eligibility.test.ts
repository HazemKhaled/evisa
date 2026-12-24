/**
 * @jest-environment node
 */
import { NextRequest } from "next/server";

import { checkVisaEligibility } from "../../../lib/services/visa-service";
import { GET } from "../eligibility/route";

jest.mock("../../../lib/services/visa-service");

interface EligibilityTestResponse {
  allowed?: boolean;
  visaRequirement?: string;
  error?: string;
}

describe("Eligibility API Route", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("should return 400 if passport is missing", async () => {
    const request = new NextRequest(
      "http://localhost/api/eligibility?destination=FR",
      {
        method: "GET",
      }
    );

    const response = await GET(request);
    const body = (await response.json()) as EligibilityTestResponse;

    expect(response.status).toBe(400);
    expect(body.error).toContain("required");
  });

  it("should return 400 if destination is missing", async () => {
    const request = new NextRequest(
      "http://localhost/api/eligibility?passport=US",
      {
        method: "GET",
      }
    );

    const response = await GET(request);
    const body = (await response.json()) as EligibilityTestResponse;

    expect(response.status).toBe(400);
    expect(body.error).toContain("required");
  });

  it("should return 404 if checkVisaEligibility returns null", async () => {
    (checkVisaEligibility as jest.Mock).mockResolvedValue(null);

    const request = new NextRequest(
      "http://localhost/api/eligibility?passport=US&destination=XY",
      {
        method: "GET",
      }
    );

    const response = await GET(request);
    const body = (await response.json()) as EligibilityTestResponse;

    expect(response.status).toBe(404);
    expect(body.error).toContain("not found");
  });

  it("should return 200 and eligibility data on success", async () => {
    const mockResult = {
      allowed: true,
      visaRequirement: "No visa required",
    };
    (checkVisaEligibility as jest.Mock).mockResolvedValue(mockResult);

    const request = new NextRequest(
      "http://localhost/api/eligibility?passport=US&destination=FR",
      {
        method: "GET",
      }
    );

    const response = await GET(request);
    const body = (await response.json()) as EligibilityTestResponse;

    expect(response.status).toBe(200);
    expect(body).toEqual(mockResult);
    expect(checkVisaEligibility).toHaveBeenCalledWith("US", "FR", "en");
  });

  it("should send an explicit cache header on success", async () => {
    (checkVisaEligibility as jest.Mock).mockResolvedValue({ allowed: true });

    const request = new NextRequest(
      "http://localhost/api/eligibility?passport=US&destination=FR",
      { method: "GET" }
    );

    const response = await GET(request);

    expect(response.headers.get("Cache-Control")).toBe(
      "public, max-age=300, stale-while-revalidate=86400"
    );
  });

  it("should keep errors out of caches", async () => {
    (checkVisaEligibility as jest.Mock).mockResolvedValue(null);

    const request = new NextRequest(
      "http://localhost/api/eligibility?passport=US&destination=XY",
      { method: "GET" }
    );

    const response = await GET(request);

    expect(response.headers.get("Cache-Control")).toBe("no-store");
  });
});
