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

const cacheDelete = jest.fn().mockResolvedValue(true);
const cacheOpen = jest.fn().mockResolvedValue({ delete: cacheDelete });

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
  evicted?: Record<string, Record<string, boolean>>;
  revalidatedTags?: Record<string, boolean>;
}

describe("POST /api/cache/purge", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    process.env.CACHE_PURGE_SECRET = "test-secret";
    process.env.OPEN_NEXT_BUILD_ID = "test-build";
    Object.defineProperty(globalThis, "caches", {
      configurable: true,
      value: { open: cacheOpen },
    });
  });

  afterAll(() => {
    Reflect.deleteProperty(globalThis, "caches");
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

  it("purges the entry the runtime writes, and the colo copy of it", async () => {
    const response = await POST(
      purgeRequest({
        paths: ["/en/blog"],
        cacheTypes: ["cache"],
        tags: ["blog"],
      })
    );
    const body = (await response.json()) as PurgeResponse;

    expect(response.status).toBe(200);
    expect(deleteKey).toHaveBeenCalledTimes(1);
    const key = deleteKey.mock.calls[0][0] as string;
    expect(key).toContain("incremental-cache/test-build/");
    expect(key.endsWith(".cache")).toBe(true);
    expect(Object.keys(body.results ?? {})).toEqual(["/en/blog"]);
    expect(body.revalidatedTags).toEqual({ blog: true });

    // The colo copy is what keeps serving a long-lived entry after the R2
    // object is gone, so the purge has to evict it too.
    expect(cacheOpen).toHaveBeenCalledWith("incremental-cache");
    expect(cacheDelete).toHaveBeenCalledTimes(1);
    const urlKey = cacheDelete.mock.calls[0][0] as string;
    expect(urlKey).toBe("http://cache.local/test-build/en/blog.cache");
    expect(body.evicted).toEqual({
      "/en/blog": { "http://cache.local/test-build/en/blog.cache": true },
    });
  });

  it("defaults to the cache type the runtime writes", async () => {
    const response = await POST(
      purgeRequest({ paths: ["/en/blog/some-post"] })
    );
    const body = (await response.json()) as PurgeResponse;

    expect(response.status).toBe(200);
    const key = deleteKey.mock.calls[0][0] as string;
    expect(key.endsWith(".cache")).toBe(true);
    expect(Object.keys(body.results ?? {})).toEqual(["/en/blog/some-post"]);
  });

  it("treats a legacy page purge as the cache type it meant", async () => {
    const response = await POST(
      purgeRequest({ paths: ["/en/blog"], cacheTypes: ["page"] })
    );
    const body = (await response.json()) as PurgeResponse;

    expect(response.status).toBe(200);
    const key = deleteKey.mock.calls[0][0] as string;
    expect(key.endsWith(".cache")).toBe(true);
    expect(body.evicted?.["/en/blog"]).toEqual({
      "http://cache.local/test-build/en/blog.cache": true,
    });
  });

  it("allows fetch entries to be purged", async () => {
    const response = await POST(
      purgeRequest({ paths: ["/en/blog"], cacheTypes: ["fetch"] })
    );

    expect(response.status).toBe(200);
    const key = deleteKey.mock.calls[0][0] as string;
    expect(key.endsWith(".fetch")).toBe(true);
  });

  it("refuses a cache type the runtime never writes", async () => {
    const response = await POST(
      purgeRequest({ paths: ["/en/blog"], cacheTypes: ["tag"] })
    );
    const body = (await response.json()) as PurgeResponse;

    expect(response.status).toBe(400);
    expect(body.error).toContain("cache");
    expect(deleteKey).not.toHaveBeenCalled();
  });

  it("reports the colo copy as not evicted where the Cache API is unavailable", async () => {
    Reflect.deleteProperty(globalThis, "caches");

    const response = await POST(
      purgeRequest({ paths: ["/en/blog"], cacheTypes: ["cache"] })
    );
    const body = (await response.json()) as PurgeResponse;

    expect(response.status).toBe(200);
    expect(deleteKey).toHaveBeenCalledTimes(1);
    expect(body.evicted).toEqual({
      "/en/blog": { "http://cache.local/test-build/en/blog.cache": false },
    });
  });

  it("keeps the R2 delete result when the colo eviction throws", async () => {
    cacheDelete.mockRejectedValueOnce(new Error("cache api unavailable"));

    const response = await POST(
      purgeRequest({ paths: ["/en/blog"], cacheTypes: ["cache"] })
    );
    const body = (await response.json()) as PurgeResponse;

    expect(response.status).toBe(200);
    expect(body.results).toEqual({
      "/en/blog": {
        [deleteKey.mock.calls[0][0] as string]: true,
      },
    });
    expect(body.evicted).toEqual({
      "/en/blog": { "http://cache.local/test-build/en/blog.cache": false },
    });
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
