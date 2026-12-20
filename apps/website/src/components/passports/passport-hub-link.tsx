"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

const SAVED_PASSPORT_COOKIE = "gtv_passport";

interface PassportHubLinkProps {
  locale: string;
  label: string;
  className?: string;
}

/**
 * Link from a destination-passport page to the passport hub.
 *
 * The page is prerendered, so the server cannot read the visitor's saved
 * passport. It renders the hub index, and after hydration a saved passport
 * from the cookie (or localStorage, which passport-sync mirrors) upgrades the
 * link to that passport's hub. With nothing saved, the index stands.
 */
export function PassportHubLink({
  locale,
  label,
  className,
}: PassportHubLinkProps) {
  const [href, setHref] = useState(`/${locale}/passport`);

  useEffect(() => {
    const fromCookie = document.cookie
      .split(";")
      .map(part => part.trim())
      .find(part => part.startsWith(`${SAVED_PASSPORT_COOKIE}=`))
      ?.slice(SAVED_PASSPORT_COOKIE.length + 1);
    const fromStorage = window.localStorage.getItem(SAVED_PASSPORT_COOKIE);
    const code = (fromCookie || fromStorage || "").trim().toUpperCase();
    if (/^[A-Z]{2}$/.test(code)) {
      setHref(`/${locale}/passport/${code}`);
    }
  }, [locale]);

  return (
    <Link href={href} data-testid="passport-hub-link" className={className}>
      {label}
    </Link>
  );
}
