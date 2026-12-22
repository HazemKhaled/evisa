import { and, eq, getDb, isNull, mcpServiceTokens } from "@repo/database";

/**
 * Long-lived service tokens for the admin MCP endpoint.
 *
 * Additive to the Clerk OAuth path: a request is only treated as a service
 * token when its Authorization header carries the service prefix, so every
 * other request continues to Clerk untouched. Tokens are 32 CSPRNG bytes,
 * shown once at minting, and only their SHA-256 hash is stored.
 */
export const SERVICE_TOKEN_PREFIX = "mt_svc_";
export const SERVICE_TOKEN_BYTES = 32;

/** Hex-encoded SHA-256 of the presented token. Never store the token itself. */
export async function hashServiceToken(token: string): Promise<string> {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(token)
  );
  return Array.from(new Uint8Array(digest))
    .map(byte => byte.toString(16).padStart(2, "0"))
    .join("");
}

/**
 * Length-independent constant-time comparison for two hex digests. Comparing
 * hashes (not the secret) still avoids leaking a usable prefix through timing.
 */
export function constantTimeEqual(left: string, right: string): boolean {
  const length = Math.max(left.length, right.length);
  let diff = left.length ^ right.length;
  for (let index = 0; index < length; index += 1) {
    diff |= (left.charCodeAt(index) || 0) ^ (right.charCodeAt(index) || 0);
  }
  return diff === 0;
}

export interface ServiceTokenIdentity {
  tokenId: string;
  label: string;
  /** Tool names this token may call. Empty means it may call nothing. */
  scopes: string[];
}

/** A stored scopes column is JSON text; anything unexpected allows nothing. */
function parseScopes(value: unknown): string[] {
  if (Array.isArray(value)) {
    return value.filter((scope): scope is string => typeof scope === "string");
  }
  return [];
}

/**
 * Resolve a service token from the request, or `null` when the request is not
 * a service-token request (missing header, no prefix, unknown or revoked row).
 * Never throws on a bad token: the caller falls through to Clerk, which
 * answers 401 with the resource-metadata challenge as before.
 */
export async function verifyServiceToken(
  request: Request
): Promise<ServiceTokenIdentity | null> {
  const header = request.headers.get("authorization") ?? "";
  const match = /^Bearer\s+(\S+)$/i.exec(header);
  if (!match) {
    return null;
  }
  const presented = match[1];
  if (!presented.startsWith(SERVICE_TOKEN_PREFIX)) {
    return null;
  }

  const presentedHash = await hashServiceToken(presented);
  const db = getDb();
  const rows = await db
    .select({
      id: mcpServiceTokens.id,
      label: mcpServiceTokens.label,
      tokenHash: mcpServiceTokens.tokenHash,
      scopes: mcpServiceTokens.scopes,
    })
    .from(mcpServiceTokens)
    .where(
      and(
        eq(mcpServiceTokens.tokenHash, presentedHash),
        isNull(mcpServiceTokens.revokedAt)
      )
    )
    .limit(1);

  const row = rows[0];
  if (!row || !constantTimeEqual(row.tokenHash, presentedHash)) {
    return null;
  }

  await db
    .update(mcpServiceTokens)
    .set({ lastUsedAt: new Date() })
    .where(eq(mcpServiceTokens.id, row.id));

  return { tokenId: row.id, label: row.label, scopes: parseScopes(row.scopes) };
}
