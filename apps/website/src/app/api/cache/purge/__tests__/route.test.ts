/**
 * @jest-environment node
 */
import { revalidateTag } from "next/cache";
import { type NextRequest, NextRequest as NextRequestCtor } from "next/server";

import { POST } from "../route";

jest.mock("next/cache", () => ({
  revalidateTag: jest.fn(),
}));

const deleteKey = jest.fn().mockResolvedValue(undefined);

jest.mock("@opennextjs/cloudflare", () => ({
  getCloudflareContext: () => ({
    env: {
      NEXT_INC_CACHE_R2_BUCKET: { delete: deleteKey },
    },
  }),
}));

const mockedRevalidateTag = revalidateTag as unknown as jest.Mock;

function purgeRequest(
  body: unknown,
  authorization = "Bearer test-secret"
): NextRequest {
  return new NextRequestCtor("https://gettravelvisa.com/api/cache/purge", {
    method: "POST",
    headers: { "content-type": "application/json", authorization },
    body: JSON.stringify(body),
  });
}

interface PurgeResponse {
  success?: boolean;
  error?: string;
  results?: Record<string, Record<string, boolean>>;
  revalidatedTags?: Record<string, boolean>;
}

describe("POST /api/cache/purge", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    process.env.CACHE_PURGE_SECRET = "test-secret";
    process.env.OPEN_NEXT_BUILD_ID = "test-build";
  });

  it("expires the requested tags in this worker with the immediate profile", async () => {
    const response = await POST(purgeRequest({ tags: ["blog", "blog-en"] }));
    const body = (await response.json()) as PurgeResponse;

    expect(response.status).toBe(200);
    expect(mockedRevalidateTag).toHaveBeenCalledTimes(2);
    for (const call of mockedRevalidateTag.mock.calls) {
      expect(call[1]).toEqual({ expire: 0 });
    }
    expect(mockedRevalidateTag.mock.calls.map(call => call[0])).toEqual([
      "blog",
      "blog-en",
    ]);
    expect(body.revalidatedTags).toEqual({ blog: true, "blog-en": true });
    // No paths were sent, so no R2 key is touched.
    expect(deleteKey).not.toHaveBeenCalled();
  });

  it("purges page keys and expires tags in the same request", async () => {
    const response = await POST(
      purgeRequest({
        paths: ["/en/blog"],
        cacheTypes: ["cache"],
        tags: ["blog"],
      })
    );
    const body = (await response.json()) as PurgeResponse;

    expect(response.status).toBe(200);
    const deletedKeys = deleteKey.mock.calls.map(call => call[0] as string);
    expect(
      deletedKeys.some(key => key.includes("incremental-cache/test-build/"))
    ).toBe(true);
    expect(deletedKeys.some(key => key.endsWith(".cache"))).toBe(true);
    expect(Object.keys(body.results ?? {})).toEqual(["/en/blog"]);
    expect(body.revalidatedTags).toEqual({ blog: true });
  });

  it("drops the colo Cache API entry for the purged path", async () => {
    const cacheDelete = jest.fn().mockResolvedValue(true);
    const open = jest.fn().mockResolvedValue({ delete: cacheDelete });
    Object.defineProperty(globalThis, "caches", {
      configurable: true,
      value: { open },
    });

    const response = await POST(
      purgeRequest({
        paths: ["/en/blog/uae-golden-visa-requirements-2027"],
        cacheTypes: ["cache"],
      })
    );

    expect(response.status).toBe(200);
    expect(open).toHaveBeenCalledWith("incremental-cache");
    expect(cacheDelete).toHaveBeenCalledWith(
      "http://cache.local/test-build/en/blog/uae-golden-visa-requirements-2027.cache"
    );

    Reflect.deleteProperty(globalThis, "caches");
  });

  it("still deletes the OpenNext .cache entry when a caller asks for page", async () => {
    const response = await POST(
      purgeRequest({
        paths: ["/en/blog/uae-golden-visa-requirements-2027"],
        cacheTypes: ["page"],
      })
    );

    expect(response.status).toBe(200);
    const deletedKeys = deleteKey.mock.calls.map(call => call[0] as string);
    expect(deletedKeys.some(key => key.endsWith(".cache"))).toBe(true);
  });

  it("refuses to run without a configured secret", async () => {
    delete process.env.CACHE_PURGE_SECRET;

    const response = await POST(purgeRequest({ tags: ["blog"] }));

    expect(response.status).toBe(503);
    expect(mockedRevalidateTag).not.toHaveBeenCalled();
  });

  it("rejects a request with the wrong bearer", async () => {
    const response = await POST(
      purgeRequest({ tags: ["blog"] }, "Bearer not-the-secret")
    );

    expect(response.status).toBe(401);
    expect(mockedRevalidateTag).not.toHaveBeenCalled();
  });

  it("rejects a tag that is not a plain identifier", async () => {
    const response = await POST(purgeRequest({ tags: ["blog en"] }));

    expect(response.status).toBe(400);
    expect(mockedRevalidateTag).not.toHaveBeenCalled();
  });

  it("rejects a request with neither paths nor tags", async () => {
    const response = await POST(purgeRequest({}));
    const body = (await response.json()) as PurgeResponse;

    expect(response.status).toBe(400);
    expect(body.error).toMatch(/path or tag/);
    expect(mockedRevalidateTag).not.toHaveBeenCalled();
  });
});
