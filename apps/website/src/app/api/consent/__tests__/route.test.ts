/**
 * @jest-environment node
 */
import { type NextRequest, NextRequest as NextRequestCtor } from "next/server";

import { CONSENT_CMP_VERSION, CONSENT_COOKIE_NAME } from "@/lib/consent/cookie";

import { GET, POST } from "../route";

function request(
  init: { country?: string; cookie?: string; body?: unknown } = {}
): NextRequest {
  const headers = new Headers();
  if (init.country) {
    headers.set("cf-ipcountry", init.country);
  }
  if (init.cookie) {
    headers.set("cookie", init.cookie);
  }
  return new NextRequestCtor("https://gettravelvisa.com/api/consent", {
    method: init.body === undefined ? "GET" : "POST",
    headers,
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
  });
}

interface ConsentResponse {
  consentRequired: boolean;
  decision: string | null;
  allowed: boolean;
  showPrompt: boolean;
  timestamp: number | null;
  cmpVersion: string;
  cookieName: string;
}

function json(response: Response): Promise<ConsentResponse> {
  return response.json() as Promise<ConsentResponse>;
}

describe("GET /api/consent", () => {
  it("returns the verdict for an EEA visitor with no decision", async () => {
    const response = await GET(request({ country: "FR" }));
    const body = await json(response);

    expect(response.status).toBe(200);
    expect(body).toMatchObject({
      consentRequired: true,
      decision: null,
      allowed: false,
      showPrompt: true,
      cmpVersion: CONSENT_CMP_VERSION,
      cookieName: CONSENT_COOKIE_NAME,
    });
    expect(response.headers.get("Cache-Control")).toBe("no-store");
  });

  it("never caches a verdict", async () => {
    const response = await GET(request({ country: "US" }));
    expect(response.headers.get("Cache-Control")).toBe("no-store");
  });

  it("reports allowed for a known non-EEA visitor", async () => {
    const body = await json(await GET(request({ country: "US" })));
    expect(body.consentRequired).toBe(false);
    expect(body.allowed).toBe(true);
    expect(body.showPrompt).toBe(false);
  });

  it("prompts for an undeterminable region", async () => {
    const body = await json(await GET(request()));
    expect(body.consentRequired).toBe(true);
    expect(body.allowed).toBe(false);
    expect(body.showPrompt).toBe(true);
  });

  it("prompts for a geolocation placeholder code like ZZ", async () => {
    const body = await json(await GET(request({ country: "ZZ" })));
    expect(body.consentRequired).toBe(true);
    expect(body.allowed).toBe(false);
    expect(body.showPrompt).toBe(true);
  });
});

describe("POST /api/consent", () => {
  it("records a grant and sets the consent cookie server-side", async () => {
    const response = await POST(
      request({ country: "DE", body: { decision: "granted" } })
    );
    const body = await json(response);

    expect(response.status).toBe(200);
    expect(body).toMatchObject({
      decision: "granted",
      allowed: true,
      showPrompt: false,
    });
    expect(body.timestamp).toBeGreaterThan(0);

    const setCookie = response.headers.get("set-cookie") || "";
    // Pipe '|' is URL-encoded as '%7C' by Next's cookie parser
    expect(setCookie).toContain(`${CONSENT_COOKIE_NAME}=granted%7C`);
    expect(setCookie).toContain(CONSENT_CMP_VERSION);
    expect(setCookie).toMatch(/SameSite=[Ll]ax/);
    expect(setCookie).toContain("Max-Age=31536000");
  });

  it("records a rejection: cookie set, ads still withheld for EEA", async () => {
    const response = await POST(
      request({ country: "FR", body: { decision: "rejected" } })
    );
    const body = await json(response);

    expect(response.status).toBe(200);
    expect(body).toMatchObject({
      decision: "rejected",
      allowed: false,
      showPrompt: false,
    });
    const setCookie = response.headers.get("set-cookie") || "";
    expect(setCookie).toContain(`${CONSENT_COOKIE_NAME}=rejected%7C`);
  });

  it("rejects an unknown decision with 400 and sets no cookie", async () => {
    const response = await POST(
      request({ country: "FR", body: { decision: "maybe" } })
    );
    expect(response.status).toBe(400);
    expect(response.headers.get("set-cookie")).toBeNull();
  });

  it("rejects a missing decision with 400", async () => {
    const response = await POST(request({ country: "FR", body: {} }));
    expect(response.status).toBe(400);
    expect(response.headers.get("set-cookie")).toBeNull();
  });

  it("rejects a non-JSON body with 400 rather than throwing", async () => {
    const headers = new Headers({
      "cf-ipcountry": "FR",
      "content-type": "application/json",
    });
    const req = new NextRequestCtor("https://gettravelvisa.com/api/consent", {
      method: "POST",
      headers,
      body: "not json",
    });
    const response = await POST(req);
    expect(response.status).toBe(400);
    expect(response.headers.get("set-cookie")).toBeNull();
  });

  it("records a decision even for a non-EEA visitor (harmless, keeps parity)", async () => {
    const response = await POST(
      request({ country: "US", body: { decision: "rejected" } })
    );
    const body = await json(response);
    expect(response.status).toBe(200);
    expect(body.allowed).toBe(true);
    expect(body.consentRequired).toBe(false);
  });
});
