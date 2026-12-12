import {
  buildConsentCookie,
  clearConsentCookie,
  CONSENT_CMP_VERSION,
  CONSENT_COOKIE_NAME,
  consentCookieAttributes,
  parseConsentCookie,
  readConsentCookie,
  writeConsentCookie,
} from "../cookie";
import type { ConsentRecord } from "../types";

const record: ConsentRecord = {
  decision: "granted",
  timestamp: 1_735_689_600_000,
  cmpVersion: CONSENT_CMP_VERSION,
};

describe("buildConsentCookie", () => {
  it("encodes decision|timestamp|cmpVersion", () => {
    expect(buildConsentCookie(record)).toBe(
      `granted|1735689600000|${CONSENT_CMP_VERSION}`
    );
  });
});

describe("parseConsentCookie", () => {
  it("round-trips a well-formed record", () => {
    expect(parseConsentCookie(buildConsentCookie(record))).toEqual(record);
  });

  it("parses a rejected decision", () => {
    expect(parseConsentCookie("rejected|42|v1")).toEqual({
      decision: "rejected",
      timestamp: 42,
      cmpVersion: "v1",
    });
  });

  it.each([
    ["null (no cookie)", null],
    ["undefined (no cookie)", undefined],
    ["empty string", ""],
    ["unknown decision", "maybe|42|v1"],
    ["missing fields", "granted"],
    ["non-numeric timestamp", "granted|notanumber|v1"],
    ["zero timestamp", "granted|0|v1"],
    ["negative timestamp", "granted|-1|v1"],
    ["missing cmpVersion", "granted|42"],
    ["garbage", "a|b|c|d|e"],
  ])("returns null (fails safe) for %s", (_, raw) => {
    expect(parseConsentCookie(raw)).toBeNull();
  });
});

describe("document cookie helpers", () => {
  beforeEach(() => {
    document.cookie = `${CONSENT_COOKIE_NAME}=; path=/; max-age=0`;
  });

  it("writes a decision, timestamp and CMP version, then reads it back", () => {
    const written = writeConsentCookie(document, "granted", 1_735_689_600_000);
    expect(written).toEqual(record);
    expect(readConsentCookie(document)).toEqual(record);
  });

  it("stamps Date.now when no timestamp is given", () => {
    const written = writeConsentCookie(document, "rejected");
    expect(written.decision).toBe("rejected");
    expect(written.timestamp).toBeGreaterThan(0);
    expect(readConsentCookie(document)?.timestamp).toBe(written.timestamp);
  });

  it("writes under the expected cookie name", () => {
    writeConsentCookie(document, "granted");
    expect(document.cookie).toContain(`${CONSENT_COOKIE_NAME}=`);
  });

  it("omits the Secure flag on an insecure origin so the cookie is accepted", () => {
    expect(consentCookieAttributes(false)).not.toContain("Secure");
    expect(consentCookieAttributes(false)).toContain("SameSite=lax");
  });

  it("adds the Secure flag on a secure origin", () => {
    expect(consentCookieAttributes(true)).toContain("Secure");
  });

  it("returns null when no consent cookie is present", () => {
    expect(readConsentCookie(document)).toBeNull();
  });

  it("returns null for a tampered cookie value", () => {
    document.cookie = `${CONSENT_COOKIE_NAME}=granted|garbage`;
    expect(readConsentCookie(document)).toBeNull();
  });

  it("clears a recorded decision", () => {
    writeConsentCookie(document, "granted");
    clearConsentCookie(document);
    expect(readConsentCookie(document)).toBeNull();
  });
});
