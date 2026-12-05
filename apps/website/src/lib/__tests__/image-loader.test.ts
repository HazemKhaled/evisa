import imageLoader from "../../../image-loader";

describe("imageLoader", () => {
  it("rewrites Unsplash URLs with requested width and quality", () => {
    const src =
      "https://images.unsplash.com/photo-1506905925346-21bda4d32df4?ixlib=rb-4.0.3&auto=format&fit=crop&w=2070&q=80";

    const result = imageLoader({ src, width: 640, quality: 75 });
    const url = new URL(result);

    expect(url.hostname).toBe("images.unsplash.com");
    expect(url.searchParams.get("w")).toBe("640");
    expect(url.searchParams.get("q")).toBe("75");
    expect(url.searchParams.get("auto")).toBe("format");
    expect(url.searchParams.get("fit")).toBe("crop");
  });

  it("preserves relative and data URLs", () => {
    expect(imageLoader({ src: "/icon.svg", width: 120 })).toBe("/icon.svg");
    expect(
      imageLoader({ src: "data:image/svg+xml;base64,abc", width: 120 })
    ).toBe("data:image/svg+xml;base64,abc");
  });

  it("passes through non-Unsplash absolute URLs unchanged", () => {
    const src = "https://cdn.example.com/hero.jpg";
    expect(imageLoader({ src, width: 800 })).toBe(src);
  });
});
