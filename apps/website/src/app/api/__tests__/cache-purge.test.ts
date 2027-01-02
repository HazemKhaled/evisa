/**
 * @jest-environment node
 */
import { getCloudflareContext } from "@opennextjs/cloudflare";
import { NextRequest } from "next/server";

import { POST } from "../cache/purge/route";

const mockGetCloudflareContext = getCloudflareContext as unknown as jest.Mock;

const AUTHORIZED = { authorization: "Bearer test-purge-secret" };

function purgeRequest(
  body: unknown,
  headers: Record<string, string> = {}
): NextRequest {
  return new NextRequest("https://gettravelvisa.com/api/cache/purge", {
    method: "POST",
    headers: { "content-type": "application/json", ...headers },
    body: JSON.stringify(body),
  });
}

describe("POST /api/cache/purge", () => {
  const deleteMock = jest.fn();
  const originalSecret = process.env.CACHE_PURGE_SECRET;

  beforeEach(() => {
    deleteMock.mockReset();
    deleteMock.mockResolvedValue(undefined);
    mockGetCloudflareContext.mockReturnValue({
      env: { NEXT_INC_CACHE_R2_BUCKET: { delete: deleteMock } },
    });
  });

  afterEach(() => {
    if (originalSecret === undefined) {
      delete process.env.CACHE_PURGE_SECRET;
    } else {
      process.env.CACHE_PURGE_SECRET = originalSecret;
    }
  });

  it("fails closed when no secret is configured", async () => {
    delete process.env.CACHE_PURGE_SECRET;

    const response = await POST(purgeRequest({ paths: ["/en"] }));

    expect(response.status).toBe(503);
    expect(deleteMock).not.toHaveBeenCalled();
  });

  it("rejects a request with no bearer token", async () => {
    process.env.CACHE_PURGE_SECRET = "test-purge-secret";

    const response = await POST(purgeRequest({ paths: ["/en"] }));

    expect(response.status).toBe(401);
    expect(deleteMock).not.toHaveBeenCalled();
  });

  it("rejects the old committed default secret", async () => {
    process.env.CACHE_PURGE_SECRET = "test-purge-secret";

    const response = await POST(
      purgeRequest(
        { paths: ["/en"] },
        { authorization: "Bearer dev-secret-change-in-production" }
      )
    );

    expect(response.status).toBe(401);
    expect(deleteMock).not.toHaveBeenCalled();
  });

  it("deletes the incremental cache entry for an authorized request", async () => {
    process.env.CACHE_PURGE_SECRET = "test-purge-secret";

    const response = await POST(
      purgeRequest({ paths: ["/en/blog/some-post"] }, AUTHORIZED)
    );
    const body = (await response.json()) as {
      success: boolean;
      results: Record<string, Record<string, boolean>>;
    };

    expect(response.status).toBe(200);
    expect(body.success).toBe(true);
    expect(deleteMock).toHaveBeenCalledTimes(1);

    const deletedKeys = deleteMock.mock.calls.map(call => call[0] as string);
    expect(deletedKeys.some(key => key.startsWith("incremental-cache/"))).toBe(
      true
    );
    // OpenNext stores full-route and not-found entries under `.cache`, not `.page`.
    expect(deletedKeys.some(key => key.endsWith(".cache"))).toBe(true);
  });

  it("refuses a cache type outside the allowlist", async () => {
    process.env.CACHE_PURGE_SECRET = "test-purge-secret";

    const response = await POST(
      purgeRequest(
        { paths: ["/en"], cacheTypes: ["page/../../other-object"] },
        AUTHORIZED
      )
    );

    expect(response.status).toBe(400);
    expect(deleteMock).not.toHaveBeenCalled();
  });

  it("refuses non-absolute paths and oversized batches", async () => {
    process.env.CACHE_PURGE_SECRET = "test-purge-secret";

    const relative = await POST(
      purgeRequest({ paths: ["en/blog"] }, AUTHORIZED)
    );
    expect(relative.status).toBe(400);

    const tooMany = await POST(
      purgeRequest(
        { paths: Array.from({ length: 201 }, (_, i) => `/en/${i}`) },
        AUTHORIZED
      )
    );
    expect(tooMany.status).toBe(400);

    expect(deleteMock).not.toHaveBeenCalled();
  });

  it("rejects an invalid JSON body", async () => {
    process.env.CACHE_PURGE_SECRET = "test-purge-secret";

    const response = await POST(
      new NextRequest("https://gettravelvisa.com/api/cache/purge", {
        method: "POST",
        headers: { "content-type": "application/json", ...AUTHORIZED },
        body: "{not json",
      })
    );

    expect(response.status).toBe(400);
    expect(deleteMock).not.toHaveBeenCalled();
  });
});
