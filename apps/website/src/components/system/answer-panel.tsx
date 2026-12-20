import type { PassportDestinationStatus } from "@/lib/services/visa-service";
import { StatusToken } from "@repo/ui/system";
import { formatCount, formatRank } from "@/lib/system/format";
import { STATUS, STATUS_ORDER } from "@/lib/system/status";
import { cn } from "@/lib/utils";

const BAR: Record<string, string> = {
  ok: "bg-ok",
  arrival: "bg-arrival",
  eta: "bg-eta",
  req: "bg-req",
  stop: "bg-stop",
  neutral: "bg-neutral-ink",
};

export interface AnswerPanelProps {
  passportName: string;
  /** Destinations reachable without an embassy appointment. */
  open: number;
  total: number;
  rank: number;
  rankTotal: number;
  counts: Record<PassportDestinationStatus, number>;
  href: string;
  locale?: string;
  className?: string;
}

/**
 * The answer to job one — "where can my passport take me" — in one panel:
 * a number, a rank, and one bar that carries all six statuses at their real
 * share. The bar is the signature of the site; it is also the only place the
 * whole picture fits in one glance.
 *
 * Static on purpose. A count that animates from zero delays the only thing the
 * visitor came for.
 */
export function AnswerPanel({
  passportName,
  open,
  total,
  rank,
  rankTotal,
  counts,
  href,
  locale = "en",
  className,
}: AnswerPanelProps) {
  const ar = locale === "ar";
  return (
    <section
      className={cn("rounded-panel border border-line bg-ground p-6 sm:p-8", className)}
      aria-label={ar ? `${passportName}: الوجهات المتاحة` : `${passportName}: where you can go`}
    >
      <p className="micro-label">{ar ? "جواز سفر" : "Passport"} · {passportName}</p>

      <div className="mt-3 flex items-end gap-3">
        <span className="tnum text-display font-semibold text-ink">
          {formatCount(open, locale)}
        </span>
        <span className="pb-2 text-small text-ink-soft">
          {ar ? `من ${formatCount(total, locale)} وجهة` : `of ${formatCount(total, locale)} destinations`}
        </span>
      </div>

      <p className="mt-1 text-small text-ink-soft">
        {ar ? "بدون موعد في سفارة" : "without an embassy appointment"}
        <span className="mx-2 text-ink-faint">·</span>
        <span className="tnum">{formatRank(rank, rankTotal, locale)}</span>
      </p>

      <div className="mt-6 flex h-2.5 w-full gap-[2px] overflow-hidden rounded-token" role="img"
        aria-label={STATUS_ORDER.map(s => `${STATUS[s].label}: ${counts[s]}`).join(", ")}>
        {STATUS_ORDER.filter(s => counts[s] > 0).map(s => (
          <span
            key={s}
            className={cn("h-full first:rounded-s-token last:rounded-e-token", BAR[STATUS[s].tone])}
            style={{ width: `${(counts[s] / total) * 100}%` }}
          />
        ))}
      </div>

      <ul className="mt-4 flex flex-wrap gap-x-4 gap-y-2">
        {STATUS_ORDER.filter(s => counts[s] > 0).map(s => (
          <li key={s} className="flex items-center gap-1.5">
            <StatusToken tone={STATUS[s].tone} label={ar ? STATUS[s].labelAr : STATUS[s].label} />
            <span className="tnum text-small text-ink-soft">{formatCount(counts[s], locale)}</span>
          </li>
        ))}
      </ul>

      <a
        href={href}
        className="mt-6 inline-flex items-center gap-1 text-small font-medium text-action underline-offset-4 hover:underline"
      >
        {ar ? "كل الوجهات" : "All destinations"}
        <span aria-hidden>→</span>
      </a>
    </section>
  );
}
