import { cn } from "../lib/utils";

/**
 * What we do not know, said out loud. 52 of Egypt's 199 destinations have no
 * record; the page shows that as a neutral token and a line of copy, never as
 * a silent omission and never as a refusal. A number we do not have is not a
 * number we round to zero.
 */
export function DataGap({
  count,
  label,
  note,
  className,
}: {
  count: string;
  label: string;
  note: string;
  className?: string;
}) {
  return (
    <div className={cn("rounded-panel bg-neutral-tint p-5", className)}>
      <div className="flex items-baseline gap-2">
        <span className="tnum text-h3 text-neutral-ink font-semibold">
          {count}
        </span>
        <span className="text-small text-neutral-ink font-medium">{label}</span>
      </div>
      <p className="text-small text-ink-soft mt-1">{note}</p>
    </div>
  );
}
