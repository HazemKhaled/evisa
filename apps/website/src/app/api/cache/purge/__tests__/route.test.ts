/**
 * @jest-environment node
 */
import { revalidateTag } from "next/cache";
import { type NextRequest, NextRequest as NextRequestCtor } from "next/server";

import { POST } from "../route";

jest.mock("next/cache", () => ({
  revalidateTag: jest.fn(),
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
  });

  it("expires a path as the soft tag Next.js puts on the entry it rendered there", async () => {
    // A cached 404 written before the post existed carries the `_N_T_` tags
    // only, so this is the only tag that reaches it.
    const response = await POST(
      purgeRequest({ paths: ["/en/blog/my-post"], tags: ["blog"] })
    );
    const body = (await response.json()) as PurgeResponse;

    expect(response.status).toBe(200);
    expect(mockedRevalidateTag.mock.calls.map(call => call[0])).toEqual([
      "blog",
      "_N_T_/en/blog/my-post",
    ]);
    expect(body.revalidatedTags).toEqual({
      blog: true,
      "_N_T_/en/blog/my-post": true,
    });
  });

  it("expires every path in one request, and a single path for compatibility", async () => {
    await POST(
      purgeRequest({ paths: ["/en/blog/my-post", "/ar/blog/my-post"] })
    );
    expect(mockedRevalidateTag.mock.calls.map(call => call[0])).toEqual([
      "_N_T_/en/blog/my-post",
      "_N_T_/ar/blog/my-post",
    ]);

    mockedRevalidateTag.mockClear();
    await POST(purgeRequest({ path: "/en" }));
    expect(mockedRevalidateTag.mock.calls.map(call => call[0])).toEqual([
      "_N_T_/en",
    ]);
  });

  it("reports a tag that fails to expire instead of hiding it", async () => {
    mockedRevalidateTag.mockImplementationOnce(() => {
      throw new Error("tag cache unavailable");
    });

    const response = await POST(purgeRequest({ tags: ["blog"] }));
    const body = (await response.json()) as PurgeResponse;

    expect(response.status).toBe(200);
    expect(body.revalidatedTags).toEqual({ blog: false });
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

  it("rejects a path or tag that tries to walk the tag namespace", async () => {
    const badTag = await POST(purgeRequest({ tags: ["_N_T_/../admin"] }));
    expect(badTag.status).toBe(400);

    const badPath = await POST(purgeRequest({ paths: ["/en/../admin"] }));
    expect(badPath.status).toBe(400);

    expect(mockedRevalidateTag).not.toHaveBeenCalled();
  });

  it("rejects a request with neither paths nor tags", async () => {
    const response = await POST(purgeRequest({}));
    const body = (await response.json()) as PurgeResponse;

    expect(response.status).toBe(400);
    expect(body.error).toMatch(/path or tag/);
    expect(mockedRevalidateTag).not.toHaveBeenCalled();
  });

  it("rejects an oversized batch of paths", async () => {
    const response = await POST(
      purgeRequest({
        paths: Array.from({ length: 201 }, (_, i) => `/en/${i}`),
      })
    );

    expect(response.status).toBe(400);
    expect(mockedRevalidateTag).not.toHaveBeenCalled();
  });

  it("rejects an invalid JSON body", async () => {
    const response = await POST(
      new NextRequestCtor("https://gettravelvisa.com/api/cache/purge", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          authorization: "Bearer test-secret",
        },
        body: "{not json",
      })
    );

    expect(response.status).toBe(400);
    expect(mockedRevalidateTag).not.toHaveBeenCalled();
  });
});
