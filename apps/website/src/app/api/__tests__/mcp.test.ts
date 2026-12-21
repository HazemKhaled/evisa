/**
 * @jest-environment node
 */
import { NextRequest } from "next/server";

import { searchCountries } from "../../../lib/services/country-service";
import {
  checkVisaEligibility,
  getPassportMobility,
  type PassportMobilitySummary,
} from "../../../lib/services/visa-service";
import { GET, POST } from "../mcp/route";

jest.mock("../../../lib/services/country-service");
jest.mock("../../../lib/services/visa-service");

interface McpTestResponse {
  status?: string;
  jsonrpc?: string;
  result?: {
    serverInfo?: {
      name: string;
    };
    tools?: {
      name: string;
      inputSchema?: {
        type: string;
        properties?: Record<string, unknown>;
        required?: string[];
      };
    }[];
    content?: {
      text: string;
    }[];
    isError?: boolean;
  };
  error?: {
    code: number;
    message: string;
  };
}

describe("MCP API Route", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe("GET", () => {
    it("should return ok status", async () => {
      const response = await GET();
      const body = (await response.json()) as McpTestResponse;
      expect(response.status).toBe(200);
      expect(body.status).toBe("ok");
    });
  });

  describe("POST", () => {
    it("should handle initialize request", async () => {
      const request = new NextRequest("http://localhost/api/mcp", {
        method: "POST",
        body: JSON.stringify({
          jsonrpc: "2.0",
          method: "initialize",
          id: 1,
        }),
      });

      const response = await POST(request);
      const body = (await response.json()) as McpTestResponse;

      expect(response.status).toBe(200);
      expect(body.jsonrpc).toBe("2.0");
      expect(body.result?.serverInfo?.name).toBe("GetTravelVisa Agent Tools");
    });

    it("should handle tools/list request", async () => {
      const request = new NextRequest("http://localhost/api/mcp", {
        method: "POST",
        body: JSON.stringify({
          jsonrpc: "2.0",
          method: "tools/list",
          id: 2,
        }),
      });

      const response = await POST(request);
      const body = (await response.json()) as McpTestResponse;

      expect(response.status).toBe(200);
      expect(body.result?.tools || []).toHaveLength(4);
      expect(body.result?.tools?.[0]?.name).toBe("check_visa_eligibility");
      expect(body.result?.tools?.[1]?.name).toBe("search_destinations");
      expect(body.result?.tools?.[2]?.name).toBe("get_visa_free_destinations");
      expect(body.result?.tools?.[3]?.name).toBe("get_passport_mobility_score");
      expect(
        body.result?.tools?.[0]?.inputSchema?.properties?.locale
      ).toBeDefined();
      expect(
        body.result?.tools?.[1]?.inputSchema?.properties?.locale
      ).toBeDefined();
      expect(body.result?.tools?.[2]?.inputSchema?.required).toEqual([
        "passportCountry",
      ]);
      expect(body.result?.tools?.[3]?.inputSchema?.required).toEqual([
        "passportCountry",
      ]);
    });

    it("should handle tools/call for check_visa_eligibility", async () => {
      (checkVisaEligibility as jest.Mock).mockResolvedValue({
        allowed: true,
        visaRequirement: "No visa required",
        lastVerifiedAt: "2026-11-20",
      });

      const request = new NextRequest("http://localhost/api/mcp", {
        method: "POST",
        body: JSON.stringify({
          jsonrpc: "2.0",
          method: "tools/call",
          params: {
            name: "check_visa_eligibility",
            arguments: {
              passportCountry: "US",
              destinationCountry: "FR",
            },
          },
          id: 3,
        }),
      });

      const response = await POST(request);
      const body = (await response.json()) as McpTestResponse;

      expect(response.status).toBe(200);
      expect(checkVisaEligibility).toHaveBeenCalledWith("US", "FR", "en");
      const payload = JSON.parse(
        body.result?.content?.[0]?.text ?? "{}"
      ) as Record<string, unknown>;
      expect(payload.visaRequirement).toBe("No visa required");
      expect(payload.canonicalUrl).toBe("http://localhost/en/d/FR/p/US");
      expect(payload.lastUpdated).toBe("2026-11-20");
    });

    it("should handle tools/call for search_destinations", async () => {
      (searchCountries as jest.Mock).mockResolvedValue([
        { code: "FR", name: "France", updatedAt: "2026-10-15" },
      ]);

      const request = new NextRequest("http://localhost/api/mcp", {
        method: "POST",
        body: JSON.stringify({
          jsonrpc: "2.0",
          method: "tools/call",
          params: {
            name: "search_destinations",
            arguments: {
              query: "France",
            },
          },
          id: 4,
        }),
      });

      const response = await POST(request);
      const body = (await response.json()) as McpTestResponse;

      expect(response.status).toBe(200);
      expect(searchCountries).toHaveBeenCalledWith("France", "en", 10);
      const payload = JSON.parse(
        body.result?.content?.[0]?.text ?? "[]"
      ) as Record<string, unknown>[];
      expect(payload[0].code).toBe("FR");
      expect(payload[0].canonicalUrl).toBe("http://localhost/en/d/FR");
      expect(payload[0].lastUpdated).toBe("2026-10-15");
    });

    it("should handle tools/call for check_visa_eligibility with locale in arguments", async () => {
      (checkVisaEligibility as jest.Mock).mockResolvedValue({
        allowed: true,
        visaRequirement: "No visa required",
      });

      const request = new NextRequest("http://localhost/api/mcp", {
        method: "POST",
        body: JSON.stringify({
          jsonrpc: "2.0",
          method: "tools/call",
          params: {
            name: "check_visa_eligibility",
            arguments: {
              passportCountry: "US",
              destinationCountry: "FR",
              locale: "es",
            },
          },
          id: 5,
        }),
      });

      const response = await POST(request);
      expect(response.status).toBe(200);
      expect(checkVisaEligibility).toHaveBeenCalledWith("US", "FR", "es");
    });

    it("should handle tools/call for check_visa_eligibility with locale in JSON-RPC params", async () => {
      (checkVisaEligibility as jest.Mock).mockResolvedValue({
        allowed: true,
        visaRequirement: "No visa required",
      });

      const request = new NextRequest("http://localhost/api/mcp", {
        method: "POST",
        body: JSON.stringify({
          jsonrpc: "2.0",
          method: "tools/call",
          params: {
            name: "check_visa_eligibility",
            locale: "ar",
            arguments: {
              passportCountry: "US",
              destinationCountry: "FR",
            },
          },
          id: 6,
        }),
      });

      const response = await POST(request);
      expect(response.status).toBe(200);
      expect(checkVisaEligibility).toHaveBeenCalledWith("US", "FR", "ar");
    });

    it("should handle tools/call for check_visa_eligibility with locale in query parameter", async () => {
      (checkVisaEligibility as jest.Mock).mockResolvedValue({
        allowed: true,
        visaRequirement: "No visa required",
      });

      const request = new NextRequest("http://localhost/api/mcp?locale=fr", {
        method: "POST",
        body: JSON.stringify({
          jsonrpc: "2.0",
          method: "tools/call",
          params: {
            name: "check_visa_eligibility",
            arguments: {
              passportCountry: "US",
              destinationCountry: "FR",
            },
          },
          id: 7,
        }),
      });

      const response = await POST(request);
      expect(response.status).toBe(200);
      expect(checkVisaEligibility).toHaveBeenCalledWith("US", "FR", "fr");
    });

    describe("get_visa_free_destinations", () => {
      const mobilityFixture: PassportMobilitySummary = {
        passportCode: "US",
        passportName: "United States",
        destinations: [
          {
            destinationCode: "FR",
            destinationName: "France",
            continent: "Europe",
            eligibilityStatus: "visa_free",
            maxStayDays: 90,
            lastUpdated: "2026-11-30",
          },
          {
            destinationCode: "AE",
            destinationName: "United Arab Emirates",
            continent: "Asia",
            eligibilityStatus: "on_arrival",
            lastUpdated: "2026-11-28",
          },
          {
            destinationCode: "SG",
            destinationName: "Singapore",
            continent: "Asia",
            eligibilityStatus: "eta",
          },
          {
            destinationCode: "RU",
            destinationName: "Russia",
            continent: "Europe",
            eligibilityStatus: "required",
            maxStayDays: 30,
          },
        ],
        mobilityScore: 3,
        sourcedDestinationCount: 4,
        unsourcedDestinationCount: 2,
        statusCounts: {
          visa_free: 1,
          on_arrival: 1,
          eta: 1,
          required: 1,
          not_allowed: 0,
          unknown: 2,
        },
        dataAsOf: "2026-11-30",
      };

      it("should categorize destinations with canonical URLs and lastUpdated", async () => {
        (getPassportMobility as jest.Mock).mockResolvedValue(mobilityFixture);

        const request = new NextRequest("http://localhost/api/mcp", {
          method: "POST",
          body: JSON.stringify({
            jsonrpc: "2.0",
            method: "tools/call",
            params: {
              name: "get_visa_free_destinations",
              arguments: {
                passportCountry: "us",
              },
            },
            id: 8,
          }),
        });

        const response = await POST(request);
        const body = (await response.json()) as McpTestResponse;

        expect(response.status).toBe(200);
        expect(getPassportMobility).toHaveBeenCalledWith("US", "en");

        const payload = JSON.parse(body.result?.content?.[0]?.text ?? "{}") as {
          visaFree: Record<string, unknown>[];
          onArrival: Record<string, unknown>[];
          eta: Record<string, unknown>[];
          lastUpdated: string | null;
          hubUrl: string;
          passportCountry: string;
          passportName: string;
        };
        expect(payload.passportCountry).toBe("US");
        expect(payload.passportName).toBe("United States");
        expect(payload.visaFree).toHaveLength(1);
        expect(payload.onArrival).toHaveLength(1);
        expect(payload.eta).toHaveLength(1);
        expect(payload.visaFree[0]).toEqual({
          destinationCode: "FR",
          destinationName: "France",
          eligibilityStatus: "visa_free",
          maxStayDays: 90,
          lastUpdated: "2026-11-30",
          canonicalUrl: "http://localhost/en/d/FR/p/US",
        });
        // Entries without a value omit the key rather than emitting null.
        expect(payload.onArrival[0].maxStayDays).toBeUndefined();
        expect(payload.eta[0].lastUpdated).toBeUndefined();
        expect(payload.lastUpdated).toBe("2026-11-30");
        expect(payload.hubUrl).toBe("http://localhost/en/passport/US");
      });

      it("should return an error result when the passport is unknown", async () => {
        (getPassportMobility as jest.Mock).mockResolvedValue(null);

        const request = new NextRequest("http://localhost/api/mcp", {
          method: "POST",
          body: JSON.stringify({
            jsonrpc: "2.0",
            method: "tools/call",
            params: {
              name: "get_visa_free_destinations",
              arguments: {
                passportCountry: "ZZ",
              },
            },
            id: 9,
          }),
        });

        const response = await POST(request);
        const body = (await response.json()) as McpTestResponse;

        expect(response.status).toBe(200);
        expect(getPassportMobility).toHaveBeenCalledWith("ZZ", "en");
        expect(body.result?.isError).toBe(true);
        expect(body.result?.content?.[0]?.text).toContain("ZZ");
      });

      it("should reject a missing passportCountry", async () => {
        const request = new NextRequest("http://localhost/api/mcp", {
          method: "POST",
          body: JSON.stringify({
            jsonrpc: "2.0",
            method: "tools/call",
            params: {
              name: "get_visa_free_destinations",
              arguments: {},
            },
            id: 10,
          }),
        });

        const response = await POST(request);
        const body = (await response.json()) as McpTestResponse;

        expect(response.status).toBe(200);
        expect(body.error?.code).toBe(-32602);
        expect(getPassportMobility).not.toHaveBeenCalled();
      });
    });

    describe("get_passport_mobility_score", () => {
      const mobilityFixture: PassportMobilitySummary = {
        passportCode: "US",
        passportName: "United States",
        destinations: [],
        mobilityScore: 2,
        sourcedDestinationCount: 3,
        unsourcedDestinationCount: 1,
        statusCounts: {
          visa_free: 1,
          on_arrival: 1,
          eta: 0,
          required: 1,
          not_allowed: 0,
          unknown: 1,
        },
        dataAsOf: "2026-11-30",
      };

      it("should return the score, status counts, and canonical hub URL", async () => {
        (getPassportMobility as jest.Mock).mockResolvedValue(mobilityFixture);

        const request = new NextRequest("http://localhost/api/mcp", {
          method: "POST",
          body: JSON.stringify({
            jsonrpc: "2.0",
            method: "tools/call",
            params: {
              name: "get_passport_mobility_score",
              arguments: {
                passportCountry: "US",
              },
            },
            id: 11,
          }),
        });

        const response = await POST(request);
        const body = (await response.json()) as McpTestResponse;

        expect(response.status).toBe(200);
        expect(getPassportMobility).toHaveBeenCalledWith("US", "en");

        const payload = JSON.parse(body.result?.content?.[0]?.text ?? "{}") as {
          mobilityScore: number;
          statusCounts: Record<string, number>;
          sourcedDestinationCount: number;
          lastUpdated: string | null;
          canonicalUrl: string;
        };
        expect(payload.mobilityScore).toBe(2);
        expect(payload.statusCounts).toEqual(mobilityFixture.statusCounts);
        expect(payload.sourcedDestinationCount).toBe(3);
        expect(payload.lastUpdated).toBe("2026-11-30");
        expect(payload.canonicalUrl).toBe("http://localhost/en/passport/US");
      });

      it("should return an error result when the passport is unknown", async () => {
        (getPassportMobility as jest.Mock).mockResolvedValue(null);

        const request = new NextRequest("http://localhost/api/mcp", {
          method: "POST",
          body: JSON.stringify({
            jsonrpc: "2.0",
            method: "tools/call",
            params: {
              name: "get_passport_mobility_score",
              arguments: {
                passportCountry: "ZZ",
              },
            },
            id: 12,
          }),
        });

        const response = await POST(request);
        const body = (await response.json()) as McpTestResponse;

        expect(response.status).toBe(200);
        expect(body.result?.isError).toBe(true);
        expect(body.result?.content?.[0]?.text).toContain("ZZ");
      });

      it("should reject a missing passportCountry", async () => {
        const request = new NextRequest("http://localhost/api/mcp", {
          method: "POST",
          body: JSON.stringify({
            jsonrpc: "2.0",
            method: "tools/call",
            params: {
              name: "get_passport_mobility_score",
              arguments: {},
            },
            id: 13,
          }),
        });

        const response = await POST(request);
        const body = (await response.json()) as McpTestResponse;

        expect(response.status).toBe(200);
        expect(body.error?.code).toBe(-32602);
        expect(getPassportMobility).not.toHaveBeenCalled();
      });
    });

    it("should reject invalid jsonrpc version", async () => {
      const request = new NextRequest("http://localhost/api/mcp", {
        method: "POST",
        body: JSON.stringify({
          jsonrpc: "1.0",
          method: "initialize",
          id: 1,
        }),
      });

      const response = await POST(request);
      expect(response.status).toBe(400);
    });
  });
});
