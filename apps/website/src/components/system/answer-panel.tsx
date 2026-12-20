import { StatusToken } from "@repo/ui/system";

import type { PassportDestinationStatus } from "@/lib/services/visa-service";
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
      className={cn(
        "rounded-panel border-line bg-ground border p-6 sm:p-8",
        className
      )}
      aria-label={
        ar
          ? `${passportName}: الوجهات المتاحة`
          : `${passportName}: where you can go`
      }
    >
      <p className="micro-label">
        {ar ? "جواز سفر" : "Passport"} · {passportName}
      </p>

      <div className="mt-3 flex items-end gap-3">
        <span className="tnum text-display text-ink font-semibold">
          {formatCount(open, locale)}
        </span>
        <span className="text-small text-ink-soft pb-2">
          {ar
            ? `من ${formatCount(total, locale)} وجهة`
            : `of ${formatCount(total, locale)} destinations`}
        </span>
      </div>

      <p className="text-small text-ink-soft mt-1">
        {ar ? "بدون موعد في سفارة" : "without an embassy appointment"}
        <span className="text-ink-faint mx-2">·</span>
        <span className="tnum">{formatRank(rank, rankTotal, locale)}</span>
      </p>

      <div
        className="rounded-token mt-6 flex h-2.5 w-full gap-[2px] overflow-hidden"
        role="img"
        aria-label={STATUS_ORDER.map(
          s => `${STATUS[s].label}: ${counts[s]}`
        ).join(", ")}
      >
        {STATUS_ORDER.filter(s => counts[s] > 0).map(s => (
          <span
            key={s}
            className={cn(
              "first:rounded-s-token last:rounded-e-token h-full",
              BAR[STATUS[s].tone]
            )}
            style={{ width: `${(counts[s] / total) * 100}%` }}
          />
        ))}
      </div>

      <ul className="mt-4 flex flex-wrap gap-x-4 gap-y-2">
        {STATUS_ORDER.filter(s => counts[s] > 0).map(s => (
          <li key={s} className="flex items-center gap-1.5">
            <StatusToken
              tone={STATUS[s].tone}
              label={ar ? STATUS[s].labelAr : STATUS[s].label}
            />
            <span className="tnum text-small text-ink-soft">
              {formatCount(counts[s], locale)}
            </span>
          </li>
        ))}
      </ul>

      <a
        href={href}
        className="text-small text-action mt-6 inline-flex items-center gap-1 font-medium underline-offset-4 hover:underline"
      >
        {ar ? "كل الوجهات" : "All destinations"}
        <span aria-hidden>→</span>
      </a>
    </section>
  );
}
