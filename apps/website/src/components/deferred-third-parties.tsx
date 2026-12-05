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

function loadAdSense(client: string): void {
  if (document.getElementById("adsense-auto-ads")) {
    return;
  }

  const script = document.createElement("script");
  script.id = "adsense-auto-ads";
  script.async = true;
  script.crossOrigin = "anonymous";
  script.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${client}`;
  document.head.appendChild(script);
}

/**
 * Loads GTM and AdSense after first interaction or a short idle timeout.
 * Keeps third-party JS off the critical path so mobile LCP/TBT improve,
 * while still firing the same GTM bootstrap (GA4 page_view via container).
 */
export function DeferredThirdParties({
  gtmId,
  adsenseClient,
  idleTimeoutMs = 3500,
}: {
  gtmId?: string;
  adsenseClient?: string;
  idleTimeoutMs?: number;
}) {
  useEffect(() => {
    if (!gtmId && !adsenseClient) {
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

      if (gtmId) {
        loadGtm(gtmId);
      }
      if (adsenseClient) {
        loadAdSense(adsenseClient);
      }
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
  }, [gtmId, adsenseClient, idleTimeoutMs]);

  return null;
}
