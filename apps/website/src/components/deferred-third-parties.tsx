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
 * Loads GTM after first interaction or idle; AdSense only after interaction
 * (or a later idle fallback). Keeps third-party JS off the LCP path and
 * shrinks lab TBT, while GTM still bootstraps GA4 page_view via the container.
 */
export function DeferredThirdParties({
  gtmId,
  adsenseClient,
  idleTimeoutMs = 5000,
  adsenseIdleTimeoutMs = 12000,
}: {
  gtmId?: string;
  adsenseClient?: string;
  idleTimeoutMs?: number;
  adsenseIdleTimeoutMs?: number;
}) {
  useEffect(() => {
    if (!gtmId && !adsenseClient) {
      return;
    }

    let gtmLoaded = false;
    let adsLoaded = false;
    let gtmIdleId: number | undefined;
    let adsIdleId: number | undefined;
    let gtmTimeoutId: ReturnType<typeof setTimeout> | undefined;
    let adsTimeoutId: ReturnType<typeof setTimeout> | undefined;

    const loadGtmOnce = () => {
      if (gtmLoaded || !gtmId) {
        return;
      }
      gtmLoaded = true;
      loadGtm(gtmId);
      clearGtmSchedulers();
    };

    const loadAdsOnce = () => {
      if (adsLoaded || !adsenseClient) {
        return;
      }
      adsLoaded = true;
      loadAdSense(adsenseClient);
      clearAdsSchedulers();
    };

    const loadAll = () => {
      loadGtmOnce();
      loadAdsOnce();
      removeInteractionListeners();
    };

    const clearGtmSchedulers = () => {
      if (gtmTimeoutId !== undefined) {
        clearTimeout(gtmTimeoutId);
        gtmTimeoutId = undefined;
      }
      if (
        gtmIdleId !== undefined &&
        typeof window.cancelIdleCallback === "function"
      ) {
        window.cancelIdleCallback(gtmIdleId);
        gtmIdleId = undefined;
      }
    };

    const clearAdsSchedulers = () => {
      if (adsTimeoutId !== undefined) {
        clearTimeout(adsTimeoutId);
        adsTimeoutId = undefined;
      }
      if (
        adsIdleId !== undefined &&
        typeof window.cancelIdleCallback === "function"
      ) {
        window.cancelIdleCallback(adsIdleId);
        adsIdleId = undefined;
      }
    };

    const removeInteractionListeners = () => {
      for (const event of INTERACTION_EVENTS) {
        window.removeEventListener(event, loadAll, { capture: true });
      }
    };

    for (const event of INTERACTION_EVENTS) {
      window.addEventListener(event, loadAll, {
        once: true,
        passive: true,
        capture: true,
      });
    }

    if (gtmId) {
      if (typeof window.requestIdleCallback === "function") {
        gtmIdleId = window.requestIdleCallback(loadGtmOnce, {
          timeout: idleTimeoutMs,
        });
      } else {
        gtmTimeoutId = setTimeout(loadGtmOnce, idleTimeoutMs);
      }
    }

    // Ads are heavier on TBT; prefer interaction, with a late idle fallback.
    if (adsenseClient) {
      if (typeof window.requestIdleCallback === "function") {
        adsIdleId = window.requestIdleCallback(loadAdsOnce, {
          timeout: adsenseIdleTimeoutMs,
        });
      } else {
        adsTimeoutId = setTimeout(loadAdsOnce, adsenseIdleTimeoutMs);
      }
    }

    return () => {
      removeInteractionListeners();
      clearGtmSchedulers();
      clearAdsSchedulers();
    };
  }, [gtmId, adsenseClient, idleTimeoutMs, adsenseIdleTimeoutMs]);

  return null;
}
