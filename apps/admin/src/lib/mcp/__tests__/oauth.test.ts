/**
 * @jest-environment node
 */

const ORIGINAL_ENV = process.env.MCP_RESOURCE_URL;

async function loadOAuthModule(resourceUrl?: string) {
  jest.resetModules();
  if (resourceUrl === undefined) {
    delete process.env.MCP_RESOURCE_URL;
  } else {
    process.env.MCP_RESOURCE_URL = resourceUrl;
  }

  return (await import("../oauth")) as {
    MCP_RESOURCE_URL: string;
    MCP_REQUIRED_SCOPES: readonly string[];
  };
}

afterAll(() => {
  if (ORIGINAL_ENV === undefined) {
    delete process.env.MCP_RESOURCE_URL;
  } else {
    process.env.MCP_RESOURCE_URL = ORIGINAL_ENV;
  }
});

describe("MCP OAuth settings", () => {
  it("defaults the resource URL to the registered admin MCP endpoint", async () => {
    const mod = await loadOAuthModule();
    expect(mod.MCP_RESOURCE_URL).toBe(
      "https://admin.gettravelvisa.com/api/mcp"
    );
  });

  it("takes the audience from MCP_RESOURCE_URL when it is set", async () => {
    const mod = await loadOAuthModule("https://admin.example.com/api/mcp");
    expect(mod.MCP_RESOURCE_URL).toBe("https://admin.example.com/api/mcp");
  });

  it("ignores a blank MCP_RESOURCE_URL", async () => {
    const mod = await loadOAuthModule("   ");
    expect(mod.MCP_RESOURCE_URL).toBe(
      "https://admin.gettravelvisa.com/api/mcp"
    );
  });

  it("requires profile and email scopes", async () => {
    const mod = await loadOAuthModule();
    expect(mod.MCP_REQUIRED_SCOPES).toEqual(["profile", "email"]);
  });
});
