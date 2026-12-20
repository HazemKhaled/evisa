import { ActionButton, StatusToken } from "@repo/ui/system";

import { CountryFlag } from "@/components/ui/country-flag";
import type { PassportDestinationStatus } from "@/lib/services/visa-service";
import { formatStay } from "@/lib/system/format";
import { STATUS, statusAction } from "@/lib/system/status";
import { cn } from "@/lib/utils";

export interface AffiliateRowProps {
  destinationCode: string;
  destinationName: string;
  status: PassportDestinationStatus;
  maxStayDays?: number;
  /** The destination page: the answer, before the money. */
  href: string;
  /** Where the action goes: a partner URL when one pays, a search when none does. */
  affiliateHref: string | null;
  locale?: string;
  className?: string;
}

/**
 * The row that ends in an action. Every list of destinations on the site is
 * made of these, so a traveller learns the shape once: flag, name, status,
 * how long, and the one thing they can do about it.
 *
 * Two targets at most: the name (internal, the answer) and the action
 * (external, the money). The whole row is never one giant link — that would
 * swallow the action and hide where the click goes.
 *
 * Desktop is a five-column grid; mobile drops to two lines so the action is
 * still a real button and never a truncated afterthought.
 */
export function AffiliateRow({
  destinationCode,
  destinationName,
  status,
  maxStayDays,
  href,
  affiliateHref,
  locale = "en",
  className,
}: AffiliateRowProps) {
  const action = statusAction(status);
  const stay = formatStay(maxStayDays, locale);

  return (
    <div className={cn("border-line hair py-[var(--row-y)]", className)}>
      <div className="flex items-center gap-4 sm:grid sm:grid-cols-[28px_1fr_112px_76px_168px] sm:items-center">
        <CountryFlag
          code={destinationCode}
          className="rounded-token h-4 w-6 shrink-0"
        />
        <a
          href={href}
          className="text-small text-ink min-w-0 flex-1 truncate font-semibold underline-offset-4 hover:underline"
        >
          {destinationName}
        </a>
        <span className="hidden sm:block">
          <StatusToken
            tone={STATUS[status].tone}
            label={
              locale === "ar" ? STATUS[status].labelAr : STATUS[status].label
            }
          />
        </span>
        <span className="tnum text-small text-ink-soft w-[76px] shrink-0 text-end">
          {stay}
        </span>
        <span className="hidden justify-end sm:flex">
          {affiliateHref && action ? (
            <ActionButton
              href={affiliateHref}
              partner={action.partner}
              placement="row"
            >
              {locale === "ar" ? action.labelAr : action.label}
            </ActionButton>
          ) : null}
        </span>
      </div>

      {/* mobile: the status and the action get their own line, aligned to the
          name, so neither is lost at 390px */}
      <div className="mt-2 flex items-center gap-2 ps-10 sm:hidden">
        <StatusToken
          tone={STATUS[status].tone}
          label={
            locale === "ar" ? STATUS[status].labelAr : STATUS[status].label
          }
        />
        <span className="ms-auto">
          {affiliateHref && action ? (
            <ActionButton
              href={affiliateHref}
              partner={action.partner}
              placement="row"
            >
              {locale === "ar" ? action.labelAr : action.label}
            </ActionButton>
          ) : null}
        </span>
      </div>
    </div>
  );
}
