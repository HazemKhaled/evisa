/**
 * @jest-environment node
 */
import { shouldSkipSessionProtect } from "../middleware-paths";

describe("shouldSkipSessionProtect", () => {
  it("skips session protect for the MCP route", () => {
    expect(shouldSkipSessionProtect("/api/mcp")).toBe(true);
    expect(shouldSkipSessionProtect("/api/mcp/")).toBe(true);
  });

  it("does not skip session protect for other admin routes", () => {
    expect(shouldSkipSessionProtect("/approvals")).toBe(false);
    expect(shouldSkipSessionProtect("/api/other")).toBe(false);
    expect(shouldSkipSessionProtect("/blog-posts")).toBe(false);
    expect(shouldSkipSessionProtect("/")).toBe(false);
  });
});

describe("middleware MCP vs session protect wiring", () => {
  it("registers a clerkMiddleware handler that skips protect on /api/mcp only", async () => {
    const protect = jest.fn(async () => undefined);
    const clerkMiddleware = jest.fn(
      (
        handler: (
          auth: { protect: typeof protect },
          req: { nextUrl: { pathname: string } }
        ) => Promise<void> | void
      ) => handler
    );

    jest.resetModules();
    jest.doMock("@repo/auth/server", () => ({
      clerkMiddleware,
    }));

    await import("../../../middleware");

    expect(clerkMiddleware).toHaveBeenCalledTimes(1);
    const handler = clerkMiddleware.mock.calls[0][0] as (
      auth: { protect: typeof protect },
      req: { nextUrl: { pathname: string } }
    ) => Promise<void>;

    await handler({ protect }, { nextUrl: { pathname: "/api/mcp" } });
    expect(protect).not.toHaveBeenCalled();

    await handler({ protect }, { nextUrl: { pathname: "/approvals" } });
    expect(protect).toHaveBeenCalledTimes(1);
  });
});
