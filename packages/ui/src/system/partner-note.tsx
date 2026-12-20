import { cn } from "../lib/utils";

/**
 * The disclosure, next to a link that pays us. Short, quiet, and specific:
 * it names the partner that pays, so it is still true on a page that also
 * carries a flight search we earn nothing from. Never render it beside a
 * link that earns nothing — that is a false claim, not a safety margin.
 */
export function PartnerNote({
  text,
  className,
}: {
  text?: string;
  className?: string;
}) {
  return (
    <p className={cn("text-small text-ink-faint", className)}>
      {text ??
        "We earn a commission when you apply through iVisa. It never changes the visa rules we show."}
    </p>
  );
}
