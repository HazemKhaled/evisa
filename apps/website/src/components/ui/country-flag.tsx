import { cn } from "@repo/utils";
import Image from "next/image";

/**
 * A country flag rendered as an image rather than an emoji.
 *
 * Emoji flags are two regional-indicator code points: Windows and Chrome on
 * Windows have no glyph for the pair, so they paint the letters ("US", "CA")
 * instead of a flag. The hub headings and cards read as stray letter pairs on
 * those platforms. flagcdn serves a small PNG per ISO-2 code that renders the
 * same everywhere.
 */
const FLAG_CDN = "https://flagcdn.com";
const FLAG_WIDTH = 80;

interface CountryFlagProps {
  /** ISO 3166-1 alpha-2 code; case-insensitive. */
  code: string;
  className?: string;
  /** Rendered height in pixels; width follows the flag box, not the source. */
  height?: number;
  /**
   * Alt text. Empty by default because every caller renders the country name
   * beside the flag, so the image itself is decorative.
   */
  alt?: string;
}

export function CountryFlag({
  code,
  className,
  height = 16,
  alt = "",
}: CountryFlagProps) {
  const iso2 = code?.trim().toLowerCase();

  if (!iso2 || !/^[a-z]{2}$/.test(iso2)) {
    return null;
  }

  return (
    <Image
      src={`${FLAG_CDN}/w${FLAG_WIDTH}/${iso2}.png`}
      alt={alt}
      width={FLAG_WIDTH}
      height={Math.round((FLAG_WIDTH * 2) / 3)}
      aria-hidden={alt === "" ? true : undefined}
      className={cn(
        "inline-block w-auto shrink-0 rounded-[2px] object-cover shadow-sm ring-1 ring-black/10",
        className
      )}
      style={{ height }}
      unoptimized
    />
  );
}
