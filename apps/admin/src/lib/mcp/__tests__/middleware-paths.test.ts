/**
 * @jest-environment node
 */
import {
  isPreviewClerkBypassEnabled,
  missingClerkSecretMode,
  shouldSkipSessionProtect,
} from "../middleware-paths";

describe("shouldSkipSessionProtect", () => {
  it("skips session protect for the MCP and health routes", () => {
    expect(shouldSkipSessionProtect("/api/mcp")).toBe(true);
    expect(shouldSkipSessionProtect("/api/mcp/")).toBe(true);
    expect(shouldSkipSessionProtect("/api/health")).toBe(true);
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

describe("middleware MCP vs session protect wiring", () => {
  const prevSecret = process.env.CLERK_SECRET_KEY;
  const prevFlag = process.env.ADMIN_ALLOW_UNAUTHENTICATED_PREVIEW;

  afterEach(() => {
    process.env.CLERK_SECRET_KEY = prevSecret;
    process.env.ADMIN_ALLOW_UNAUTHENTICATED_PREVIEW = prevFlag;
    jest.resetModules();
  });

  it("excludes /api/mcp from the Clerk matcher and skips protect on MCP", async () => {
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

    await handler({ protect }, { nextUrl: { pathname: "/approvals" } });
    expect(protect).toHaveBeenCalledTimes(1);

    expect(mod.shouldSkipSessionProtect("/api/mcp")).toBe(true);
    expect(mod.shouldSkipSessionProtect("/approvals")).toBe(false);

    const matcher = mod.config.matcher as string[];
    expect(matcher.some(p => p.includes("mcp"))).toBe(true);
    expect(matcher.some(p => p.includes("health"))).toBe(true);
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
