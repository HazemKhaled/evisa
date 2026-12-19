"use client";

import { cn } from "@repo/utils";
import Image from "next/image";
import Link from "next/link";

import { getCountryFlagUrl } from "@/lib/utils/flag-utils";

interface CountryCardProps {
  code: string;
  localizedName: string;
  visaType: string;
  href: string;
  heroImage?: string | null;
}

const VISA_TYPE_LABELS: Record<string, { label: string; color: string }> = {
  evisa: { label: "eVisa", color: "bg-blue-100 text-blue-800" },
  eta: { label: "ETA", color: "bg-green-100 text-green-800" },
  "visa-free": { label: "Visa-free", color: "bg-emerald-100 text-emerald-800" },
  // A passport-independent surface cannot claim visa-free for a destination:
  // the answer depends on the traveller's passport, so it states what is true
  // and sends the reader to the eligibility checker.
  "check-requirements": {
    label: "Check requirements",
    color: "bg-emerald-100 text-emerald-800",
  },
  "on-arrival": { label: "On Arrival", color: "bg-amber-100 text-amber-800" },
  visa: { label: "Visa", color: "bg-gray-100 text-gray-800" },
};

function getVisaTypeInfo(visaType: string) {
  const normalized = visaType.toLowerCase().replace(/[_\s-]+/g, "-");
  return (
    VISA_TYPE_LABELS[normalized] || {
      label: visaType,
      color: "bg-gray-100 text-gray-800",
    }
  );
}

export function CountryCard({
  code,
  localizedName,
  visaType,
  href,
  heroImage,
}: CountryCardProps) {
  const flagUrl = getCountryFlagUrl(code);
  const visaInfo = getVisaTypeInfo(visaType);

  return (
    <Link
      href={href}
      className={cn(
        "group block",
        "focus:ring-primary rounded-lg focus:ring-2 focus:ring-offset-2 focus:outline-none"
      )}
    >
      <div
        className={cn(
          "bg-card rounded-lg border p-4 transition-all duration-200",
          "group-hover:border-primary/20 group-hover:shadow-lg"
        )}
      >
        <div
          className={cn(
            "relative mb-3 aspect-[3/2] overflow-hidden rounded-lg",
            "bg-muted"
          )}
        >
          {heroImage ? (
            <Image
              src={heroImage}
              alt=""
              fill
              className="object-cover opacity-30 transition-opacity duration-300 group-hover:opacity-50"
              sizes="(max-width: 768px) 50vw, (max-width: 1024px) 33vw, (max-width: 1280px) 25vw, 20vw"
            />
          ) : (
            <div className="bg-muted/50 absolute inset-0 flex items-center justify-center" />
          )}
          <Image
            src={flagUrl}
            alt=""
            width={40}
            height={30}
            className="relative z-10 mx-auto object-contain drop-shadow-sm"
            aria-hidden="true"
          />
        </div>

        <h3 className="text-foreground group-hover:text-primary text-center font-semibold transition-colors">
          {localizedName}
        </h3>

        <div className="mt-2 flex items-center justify-center">
          <span
            className={cn(
              "inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium",
              visaInfo.color
            )}
          >
            {visaInfo.label}
          </span>
        </div>
      </div>
    </Link>
  );
}
