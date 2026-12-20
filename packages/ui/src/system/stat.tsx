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
      <div className="tnum text-h3 text-ink font-semibold">{value}</div>
      <div className="text-small text-ink mt-1">{label}</div>
      {hint ? (
        <div className="text-small text-ink-soft mt-0.5">{hint}</div>
      ) : null}
    </div>
  );
}
