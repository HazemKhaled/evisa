/**
 * @jest-environment node
 */
import {
  isHealthPath,
  isMcpPath,
  isOAuthMetadataPath,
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

describe("middleware MCP vs session protect wiring", () => {
  const prevSecret = process.env.CLERK_SECRET_KEY;

  afterEach(() => {
    process.env.CLERK_SECRET_KEY = prevSecret;
    delete process.env.ADMIN_ALLOW_UNAUTHENTICATED_PREVIEW;
    jest.resetModules();
  });

  it("runs Clerk for /api/mcp but skips protect; health stays matcher-excluded", async () => {
    process.env.CLERK_SECRET_KEY = "sk_test";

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

  it("returns 503 for an admin route with no Clerk secret, on any host", async () => {
    process.env.CLERK_SECRET_KEY = "";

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

  it("still returns 503 on a preview host, even with the old bypass flag set", async () => {
    process.env.CLERK_SECRET_KEY = "";
    // The flag no longer exists; setting it must not reopen the bypass.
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

    expect(response.status).toBe(503);
  });
});
