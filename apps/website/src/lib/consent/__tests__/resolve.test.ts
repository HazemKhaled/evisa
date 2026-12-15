/**
 * @jest-environment node
 */
import { type NextRequest, NextRequest as NextRequestCtor } from "next/server";

import { CONSENT_CMP_VERSION, CONSENT_COOKIE_NAME } from "../cookie";
import {
  parseConsentDecision,
  readCountryFromHeaders,
  REGION_HEADERS,
  resolveConsent,
  resolveConsentFromRequest,
} from "../resolve";

const grantedCookie = `${CONSENT_COOKIE_NAME}=granted|1735689600000|${CONSENT_CMP_VERSION}`;
const rejectedCookie = `${CONSENT_COOKIE_NAME}=rejected|1735689600000|${CONSENT_CMP_VERSION}`;

function request(
  init: { country?: string; cookie?: string } = {}
): NextRequest {
  const headers = new Headers();
  if (init.country) {
    headers.set("cf-ipcountry", init.country);
  }
  if (init.cookie) {
    headers.set("cookie", init.cookie);
  }
  return new NextRequestCtor("https://gettravelvisa.com/en", { headers });
}

describe("readCountryFromHeaders", () => {
  it("reads the Cloudflare edge country", () => {
    expect(readCountryFromHeaders(request({ country: "DE" }).headers)).toBe(
      "DE"
    );
  });

  it("falls back to the Vercel country header", () => {
    const headers = new Headers({ "x-vercel-ip-country": "FR" });
    expect(readCountryFromHeaders(headers)).toBe("FR");
  });

  it("prefers the Cloudflare header when both are present", () => {
    const headers = new Headers({
      "cf-ipcountry": "DE",
      "x-vercel-ip-country": "FR",
    });
    expect(readCountryFromHeaders(headers)).toBe("DE");
  });

  it("returns undefined when no region signal is present", () => {
    expect(readCountryFromHeaders(request().headers)).toBeUndefined();
  });

  it("exposes the header precedence it uses", () => {
    expect(REGION_HEADERS).toEqual(["cf-ipcountry", "x-vercel-ip-country"]);
  });
});

describe("resolveConsent", () => {
  it("prompts and withholds ads for an EEA visitor with no decision", () => {
    const verdict = resolveConsent({ country: "FR", cookieValue: null });
    expect(verdict.consentRequired).toBe(true);
    expect(verdict.allowed).toBe(false);
    expect(verdict.showPrompt).toBe(true);
    expect(verdict.decision).toBeNull();
    expect(verdict.timestamp).toBeNull();
  });

  it("allows ads and suppresses the prompt for an EEA visitor who granted", () => {
    const verdict = resolveConsent({
      country: "DE",
      cookieValue: "granted|1735689600000|gtv-cmp-v1",
    });
    expect(verdict.allowed).toBe(true);
    expect(verdict.showPrompt).toBe(false);
    expect(verdict.decision).toBe("granted");
    expect(verdict.timestamp).toBe(1735689600000);
  });

  it("withholds ads and does not re-prompt for an EEA visitor who rejected", () => {
    const verdict = resolveConsent({
      country: "GB",
      cookieValue: "rejected|1735689600000|gtv-cmp-v1",
    });
    expect(verdict.allowed).toBe(false);
    expect(verdict.showPrompt).toBe(false);
    expect(verdict.decision).toBe("rejected");
  });

  it("serves ads without a prompt for a known non-EEA visitor", () => {
    const verdict = resolveConsent({ country: "US", cookieValue: null });
    expect(verdict.consentRequired).toBe(false);
    expect(verdict.allowed).toBe(true);
    expect(verdict.showPrompt).toBe(false);
  });

  it("fails safe: an undeterminable region is consent-required", () => {
    for (const country of [null, undefined, "", "ZZ"] as const) {
      const verdict = resolveConsent({ country, cookieValue: null });
      expect(verdict.consentRequired).toBe(true);
      expect(verdict.allowed).toBe(false);
      expect(verdict.showPrompt).toBe(true);
    }
  });

  it("treats a malformed consent cookie as no decision", () => {
    const verdict = resolveConsent({ country: "FR", cookieValue: "granted" });
    expect(verdict.allowed).toBe(false);
    expect(verdict.showPrompt).toBe(true);
    expect(verdict.decision).toBeNull();
  });

  it("reports the cookie name and CMP version clients must use", () => {
    const verdict = resolveConsent({ country: "FR", cookieValue: null });
    expect(verdict.cookieName).toBe(CONSENT_COOKIE_NAME);
    expect(verdict.cmpVersion).toBe(CONSENT_CMP_VERSION);
  });
});

describe("resolveConsentFromRequest", () => {
  it("reads region and decision off the request", () => {
    const verdict = resolveConsentFromRequest(
      request({ country: "DE", cookie: grantedCookie })
    );
    expect(verdict.consentRequired).toBe(true);
    expect(verdict.decision).toBe("granted");
    expect(verdict.allowed).toBe(true);
  });

  it("prompts when the request carries no region header", () => {
    const verdict = resolveConsentFromRequest(request());
    expect(verdict.consentRequired).toBe(true);
    expect(verdict.showPrompt).toBe(true);
    expect(verdict.allowed).toBe(false);
  });

  it("keeps a non-EEA visitor out of the prompt path", () => {
    const verdict = resolveConsentFromRequest(
      request({ country: "AE", cookie: rejectedCookie })
    );
    expect(verdict.allowed).toBe(true);
    expect(verdict.showPrompt).toBe(false);
  });
});

describe("parseConsentDecision", () => {
  it("accepts the two valid decisions", () => {
    expect(parseConsentDecision("granted")).toBe("granted");
    expect(parseConsentDecision("rejected")).toBe("rejected");
  });

  it.each([undefined, null, "", "maybe", "GRANTED", 1, {}, []])(
    "rejects %p",
    value => {
      expect(parseConsentDecision(value)).toBeNull();
    }
  );
});
