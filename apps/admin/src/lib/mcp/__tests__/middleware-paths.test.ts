/**
 * @jest-environment node
 */
import {
  isHealthPath,
  isMcpPath,
  isOAuthMetadataPath,
  isPreviewClerkBypassEnabled,
  isProductionAdminHost,
  missingClerkSecretMode,
  shouldSkipSessionProtect,
} from "../middleware-paths";

describe("shouldSkipSessionProtect", () => {
  it("skips session protect for the MCP and health routes", () => {
    expect(shouldSkipSessionProtect("/api/mcp")).toBe(true);
    expect(shouldSkipSessionProtect("/api/mcp/")).toBe(true);
    expect(shouldSkipSessionProtect("/api/health")).toBe(true);
    expect(isMcpPath("/api/mcp")).toBe(true);
    expect(isHealthPath("/api/health")).toBe(true);
  });

  it("skips session protect for the OAuth discovery documents", () => {
    expect(
      shouldSkipSessionProtect("/.well-known/oauth-protected-resource")
    ).toBe(true);
    expect(
      shouldSkipSessionProtect("/.well-known/oauth-authorization-server")
    ).toBe(true);
    expect(isOAuthMetadataPath("/.well-known/oauth-protected-resource")).toBe(
      true
    );
  });

  it("does not skip session protect for other admin routes", () => {
    expect(shouldSkipSessionProtect("/approvals")).toBe(false);
    expect(shouldSkipSessionProtect("/api/other")).toBe(false);
    expect(shouldSkipSessionProtect("/blog-posts")).toBe(false);
    expect(shouldSkipSessionProtect("/")).toBe(false);
  });
});

describe("missing Clerk secret policy", () => {
  it("fails closed when preview bypass flag is unset", () => {
    expect(
      missingClerkSecretMode({
        CLERK_SECRET_KEY: "",
        ADMIN_ALLOW_UNAUTHENTICATED_PREVIEW: undefined,
      })
    ).toBe("fail_closed");
    expect(
      isPreviewClerkBypassEnabled({
        ADMIN_ALLOW_UNAUTHENTICATED_PREVIEW: "",
      })
    ).toBe(false);
  });

  it("allows bypass only when ADMIN_ALLOW_UNAUTHENTICATED_PREVIEW is explicit", () => {
    expect(
      missingClerkSecretMode({
        CLERK_SECRET_KEY: "",
        ADMIN_ALLOW_UNAUTHENTICATED_PREVIEW: "true",
      })
    ).toBe("bypass");
    expect(
      missingClerkSecretMode({
        ADMIN_ALLOW_UNAUTHENTICATED_PREVIEW: "1",
      })
    ).toBe("bypass");
  });
});

describe("missing Clerk secret policy is only for a missing secret", () => {
  it("refuses to answer when CLERK_SECRET_KEY is set", () => {
    expect(() =>
      missingClerkSecretMode({ CLERK_SECRET_KEY: "sk_test_present" } as never)
    ).toThrow(/while CLERK_SECRET_KEY is set/);
  });
});

describe("production host never bypasses Clerk", () => {
  const bypassEnv = {
    CLERK_SECRET_KEY: "",
    ADMIN_ALLOW_UNAUTHENTICATED_PREVIEW: "true",
  };

  it("fails closed on the production admin host even with the preview flag", () => {
    expect(missingClerkSecretMode(bypassEnv, "admin.gettravelvisa.com")).toBe(
      "fail_closed"
    );
    expect(
      missingClerkSecretMode(bypassEnv, "ADMIN.gettravelvisa.com:443")
    ).toBe("fail_closed");
  });

  it("keeps the bypass for preview hosts and for an unknown host", () => {
    expect(
      missingClerkSecretMode(
        bypassEnv,
        "gtv-admin-preview-1a2b.example.workers.dev"
      )
    ).toBe("bypass");
    expect(missingClerkSecretMode(bypassEnv, "")).toBe("bypass");
    expect(missingClerkSecretMode(bypassEnv)).toBe("bypass");
  });

  it("detects the production admin host", () => {
    expect(isProductionAdminHost("admin.gettravelvisa.com")).toBe(true);
    expect(isProductionAdminHost("admin.gettravelvisa.com:443")).toBe(true);
    expect(isProductionAdminHost("gettravelvisa.com")).toBe(false);
    expect(isProductionAdminHost(undefined)).toBe(false);
  });
});

describe("middleware MCP vs session protect wiring", () => {
  const prevSecret = process.env.CLERK_SECRET_KEY;
  const prevFlag = process.env.ADMIN_ALLOW_UNAUTHENTICATED_PREVIEW;

  afterEach(() => {
    process.env.CLERK_SECRET_KEY = prevSecret;
    process.env.ADMIN_ALLOW_UNAUTHENTICATED_PREVIEW = prevFlag;
    jest.resetModules();
  });

  it("runs Clerk for /api/mcp but skips protect; health stays matcher-excluded", async () => {
    process.env.CLERK_SECRET_KEY = "sk_test";
    process.env.ADMIN_ALLOW_UNAUTHENTICATED_PREVIEW = "";

    const protect = jest.fn(async () => undefined);
    const clerkMiddleware = jest.fn(
      (
        _handler?: (
          auth: { protect: typeof protect },
          req: { nextUrl: { pathname: string } }
        ) => Promise<void> | void
      ) => {
        return function mockedClerk() {
          return undefined;
        };
      }
    );

    jest.resetModules();
    jest.doMock("@repo/auth/server", () => ({
      clerkMiddleware,
      createRouteMatcher: () => () => false,
    }));

    const mod = await import("../../../middleware");

    expect(clerkMiddleware).toHaveBeenCalledTimes(1);
    const handler = clerkMiddleware.mock.calls[0][0] as (
      auth: { protect: typeof protect },
      req: { nextUrl: { pathname: string } }
    ) => Promise<void>;

    await handler({ protect }, { nextUrl: { pathname: "/api/mcp" } });
    expect(protect).not.toHaveBeenCalled();

    await handler(
      { protect },
      { nextUrl: { pathname: "/.well-known/oauth-protected-resource" } }
    );
    expect(protect).not.toHaveBeenCalled();

    await handler({ protect }, { nextUrl: { pathname: "/approvals" } });
    expect(protect).toHaveBeenCalledTimes(1);

    expect(mod.shouldSkipSessionProtect("/api/mcp")).toBe(true);
    expect(mod.shouldSkipSessionProtect("/approvals")).toBe(false);

    const matcher = mod.config.matcher as string[];
    // MCP must be included so Clerk can verify OAuth tokens
    expect(matcher.every(p => !p.includes("mcp"))).toBe(true);
    expect(matcher.some(p => p.includes("health"))).toBe(true);

    // With secret present, MCP is handled by clerkHandler (not early next-only).
    const mcpResponse = mod.default(
      { nextUrl: { pathname: "/api/mcp" } } as never,
      undefined
    );
    expect(mcpResponse).toBeUndefined();
  });

  it("returns next for MCP when Clerk secret is missing (route returns 401)", async () => {
    process.env.CLERK_SECRET_KEY = "";
    process.env.ADMIN_ALLOW_UNAUTHENTICATED_PREVIEW = "";

    jest.resetModules();
    jest.doMock("@repo/auth/server", () => ({
      clerkMiddleware: jest.fn(() => () => undefined),
      createRouteMatcher: () => () => false,
    }));

    const mod = await import("../../../middleware");
    const response = mod.default(
      { nextUrl: { pathname: "/api/mcp" } } as never,
      undefined
    ) as Response;

    // NextResponse.next() is not a plain Response with 401 — route handles auth.
    expect(response).toBeDefined();
    expect((response as { status?: number }).status).not.toBe(503);
  });

  it("returns next for a preview host when the bypass flag is set", async () => {
    process.env.CLERK_SECRET_KEY = "";
    process.env.ADMIN_ALLOW_UNAUTHENTICATED_PREVIEW = "true";

    jest.resetModules();
    jest.doMock("@repo/auth/server", () => ({
      clerkMiddleware: jest.fn(() => () => undefined),
      createRouteMatcher: () => () => false,
    }));

    const mod = await import("../../../middleware");
    const response = mod.default(
      {
        nextUrl: {
          pathname: "/approvals",
          hostname: "gtv-admin-preview-1a2b.example.workers.dev",
        },
      } as never,
      undefined
    ) as Response;

    expect((response as { status?: number }).status).not.toBe(503);
  });

  it("returns 503 when Clerk secret is missing outside preview bypass", async () => {
    process.env.CLERK_SECRET_KEY = "";
    process.env.ADMIN_ALLOW_UNAUTHENTICATED_PREVIEW = "";

    jest.resetModules();
    jest.doMock("@repo/auth/server", () => ({
      clerkMiddleware: jest.fn(() => () => undefined),
      createRouteMatcher: () => () => false,
    }));

    const mod = await import("../../../middleware");
    const response = mod.default(
      { nextUrl: { pathname: "/approvals" } } as never,
      undefined
    ) as Response;

    expect(response).toBeInstanceOf(Response);
    expect(response.status).toBe(503);
  });
});
