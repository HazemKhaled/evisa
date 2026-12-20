import { cn } from "../lib/utils";

/**
 * A section opens with a hairline, a micro label and one sentence. If a
 * section cannot say what it is for in that sentence, it does not belong on
 * the page.
 */
export function SectionHead({
  eyebrow,
  title,
  href,
  linkLabel,
  className,
}: {
  eyebrow?: string;
  title: string;
  href?: string;
  linkLabel?: string;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "hair flex flex-wrap items-end justify-between gap-3 pt-6",
        className
      )}
    >
      <div>
        {eyebrow ? <p className="micro-label">{eyebrow}</p> : null}
        <h2 className="h3 text-ink mt-1">{title}</h2>
      </div>
      {href && linkLabel ? (
        <a
          href={href}
          className="text-small text-action font-medium underline-offset-4 hover:underline"
        >
          {linkLabel}
        </a>
      ) : null}
    </div>
  );
}
