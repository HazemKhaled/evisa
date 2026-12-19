/**
 * @jest-environment node
 */

const protectedResourceMetadataHandler = jest.fn();
const authorizationServerMetadataHandler = jest.fn();
const metadataCorsHandler = jest.fn();

jest.mock("@clerk/mcp-tools/next", () => ({
  protectedResourceMetadataHandler: (...args: unknown[]) =>
    protectedResourceMetadataHandler(...args),
  authorizationServerMetadataHandler: (...args: unknown[]) =>
    authorizationServerMetadataHandler(...args),
  metadataCorsHandler: (...args: unknown[]) => metadataCorsHandler(...args),
}));

describe("OAuth discovery routes", () => {
  beforeEach(() => {
    jest.resetModules();
    jest.clearAllMocks();
  });

  it("serves protected resource metadata for the registered MCP URL", async () => {
    const metadata = new Response('{"resource":"x"}', { status: 200 });
    protectedResourceMetadataHandler.mockReturnValue(() => metadata);
    metadataCorsHandler.mockReturnValue(
      () => new Response(null, { status: 204 })
    );

    const route = await import("../oauth-protected-resource/route");
    const response = route.GET(
      new Request(
        "https://admin.gettravelvisa.com/.well-known/oauth-protected-resource"
      )
    );

    expect(protectedResourceMetadataHandler).toHaveBeenCalledWith({
      resourceUrl: "https://admin.gettravelvisa.com/api/mcp",
    });
    expect(response).toBe(metadata);
    expect(route.OPTIONS().status).toBe(204);
  });

  it("serves authorization server metadata and answers CORS preflight", async () => {
    const metadata = new Response('{"issuer":"x"}', { status: 200 });
    authorizationServerMetadataHandler.mockReturnValue(async () => metadata);
    metadataCorsHandler.mockReturnValue(
      () => new Response(null, { status: 204 })
    );

    const route = await import("../oauth-authorization-server/route");

    await expect(route.GET()).resolves.toBe(metadata);
    expect(route.OPTIONS().status).toBe(204);
  });

  it("builds each handler once across requests", async () => {
    protectedResourceMetadataHandler.mockReturnValue(() => new Response(null));
    metadataCorsHandler.mockReturnValue(() => new Response(null));

    const route = await import("../oauth-protected-resource/route");
    const request = new Request(
      "https://admin.gettravelvisa.com/.well-known/oauth-protected-resource"
    );

    route.GET(request);
    route.GET(request);

    expect(protectedResourceMetadataHandler).toHaveBeenCalledTimes(1);
  });
});
