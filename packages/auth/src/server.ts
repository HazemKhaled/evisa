/**
 * Authentication Package - Server Utilities
 *
 * Clerk authentication utilities for server components and API routes
 * These should only be imported in server components or server actions
 */

import { auth } from "@clerk/nextjs/server";

// Re-export Clerk server utilities
export {
  auth,
  clerkMiddleware,
  createRouteMatcher,
  currentUser,
} from "@clerk/nextjs/server";

/**
 * Requires authentication for admin operations
 * Returns error result if user is not authenticated
 * Can be extended in the future to check specific roles/permissions
 *
 * Usage in server actions:
 * ```
 * const authCheck = await requireAdminAuth();
 * if (!authCheck.success) {
 *   return authCheck;
 * }
 * // Proceed with admin operation
 * ```
 */
export async function requireAdminAuth(): Promise<{
  success: boolean;
  error?: string;
  userId?: string;
}> {
  const { userId } = await auth();

  if (!userId) {
    return {
      success: false,
      error: "Unauthorized: You must be logged in to perform this action",
    };
  }

  return { success: true, userId };
}

/**
 * Requires a Clerk machine-to-machine (M2M) token.
 * Human session tokens are rejected — MCP / machine clients only.
 *
 * Prefer opaque, revocable M2M tokens. Pass the token as
 * `Authorization: Bearer <token>`. Verification uses
 * `CLERK_MACHINE_SECRET_KEY` when set (receiver machine "GTV Admin API").
 */
export async function requireMachineAuth(): Promise<{
  success: boolean;
  error?: string;
  machineId?: string;
}> {
  if (!process.env.CLERK_SECRET_KEY?.trim()) {
    return {
      success: false,
      error: "Unauthorized: Clerk secret key is not configured",
    };
  }

  try {
    const result = await auth({
      acceptsToken: "m2m_token",
    });

    if (!result.isAuthenticated) {
      return {
        success: false,
        error: "Unauthorized: Valid Clerk M2M token required",
      };
    }

    if (result.tokenType !== "m2m_token") {
      return {
        success: false,
        error: "Unauthorized: Valid Clerk M2M token required",
      };
    }

    const machineId =
      "machineId" in result
        ? (result.machineId as string | undefined)
        : undefined;
    if (!machineId) {
      return {
        success: false,
        error: "Unauthorized: Machine identity missing from token",
      };
    }

    const allowlist = (process.env.MCP_ALLOWED_MACHINE_IDS ?? "")
      .split(",")
      .map(id => id.trim())
      .filter(Boolean);

    // Fail closed: any valid Clerk M2M in the instance must not gain MCP access
    // unless explicitly allowlisted (typically the GTV Publisher machine id).
    if (allowlist.length === 0) {
      return {
        success: false,
        error: "Unauthorized: MCP_ALLOWED_MACHINE_IDS is not configured",
      };
    }

    if (!allowlist.includes(machineId)) {
      return {
        success: false,
        error: "Unauthorized: Machine is not allowlisted for MCP access",
      };
    }

    return { success: true, machineId };
  } catch (error) {
    console.error("requireMachineAuth failed", error);
    return {
      success: false,
      error: "Unauthorized: Valid Clerk M2M token required",
    };
  }
}
