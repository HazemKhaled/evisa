import { type NextRequest, NextResponse } from "next/server";

import {
  buildConsentCookie,
  CONSENT_CMP_VERSION,
  CONSENT_COOKIE_MAX_AGE_SECONDS,
  CONSENT_COOKIE_NAME,
  CONSENT_COOKIE_SAME_SITE,
} from "@/lib/consent/cookie";
import { consentAllows, isConsentRequiredForCountry } from "@/lib/consent/gate";
import {
  parseConsentDecision,
  readCountryFromHeaders,
  resolveConsentFromRequest,
} from "@/lib/consent/resolve";

/**
 * Consent decisions are per-visitor and depend on the request's region header,
 * so nothing here may be cached by a shared CDN.
 */
const NO_STORE: ResponseInit = { headers: { "Cache-Control": "no-store" } };

/**
 * GET /api/consent
 *
 * The visitor's current consent verdict. The page shell stays statically
 * generated; the client-side consent gate calls this on load to learn whether
 * the region requires consent and whether the visitor has already decided.
 */
export function GET(request: NextRequest): NextResponse {
  return NextResponse.json(resolveConsentFromRequest(request), NO_STORE);
}

/**
 * POST /api/consent
 *
 * Records the visitor's decision server-side so it is readable on the next
 * request: the response carries the first-party cookie holding the decision,
 * the moment it was made, and the CMP version that produced it.
 *
 * The cookie is written for every accepted decision, including rejections and
 * non-EEA visitors — a recorded choice must survive the reload that follows it.
 */
export async function POST(request: NextRequest): Promise<NextResponse> {
  const payload = (await request.json().catch(() => null)) as unknown;
  const decision = parseConsentDecision(
    typeof payload === "object" && payload !== null
      ? (payload as { decision?: unknown }).decision
      : undefined
  );

  if (!decision) {
    return NextResponse.json(
      { error: "A valid 'decision' of 'granted' or 'rejected' is required." },
      { status: 400, ...NO_STORE }
    );
  }

  const timestamp = Date.now();
  const cmpVersion = CONSENT_CMP_VERSION;

  // Region still comes from the request; the decision is the one just made, so
  // the response describes the visitor's state going forward rather than before.
  const consentRequired = isConsentRequiredForCountry(
    readCountryFromHeaders(request.headers)
  );
  const allowed = consentAllows(consentRequired, {
    decision,
    timestamp,
    cmpVersion,
  });

  const response = NextResponse.json(
    {
      consentRequired,
      decision,
      allowed,
      showPrompt: false,
      timestamp,
      cmpVersion,
      cookieName: CONSENT_COOKIE_NAME,
    },
    { headers: { "Cache-Control": "no-store" } }
  );

  response.cookies.set(
    CONSENT_COOKIE_NAME,
    buildConsentCookie({ decision, timestamp, cmpVersion }),
    {
      path: "/",
      maxAge: CONSENT_COOKIE_MAX_AGE_SECONDS,
      sameSite: CONSENT_COOKIE_SAME_SITE,
      secure: isSecureRequest(request),
      httpOnly: false,
    }
  );

  return response;
}

/**
 * The consent cookie is readable by the in-page consent gate, so it cannot be
 * HttpOnly. `Secure` follows the request protocol — matching how the client
 * write behaves — so it is never silently dropped.
 */
function isSecureRequest(request: NextRequest): boolean {
  if (request.nextUrl.protocol === "https:") {
    return true;
  }
  const forwardedProto = request.headers
    .get("x-forwarded-proto")
    ?.split(",")[0]
    ?.trim();
  return forwardedProto === "https";
}
