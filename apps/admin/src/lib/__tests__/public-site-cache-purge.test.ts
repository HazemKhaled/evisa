import {
  purgeBlogPostIncrementalCache,
  purgePublicSiteIncrementalCache,
} from "../public-site-cache";

// public-site-cache imports next/cache; the module under test only needs the
// two revalidation helpers to exist.
jest.mock("next/cache", () => ({
  revalidatePath: jest.fn(),
  revalidateTag: jest.fn(),
}));

const fetchMock = jest.fn();

interface PurgeBody {
  paths: string[];
  cacheTypes: string[];
  tags: string[];
}

describe("public site incremental cache purge", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    process.env.NEXT_PUBLIC_WEBSITE_URL = "https://gettravelvisa.com";
    process.env.CACHE_PURGE_SECRET = "test-secret";
    global.fetch = fetchMock as unknown as typeof fetch;
    fetchMock.mockResolvedValue({
      ok: true,
      json: async () => ({
        success: true,
        results: {},
        revalidatedTags: { visas: true },
      }),
    });
  });

  it("purges the post, the blog list and the home page for each locale, and expires the blog tags", async () => {
    await purgeBlogPostIncrementalCache("my-post", ["en", "es"]);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("https://gettravelvisa.com/api/cache/purge");
    expect((init.headers as Record<string, string>).Authorization).toBe(
      "Bearer test-secret"
    );

    const body = JSON.parse(init.body as string) as PurgeBody;
    expect(body.paths).toEqual([
      "/en/blog/my-post",
      "/en/blog",
      "/en",
      "/es/blog/my-post",
      "/es/blog",
      "/es",
    ]);
    expect(body.cacheTypes).toEqual(["cache"]);
    // The tags are the reason the list pages refresh: the admin worker's own
    // revalidateTag calls never reach the public site's build.
    expect(body.tags).toEqual(
      expect.arrayContaining([
        "blog",
        "blog-tags",
        "blog-featured",
        "blog-destinations",
        "blog-en",
        "blog-es",
      ])
    );
  });

  it("returns what the website reported for the tags it expired", async () => {
    const result = await purgePublicSiteIncrementalCache(
      ["/en"],
      ["cache"],
      ["visas"]
    );

    expect(result.revalidatedTags).toEqual({ visas: true });
  });

  it("returns the colo copies the website evicted", async () => {
    fetchMock.mockResolvedValue({
      ok: true,
      json: async () => ({
        success: true,
        results: {
          "/en/blog/my-post": {
            "incremental-cache/no-build-id/abc.cache": true,
          },
        },
        evicted: {
          "/en/blog/my-post": {
            "http://cache.local/no-build-id/en/blog/my-post.cache": true,
          },
        },
        revalidatedTags: {},
      }),
    });

    const result = await purgePublicSiteIncrementalCache(["/en/blog/my-post"]);

    expect(result.evicted).toEqual({
      "/en/blog/my-post": {
        "http://cache.local/no-build-id/en/blog/my-post.cache": true,
      },
    });
  });

  it("sends no tags when the caller asks only for path purging", async () => {
    await purgePublicSiteIncrementalCache(["/en/blog"]);

    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    const body = JSON.parse(init.body as string) as PurgeBody;
    expect(body.paths).toEqual(["/en/blog"]);
    expect(body.tags).toEqual([]);
  });

  it("reports failure instead of throwing when the purge endpoint errors", async () => {
    fetchMock.mockResolvedValue({
      ok: false,
      json: async () => ({ error: "Internal server error" }),
    });

    const result = await purgePublicSiteIncrementalCache(
      ["/en/blog"],
      ["cache"]
    );

    expect(result.success).toBe(false);
    expect(result.results).toEqual({});
  });

  it("retries once before reporting a failed purge", async () => {
    fetchMock.mockResolvedValue({
      ok: false,
      json: async () => ({ error: "Internal server error" }),
    });

    const result = await purgePublicSiteIncrementalCache(["/en/blog"]);

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(result.success).toBe(false);
    expect(result.error).toBe("Internal server error");
  });

  it("skips the request when the website URL or the secret is missing", async () => {
    delete process.env.CACHE_PURGE_SECRET;

    const result = await purgePublicSiteIncrementalCache(["/en/blog"]);

    expect(fetchMock).not.toHaveBeenCalled();
    expect(result.success).toBe(false);
  });
});
