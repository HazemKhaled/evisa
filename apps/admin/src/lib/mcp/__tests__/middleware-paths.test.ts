/**
 * @jest-environment node
 */
import {
  isHealthPath,
  isMcpPath,
  isOAuthMetadataPath,
} from "../middleware-paths";

describe("path helpers", () => {
  it("recognises the MCP and health routes", () => {
    expect(isMcpPath("/api/mcp")).toBe(true);
    expect(isMcpPath("/api/mcp/")).toBe(true);
    expect(isMcpPath("/api/other")).toBe(false);
    expect(isHealthPath("/api/health")).toBe(true);
    expect(isHealthPath("/api/health/live")).toBe(true);
  });

  it("recognises the OAuth discovery documents", () => {
    expect(isOAuthMetadataPath("/.well-known/oauth-protected-resource")).toBe(
      true
    );
    expect(isOAuthMetadataPath("/.well-known/oauth-authorization-server")).toBe(
      true
    );
    expect(isOAuthMetadataPath("/.well-known/other")).toBe(false);
  });
});

describe("headless middleware wiring", () => {
  const prevSecret = process.env.CLERK_SECRET_KEY;

  afterEach(() => {
    process.env.CLERK_SECRET_KEY = prevSecret;
    delete process.env.ADMIN_ALLOW_UNAUTHENTICATED_PREVIEW;
    jest.resetModules();
  });

  function mockAuth() {
    const protect = jest.fn(async () => undefined);
    const clerkMiddleware = jest.fn(
      (_handler?: (...args: never[]) => unknown) =>
        function mockedClerk() {
          return undefined;
        }
    );

    jest.resetModules();
    jest.doMock("@repo/auth/server", () => ({
      clerkMiddleware,
      createRouteMatcher: () => () => false,
    }));

    return { protect, clerkMiddleware };
  }

  it("runs Clerk for the MCP endpoint and never protects a session", async () => {
    process.env.CLERK_SECRET_KEY = "sk_test";
    const { protect, clerkMiddleware } = mockAuth();

    const mod = await import("../../../middleware");

    expect(clerkMiddleware).toHaveBeenCalledTimes(1);
    const handler = clerkMiddleware.mock.calls[0][0] as (
      auth: { protect: typeof protect },
      req: { nextUrl: { pathname: string } }
    ) => Promise<void> | void;

    // Nothing in the app has a session any more, whatever the path.
    await handler({ protect }, { nextUrl: { pathname: "/api/mcp" } });
    await handler({ protect }, { nextUrl: { pathname: "/" } });
    expect(protect).not.toHaveBeenCalled();

    const matcher = mod.config.matcher as string[];
    // MCP must be included so Clerk can verify OAuth tokens
    expect(matcher.every(p => !p.includes("mcp"))).toBe(true);
    expect(matcher.some(p => p.includes("health"))).toBe(true);

    // With secret present, MCP is handled by clerkHandler.
    const mcpResponse = mod.default(
      { nextUrl: { pathname: "/api/mcp" } } as never,
      undefined
    );
    expect(mcpResponse).toBeUndefined();
  });

  it("answers 404 for a former admin page instead of redirecting to sign-in", async () => {
    process.env.CLERK_SECRET_KEY = "sk_test";
    mockAuth();

    const mod = await import("../../../middleware");

    for (const pathname of ["/", "/countries", "/blog-posts", "/robots.txt"]) {
      const response = mod.default(
        { nextUrl: { pathname } } as never,
        undefined
      ) as Response;

      expect(response).toBeInstanceOf(Response);
      expect(response.status).toBe(404);
    }
  });

  it("keeps health outside Clerk", async () => {
    process.env.CLERK_SECRET_KEY = "sk_test";
    const { clerkMiddleware } = mockAuth();

    const mod = await import("../../../middleware");
    // `clerkMiddleware()` is called once when the module loads; a health probe
    // must not hand the request to it.
    const callsAtImport = clerkMiddleware.mock.calls.length;

    const response = mod.default(
      { nextUrl: { pathname: "/api/health" } } as never,
      undefined
    );

    expect(clerkMiddleware.mock.calls.length).toBe(callsAtImport);
    expect((response as { status?: number }).status).not.toBe(404);
  });

  it("returns next for MCP when Clerk secret is missing (route returns 401)", async () => {
    process.env.CLERK_SECRET_KEY = "";
    mockAuth();

    const mod = await import("../../../middleware");
    const response = mod.default(
      { nextUrl: { pathname: "/api/mcp" } } as never,
      undefined
    ) as Response;

    // NextResponse.next() is not a plain Response with 401 — route handles auth.
    expect(response).toBeDefined();
    expect((response as { status?: number }).status).not.toBe(503);
  });

  it("returns 503 for the discovery documents when Clerk is not configured", async () => {
    process.env.CLERK_SECRET_KEY = "";
    mockAuth();

    const mod = await import("../../../middleware");
    const response = mod.default(
      {
        nextUrl: { pathname: "/.well-known/oauth-protected-resource" },
      } as never,
      undefined
    ) as Response;

    expect(response).toBeInstanceOf(Response);
    expect(response.status).toBe(503);
  });

  it("still answers 404 on a preview host, even with the old bypass flag set", async () => {
    process.env.CLERK_SECRET_KEY = "";
    process.env.ADMIN_ALLOW_UNAUTHENTICATED_PREVIEW = "true";
    mockAuth();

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

    expect(response.status).toBe(404);
  });
});
