/**
 * Custom next/image loader that resizes Unsplash (and passthrough) URLs
 * via query params. Avoids shipping full w=2070 originals on mobile LCP.
 *
 * With `images.loader: "custom"`, Next builds srcset by calling this for
 * each candidate width — no `/_next/image` optimizer required (Cloudflare).
 */
export default function imageLoader({
  src,
  width,
  quality,
}: {
  src: string;
  width: number;
  quality?: number;
}): string {
  if (!src || src.startsWith("data:") || src.startsWith("/")) {
    return src;
  }

  try {
    const url = new URL(src);

    if (url.hostname === "images.unsplash.com") {
      url.searchParams.set("auto", "format");
      if (!url.searchParams.has("fit")) {
        url.searchParams.set("fit", "crop");
      }
      url.searchParams.set("w", String(width));
      url.searchParams.set("q", String(quality ?? 75));
      return url.href;
    }
  } catch {
    return src;
  }

  return src;
}
