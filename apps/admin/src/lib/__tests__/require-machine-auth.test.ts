/**
 * @jest-environment node
 */
import { requireAdminAuth, requireMachineAuth } from "@repo/auth/server";

const auth = jest.fn();

jest.mock("@clerk/nextjs/server", () => ({
  auth: (...args: unknown[]) => auth(...args),
  clerkMiddleware: jest.fn(),
  currentUser: jest.fn(),
}));

describe("requireMachineAuth", () => {
  const originalSecret = process.env.CLERK_SECRET_KEY;

  beforeEach(() => {
    jest.clearAllMocks();
    process.env.CLERK_SECRET_KEY = "sk_test_for_unit_tests";
    process.env.MCP_ALLOWED_MACHINE_IDS = "mch_abc,mch_publisher";
  });

  afterEach(() => {
    process.env.CLERK_SECRET_KEY = originalSecret;
  });

  it("rejects when Clerk secret is missing", async () => {
    process.env.CLERK_SECRET_KEY = "";
    await expect(requireMachineAuth()).resolves.toMatchObject({
      success: false,
    });
    expect(auth).not.toHaveBeenCalled();
  });

  it("rejects when MCP_ALLOWED_MACHINE_IDS is unset", async () => {
    process.env.MCP_ALLOWED_MACHINE_IDS = "";
    auth.mockResolvedValue({
      isAuthenticated: true,
      tokenType: "m2m_token",
      machineId: "mch_abc",
      subject: "mch_abc",
    });
    await expect(requireMachineAuth()).resolves.toMatchObject({
      success: false,
    });
  });

  it("rejects when unauthenticated", async () => {
    auth.mockResolvedValue({
      isAuthenticated: false,
      tokenType: "m2m_token",
    });

    const result = await requireMachineAuth();
    expect(result.success).toBe(false);
    expect(auth).toHaveBeenCalledWith({ acceptsToken: "m2m_token" });
  });

  it("rejects session tokens", async () => {
    auth.mockResolvedValue({
      isAuthenticated: true,
      tokenType: "session_token",
      userId: "user_1",
    });

    const result = await requireMachineAuth();
    expect(result.success).toBe(false);
  });

  it("accepts m2m tokens and returns machineId", async () => {
    auth.mockResolvedValue({
      isAuthenticated: true,
      tokenType: "m2m_token",
      machineId: "mch_abc",
      subject: "mch_abc",
    });

    const result = await requireMachineAuth();
    expect(result).toEqual({ success: true, machineId: "mch_abc" });
  });

  it("rejects machines outside MCP_ALLOWED_MACHINE_IDS when set", async () => {
    const prev = process.env.MCP_ALLOWED_MACHINE_IDS;
    process.env.MCP_ALLOWED_MACHINE_IDS = "mch_publisher";
    auth.mockResolvedValue({
      isAuthenticated: true,
      tokenType: "m2m_token",
      machineId: "mch_other",
      subject: "mch_other",
    });

    await expect(requireMachineAuth()).resolves.toMatchObject({
      success: false,
    });

    auth.mockResolvedValue({
      isAuthenticated: true,
      tokenType: "m2m_token",
      machineId: "mch_publisher",
      subject: "mch_publisher",
    });
    await expect(requireMachineAuth()).resolves.toEqual({
      success: true,
      machineId: "mch_publisher",
    });

    process.env.MCP_ALLOWED_MACHINE_IDS = prev;
  });
});

describe("requireAdminAuth", () => {
  it("still requires a human userId", async () => {
    auth.mockResolvedValue({ userId: null });
    await expect(requireAdminAuth()).resolves.toMatchObject({
      success: false,
    });

    auth.mockResolvedValue({ userId: "user_1" });
    await expect(requireAdminAuth()).resolves.toEqual({
      success: true,
      userId: "user_1",
    });
  });
});
