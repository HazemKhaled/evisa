/**
 * @jest-environment node
 */
import { NextRequest } from "next/server";

import { searchCountries } from "../../../lib/services/country-service";
import { GET } from "../search/route";

jest.mock("../../../lib/services/country-service");

describe("Search API Route", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("should return 400 if search query is missing", async () => {
    const request = new NextRequest("http://localhost/api/search", {
      method: "GET",
    });

    const response = await GET(request);
    const body = (await response.json()) as { error: string };

    expect(response.status).toBe(400);
    expect(body.error).toContain("required");
  });

  it("should return 400 if search query is blank", async () => {
    const request = new NextRequest("http://localhost/api/search?q=%20%20", {
      method: "GET",
    });

    const response = await GET(request);
    const body = (await response.json()) as { error: string };

    expect(response.status).toBe(400);
    expect(body.error).toContain("required");
  });

  it("should return 200 and country results on success", async () => {
    const mockResults = [
      { code: "FR", name: "France" },
      { code: "DE", name: "Germany" },
    ];
    (searchCountries as jest.Mock).mockResolvedValue(mockResults);

    const request = new NextRequest(
      "http://localhost/api/search?q=europe&limit=5",
      {
        method: "GET",
      }
    );

    const response = await GET(request);
    const body = (await response.json()) as { code: string; name: string }[];

    expect(response.status).toBe(200);
    expect(body).toEqual(mockResults);
    expect(searchCountries).toHaveBeenCalledWith("europe", "en", 5);
  });

  it("should send an explicit cache header on success", async () => {
    (searchCountries as jest.Mock).mockResolvedValue([]);

    const request = new NextRequest("http://localhost/api/search?q=visa", {
      method: "GET",
    });

    const response = await GET(request);

    expect(response.headers.get("Cache-Control")).toBe(
      "public, max-age=300, stale-while-revalidate=86400"
    );
  });

  it("should keep errors out of caches", async () => {
    const request = new NextRequest("http://localhost/api/search", {
      method: "GET",
    });

    const response = await GET(request);

    expect(response.headers.get("Cache-Control")).toBe("no-store");
  });
});
