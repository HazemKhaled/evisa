import { cn } from "../lib/utils";

/**
 * A number with a label under it. The number is mono so a row of stats lines
 * up on the digit, and it is never larger than the page's h1.
 */
export function Stat({
  value,
  label,
  hint,
  className,
}: {
  value: string;
  label: string;
  hint?: string;
  className?: string;
}) {
  return (
    <div className={cn("min-w-0", className)}>
      <div className="tnum text-h3 font-semibold text-ink">{value}</div>
      <div className="mt-1 text-small text-ink">{label}</div>
      {hint ? <div className="mt-0.5 text-small text-ink-soft">{hint}</div> : null}
    </div>
  );
}
