import { cn } from "../lib/utils";

/**
 * One page, one claim, one action. The lead is a sentence, not a paragraph:
 * the first thing under a page title is the answer, and the affiliate action
 * sits beside it rather than in a banner further down.
 */
export function PageHead({
  eyebrow,
  title,
  lead,
  action,
  meta,
  className,
}: {
  eyebrow?: string;
  title: string;
  lead?: string;
  action?: React.ReactNode;
  meta?: React.ReactNode;
  className?: string;
}) {
  return (
    <header className={cn("pb-8", className)}>
      {eyebrow ? <p className="micro-label">{eyebrow}</p> : null}
      <h1 className="h1 text-ink mt-2 text-balance">{title}</h1>
      <div className="mt-3 flex flex-wrap items-end justify-between gap-4">
        <div className="max-w-[62ch]">
          {lead ? <p className="text-lead text-ink-soft">{lead}</p> : null}
          {meta ? (
            <div className="text-small text-ink-soft mt-2">{meta}</div>
          ) : null}
        </div>
        {action ? <div className="shrink-0">{action}</div> : null}
      </div>
    </header>
  );
}
