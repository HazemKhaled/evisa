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
  it("excludes /api/mcp from the Clerk matcher and skip helper", async () => {
    const clerkMiddleware = jest.fn(() => {
      return function mockedClerk() {
        return undefined;
      };
    });

    jest.resetModules();
    jest.doMock("@repo/auth/server", () => ({
      clerkMiddleware,
    }));

    const mod = await import("../../../middleware");

    expect(clerkMiddleware).toHaveBeenCalledTimes(1);
    // No session protect callback — matches main; MCP is matcher-excluded.
    expect(clerkMiddleware.mock.calls[0].length).toBe(0);

    expect(mod.shouldSkipSessionProtect("/api/mcp")).toBe(true);
    expect(mod.shouldSkipSessionProtect("/approvals")).toBe(false);

    const matcher = mod.config.matcher as string[];
    expect(matcher.some(p => p.includes("mcp"))).toBe(true);
    expect(matcher.some(p => p.includes("health"))).toBe(true);
  });
});
