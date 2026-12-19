/**
 * Error handling utilities for admin server actions
 *
 * Provides consistent error handling and response formatting
 * across all admin CRUD operations.
 */

export interface ActionResult<T = void> {
  success: boolean;
  data?: T;
  error?: string;
}

/**
 * Standardized error handler for server actions
 * @param error - The caught error object
 * @param fallbackMessage - Default error message if error doesn't have a message
 * @returns Formatted ActionResult with error details
 */
export function handleActionError(
  error: unknown,
  fallbackMessage: string
): ActionResult {
  // The full error goes to the Worker log; the caller gets a message that
  // carries no database internals, table or column names, or SQL text. Server
  // action results are serialized back to the browser.
  console.error(fallbackMessage, error);

  if (error instanceof Error) {
    const detail = error.message.toLowerCase();

    // Handle known database constraint errors
    if (
      detail.includes("duplicate key") ||
      detail.includes("unique constraint")
    ) {
      return {
        success: false,
        error: "A record with these values already exists",
      };
    }

    if (detail.includes("foreign key constraint")) {
      return {
        success: false,
        error: "Cannot perform this operation due to existing relationships",
      };
    }
  }

  return {
    success: false,
    error: fallbackMessage,
  };
}

/**
 * Type guard to check if a result is an error
 */
export function isActionError<T>(
  result: ActionResult<T>
): result is ActionResult<T> & { success: false; error: string } {
  return !result.success && result.error !== undefined;
}
