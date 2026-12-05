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
  beforeEach(() => {
    jest.clearAllMocks();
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
