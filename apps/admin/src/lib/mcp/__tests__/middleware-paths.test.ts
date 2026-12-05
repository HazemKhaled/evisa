/**
 * @jest-environment node
 */
import { shouldSkipSessionProtect } from "../middleware-paths";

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

describe("middleware MCP vs session protect wiring", () => {
  it("excludes /api/mcp from the Clerk matcher and skips protect on MCP", async () => {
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
});
