"use client";

import { Card, CardContent, CardHeader } from "@repo/ui";
import { cn } from "@repo/utils";
import {
  CarTaxiFront,
  type LucideIcon,
  ShieldCheck,
  Smartphone,
} from "lucide-react";

import { useTranslation } from "@/app/i18n/client";
import { pushAffiliateClick } from "@/lib/analytics/affiliate-click";
import { generateAffiliateUrl } from "@/lib/services/affiliate-url";

interface TripEssentialSlot {
  /** Translation key within the trip-essentials namespace. */
  id: "esim" | "insurance" | "transfer";
  partnerSlug: string;
  /** Landing path on the partner site; empty targets the partner homepage. */
  path: string;
  icon: LucideIcon;
}

interface TripEssentialsSidebarProps {
  destinationCode: string;
  locale: string;
  passportCode?: string;
  visaType?: string;
  /**
   * Overrides the automatic rotation offset. Defaults to the current UTC day
   * of year modulo the slot count, so server and client agree without a
   * hydration mismatch while every slot still reaches each position.
   */
  rotationOffset?: number;
  className?: string;
}

/**
 * Affiliate services offered in the sidebar. Partner URLs carry UTM
 * attribution; commission IDs activate automatically once the matching
 * NEXT_PUBLIC_* affiliate env vars are configured.
 */
const DEFAULT_SLOTS: TripEssentialSlot[] = [
  {
    id: "esim",
    partnerSlug: "airalo",
    path: "",
    icon: Smartphone,
  },
  {
    id: "insurance",
    partnerSlug: "safetywing",
    path: "",
    icon: ShieldCheck,
  },
  {
    id: "transfer",
    partnerSlug: "welcomepickups",
    path: "",
    icon: CarTaxiFront,
  },
];

/**
 * Day of year (1-based, UTC) for the given date.
 */
export function getDayOfYear(date: Date): number {
  const startOfYear = Date.UTC(date.getUTCFullYear(), 0, 0);
  return Math.floor((date.getTime() - startOfYear) / 86_400_000);
}

/**
 * Shift a list left by `offset` positions, wrapping around. Normalises
 * negative and oversized offsets so the result is always a valid rotation.
 */
export function rotateSlots<T>(slots: T[], offset: number): T[] {
  if (slots.length === 0) {
    return [];
  }

  const shift = ((offset % slots.length) + slots.length) % slots.length;
  return [...slots.slice(shift), ...slots.slice(0, shift)];
}

interface TripEssentialLinkProps {
  slot: TripEssentialSlot;
  destinationCode: string;
  locale: string;
  passportCode?: string;
  visaType?: string;
  label: string;
  description: string;
}

/**
 * A single affiliate offer row. Opens in a new tab to preserve the visitor's
 * research session on GetTravelVisa.com; `sponsored nofollow ugc` discloses
 * the commercial relationship per Google's link spam policies.
 */
function TripEssentialLink({
  slot,
  destinationCode,
  locale,
  passportCode,
  visaType,
  label,
  description,
}: TripEssentialLinkProps) {
  const Icon = slot.icon;

  return (
    <a
      href={generateAffiliateUrl({
        partnerSlug: slot.partnerSlug,
        destinationCode,
        passportCode,
        visaType,
        locale,
        content: "sidebar",
        path: slot.path,
      })}
      target="_blank"
      rel="sponsored nofollow ugc noopener noreferrer"
      className="hover:bg-accent focus-visible:ring-ring flex items-center gap-3 rounded-lg p-3 transition-colors focus-visible:ring-2 focus-visible:outline-none"
      onClick={() =>
        pushAffiliateClick({
          partner: slot.partnerSlug,
          destination: destinationCode,
          visa_type: visaType,
          locale,
          cta_location: "trip_essentials_sidebar",
        })
      }
    >
      <span className="bg-primary/10 text-primary flex h-10 w-10 shrink-0 items-center justify-center rounded-lg">
        <Icon className="h-5 w-5" aria-hidden="true" />
      </span>
      <span className="flex flex-col gap-0.5 text-start">
        <span className="text-sm font-medium">{label}</span>
        <span className="text-muted-foreground text-xs">{description}</span>
      </span>
    </a>
  );
}

/**
 * Sticky "Trip Essentials" sidebar with three affiliate slots (eSIM, travel
 * insurance, airport transfer) for visa guide pages. The slot order rotates
 * daily so no partner is permanently anchored in the highest-visibility
 * first position. Reusable: every visible string comes from the
 * `trip-essentials` translation namespace and slots rotate deterministically.
 */
export function TripEssentialsSidebar({
  destinationCode,
  locale,
  passportCode,
  visaType,
  rotationOffset,
  className,
}: TripEssentialsSidebarProps) {
  const { t } = useTranslation(locale, "trip-essentials");

  const offset = rotationOffset ?? getDayOfYear(new Date());
  const slots = rotateSlots(DEFAULT_SLOTS, offset);

  return (
    <aside
      aria-label={t("title")}
      className={cn("w-full", className)}
      data-testid="trip-essentials-sidebar"
    >
      <Card>
        <CardHeader className="pb-3">
          <h2 className="text-base font-semibold">{t("title")}</h2>
        </CardHeader>
        <CardContent className="flex flex-col gap-1 pt-0">
          {slots.map(slot => (
            <TripEssentialLink
              key={slot.id}
              slot={slot}
              destinationCode={destinationCode}
              locale={locale}
              passportCode={passportCode}
              visaType={visaType}
              label={t(`${slot.id}.label`)}
              description={t(`${slot.id}.description`)}
            />
          ))}
        </CardContent>
      </Card>
    </aside>
  );
}
