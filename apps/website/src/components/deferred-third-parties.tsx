"use client";

import { useEffect } from "react";

const INTERACTION_EVENTS = [
  "pointerdown",
  "keydown",
  "touchstart",
  "scroll",
] as const;

function loadGtm(gtmId: string): void {
  const win = window as Window & {
    dataLayer?: Record<string, unknown>[];
  };
  win.dataLayer = win.dataLayer || [];
  win.dataLayer.push({
    "gtm.start": Date.now(),
    event: "gtm.js",
  });

  if (document.getElementById("gtm-js")) {
    return;
  }

  const script = document.createElement("script");
  script.id = "gtm-js";
  script.async = true;
  script.src = `https://www.googletagmanager.com/gtm.js?id=${gtmId}`;
  document.head.appendChild(script);
}

/**
 * Loads GTM after first interaction or a short idle timeout (≤3s by default)
 * so GA4 page_view still fires on short visits, while keeping GTM off the
 * critical LCP path. AdSense stays in server HTML via next/script.
 */
export function DeferredThirdParties({
  gtmId,
  idleTimeoutMs = 3000,
}: {
  gtmId?: string;
  idleTimeoutMs?: number;
}) {
  useEffect(() => {
    if (!gtmId) {
      return;
    }

    let loaded = false;
    let idleId: number | undefined;
    let timeoutId: ReturnType<typeof setTimeout> | undefined;

    const load = () => {
      if (loaded) {
        return;
      }
      loaded = true;
      cleanup();
      loadGtm(gtmId);
    };

    const cleanup = () => {
      for (const event of INTERACTION_EVENTS) {
        window.removeEventListener(event, load, { capture: true });
      }
      if (timeoutId !== undefined) {
        clearTimeout(timeoutId);
      }
      if (
        idleId !== undefined &&
        typeof window.cancelIdleCallback === "function"
      ) {
        window.cancelIdleCallback(idleId);
      }
    };

    for (const event of INTERACTION_EVENTS) {
      window.addEventListener(event, load, {
        once: true,
        passive: true,
        capture: true,
      });
    }

    if (typeof window.requestIdleCallback === "function") {
      idleId = window.requestIdleCallback(load, { timeout: idleTimeoutMs });
    } else {
      timeoutId = setTimeout(load, idleTimeoutMs);
    }

    return cleanup;
  }, [gtmId, idleTimeoutMs]);

  return null;
}
