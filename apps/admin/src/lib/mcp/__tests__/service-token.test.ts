/**
 * @jest-environment node
 */
import {
  constantTimeEqual,
  hashServiceToken,
  SERVICE_TOKEN_PREFIX,
  verifyServiceToken,
} from "../service-token";

const rows: {
  id: string;
  label: string;
  tokenHash: string;
  scopes?: unknown;
  revokedAt: Date | null;
}[] = [];

const selectChain = {
  from: () => selectChain,
  where: () => selectChain,
  limit: () => Promise.resolve(rows.filter(row => row.revokedAt === null)),
};

const updateChain = {
  set: () => updateChain,
  where: () => Promise.resolve(),
};

jest.mock("@repo/database", () => ({
  getDb: () => ({
    select: () => selectChain,
    update: () => updateChain,
  }),
  mcpServiceTokens: {
    id: "id",
    label: "label",
    tokenHash: "token_hash",
    revokedAt: "revoked_at",
    lastUsedAt: "last_used_at",
  },
  // The operators come from the package's re-export, which is where the app
  // imports them from; mocking them here keeps the query chain inspectable.
  and: (...parts: unknown[]) => parts,
  eq: (column: unknown, value: unknown) => [column, value],
  isNull: (column: unknown) => [column, null],
}));

function requestWith(token?: string): Request {
  return new Request("https://admin.gettravelvisa.com/api/mcp", {
    method: "POST",
    headers: token ? { authorization: `Bearer ${token}` } : {},
  });
}

describe("service tokens", () => {
  beforeEach(() => {
    rows.length = 0;
  });

  it("accepts a valid token", async () => {
    const token = `${SERVICE_TOKEN_PREFIX}valid`;
    rows.push({
      id: "token-1",
      label: "publisher-agent",
      tokenHash: await hashServiceToken(token),
      revokedAt: null,
    });

    await expect(verifyServiceToken(requestWith(token))).resolves.toEqual({
      tokenId: "token-1",
      label: "publisher-agent",
      scopes: [],
    });
  });

  it("rejects a revoked token", async () => {
    const token = `${SERVICE_TOKEN_PREFIX}revoked`;
    rows.push({
      id: "token-2",
      label: "publisher-agent",
      tokenHash: await hashServiceToken(token),
      scopes: ["list_countries"],
      revokedAt: new Date(),
    });

    await expect(verifyServiceToken(requestWith(token))).resolves.toBeNull();
  });

  it("rejects a wrong token", async () => {
    const token = `${SERVICE_TOKEN_PREFIX}right`;
    rows.push({
      id: "token-3",
      label: "publisher-agent",
      tokenHash: await hashServiceToken(token),
      revokedAt: null,
    });

    await expect(
      verifyServiceToken(requestWith(`${SERVICE_TOKEN_PREFIX}wrong`))
    ).resolves.toBeNull();
  });

  it("leaves a request without a token to the Clerk path", async () => {
    await expect(verifyServiceToken(requestWith())).resolves.toBeNull();
  });

  it("leaves a Clerk-shaped bearer to the Clerk path", async () => {
    await expect(
      verifyServiceToken(requestWith("clerk_access_token_value"))
    ).resolves.toBeNull();
  });

  it("returns the token's scopes", async () => {
    const token = `${SERVICE_TOKEN_PREFIX}scoped`;
    rows.push({
      id: "token-5",
      label: "publisher-agent",
      tokenHash: await hashServiceToken(token),
      scopes: ["list_countries", "revalidate_public_paths"],
      revokedAt: null,
    });

    await expect(verifyServiceToken(requestWith(token))).resolves.toEqual({
      tokenId: "token-5",
      label: "publisher-agent",
      scopes: ["list_countries", "revalidate_public_paths"],
    });
  });

  it("allows nothing when a token has no scopes", async () => {
    const token = `${SERVICE_TOKEN_PREFIX}unscoped`;
    rows.push({
      id: "token-6",
      label: "publisher-agent",
      tokenHash: await hashServiceToken(token),
      scopes: undefined,
      revokedAt: null,
    });

    await expect(verifyServiceToken(requestWith(token))).resolves.toEqual({
      tokenId: "token-6",
      label: "publisher-agent",
      scopes: [],
    });
  });

  it("drops scope entries that are not strings", async () => {
    const token = `${SERVICE_TOKEN_PREFIX}odd-scopes`;
    rows.push({
      id: "token-7",
      label: "publisher-agent",
      tokenHash: await hashServiceToken(token),
      scopes: ["list_countries", 7, null, { tool: "x" }],
      revokedAt: null,
    });

    await expect(verifyServiceToken(requestWith(token))).resolves.toEqual({
      tokenId: "token-7",
      label: "publisher-agent",
      scopes: ["list_countries"],
    });
  });

  it("compares digests in constant time", () => {
    expect(constantTimeEqual("abcd", "abcd")).toBe(true);
    expect(constantTimeEqual("abcd", "abce")).toBe(false);
    expect(constantTimeEqual("abcd", "abcde")).toBe(false);
  });

  it("never returns the token from a verification result", async () => {
    const token = `${SERVICE_TOKEN_PREFIX}leak-check`;
    rows.push({
      id: "token-4",
      label: "publisher-agent",
      tokenHash: await hashServiceToken(token),
      revokedAt: null,
    });

    const result = await verifyServiceToken(requestWith(token));
    expect(JSON.stringify(result)).not.toContain(token);
    expect(JSON.stringify(result)).not.toContain(await hashServiceToken(token));
  });
});
