import { act, render } from "@testing-library/react";

import { DeferredThirdParties } from "../deferred-third-parties";

describe("DeferredThirdParties", () => {
  const dataLayerWindow = window as Window & {
    dataLayer?: Record<string, unknown>[];
  };

  beforeEach(() => {
    document.head.innerHTML = "";
    delete dataLayerWindow.dataLayer;
    // Force setTimeout path in jsdom (requestIdleCallback is optional).
    Reflect.deleteProperty(window, "requestIdleCallback");
    jest.useFakeTimers();
  });

  afterEach(() => {
    jest.useRealTimers();
    document.head.innerHTML = "";
  });

  it("loads GTM after idle timeout before AdSense fallback", () => {
    render(
      <DeferredThirdParties
        gtmId="GTM-TEST"
        adsenseClient="ca-pub-test"
        idleTimeoutMs={100}
        adsenseIdleTimeoutMs={500}
      />
    );

    expect(document.getElementById("gtm-js")).toBeNull();
    expect(document.getElementById("adsense-auto-ads")).toBeNull();

    act(() => {
      jest.advanceTimersByTime(150);
    });

    const gtm = document.getElementById("gtm-js") as HTMLScriptElement | null;
    expect(gtm?.src).toContain("googletagmanager.com/gtm.js?id=GTM-TEST");
    expect(document.getElementById("adsense-auto-ads")).toBeNull();
    expect(dataLayerWindow.dataLayer?.length).toBeGreaterThan(0);

    act(() => {
      jest.advanceTimersByTime(400);
    });

    const ads = document.getElementById(
      "adsense-auto-ads"
    ) as HTMLScriptElement | null;
    expect(ads?.src).toContain("pagead/js/adsbygoogle.js?client=ca-pub-test");
  });

  it("loads GTM and AdSense on first interaction before timeouts", () => {
    render(
      <DeferredThirdParties
        gtmId="GTM-TEST"
        adsenseClient="ca-pub-test"
        idleTimeoutMs={60_000}
        adsenseIdleTimeoutMs={60_000}
      />
    );

    expect(document.getElementById("gtm-js")).toBeNull();
    expect(document.getElementById("adsense-auto-ads")).toBeNull();

    act(() => {
      window.dispatchEvent(new Event("pointerdown"));
    });

    expect(document.getElementById("gtm-js")).not.toBeNull();
    expect(document.getElementById("adsense-auto-ads")).not.toBeNull();
  });
});
