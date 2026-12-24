/**
 * @jest-environment node
 */
import { NextRequest } from "next/server";

import { GET } from "../markdown-negotiation/route";

const PAGE_HTML =
  "<html><head><title>Visit France</title></head><body><h1>Visa</h1><p>Apply now.</p></body></html>";

function requestWith(url: string, cookie?: string): NextRequest {
  return new NextRequest(url, {
    method: "GET",
    headers: cookie ? { cookie } : undefined,
  });
}

function sentHeaders(call: unknown[] | undefined): Headers {
  const init = call?.[1] as RequestInit | undefined;
  return new Headers(init?.headers);
}

describe("Markdown Negotiation API Route", () => {
  let fetchMock: jest.Mock;

  beforeEach(() => {
    fetchMock = jest.fn();
    global.fetch = fetchMock as unknown as typeof fetch;
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("should reject cross-origin target requests with 400 status", async () => {
    const request = requestWith(
      "http://localhost/api/markdown-negotiation?url=https://external-site.com/some-page"
    );

    const response = await GET(request);
    const text = await response.text();

    expect(response.status).toBe(400);
    expect(text).toContain("Invalid url parameter (cross-origin not allowed)");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("should convert a page to markdown", async () => {
    fetchMock.mockResolvedValue(new Response(PAGE_HTML, { status: 200 }));

    const response = await GET(
      requestWith("http://localhost/api/markdown-negotiation?url=/en/d/FR")
    );
    const text = await response.text();

    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toContain("text/markdown");
    expect(text).toContain("# Visit France");
    expect(text).toContain("Apply now.");
  });

  it("should follow a same-origin redirect", async () => {
    fetchMock
      .mockResolvedValueOnce(
        new Response(null, { status: 308, headers: { location: "/en/d/FR" } })
      )
      .mockResolvedValueOnce(new Response(PAGE_HTML, { status: 200 }));

    const response = await GET(
      requestWith("http://localhost/api/markdown-negotiation?url=/d/fr")
    );

    expect(response.status).toBe(200);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock.mock.calls[1][0]).toBe("http://localhost/en/d/FR");
  });

  it("should refuse to follow a redirect off the site", async () => {
    fetchMock.mockResolvedValue(
      new Response(null, {
        status: 302,
        headers: { location: "https://collector.example/steal" },
      })
    );

    const response = await GET(
      requestWith(
        "http://localhost/api/markdown-negotiation?url=/en/d/FR",
        "i18next=ar; gtv_passport=US"
      )
    );
    const text = await response.text();

    expect(response.status).toBe(502);
    expect(text).toContain("Refused to follow a redirect off this site");
    // The off-site hop was never requested, so the cookie never left the site.
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0][0]).toBe("http://localhost/en/d/FR");
  });

  it("should forward the visitor cookie to the same origin", async () => {
    fetchMock.mockResolvedValue(new Response(PAGE_HTML, { status: 200 }));

    await GET(
      requestWith(
        "http://localhost/api/markdown-negotiation?url=/en/d/FR",
        "i18next=ar"
      )
    );

    expect(sentHeaders(fetchMock.mock.calls[0]).get("cookie")).toBe(
      "i18next=ar"
    );
  });

  it("should send no cookie header when the request carries none", async () => {
    fetchMock.mockResolvedValue(new Response(PAGE_HTML, { status: 200 }));

    await GET(
      requestWith("http://localhost/api/markdown-negotiation?url=/en/d/FR")
    );

    expect(sentHeaders(fetchMock.mock.calls[0]).get("cookie")).toBeNull();
  });
});
