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

  it("loads GTM after idle timeout (≤3s path)", () => {
    render(<DeferredThirdParties gtmId="GTM-TEST" idleTimeoutMs={100} />);

    expect(document.getElementById("gtm-js")).toBeNull();

    act(() => {
      jest.advanceTimersByTime(150);
    });

    const gtm = document.getElementById("gtm-js") as HTMLScriptElement | null;
    expect(gtm?.src).toContain("googletagmanager.com/gtm.js?id=GTM-TEST");
    expect(dataLayerWindow.dataLayer?.length).toBeGreaterThan(0);
    expect(document.getElementById("adsense-auto-ads")).toBeNull();
  });

  it("loads GTM on first interaction before timeout", () => {
    render(<DeferredThirdParties gtmId="GTM-TEST" idleTimeoutMs={60_000} />);

    expect(document.getElementById("gtm-js")).toBeNull();

    act(() => {
      window.dispatchEvent(new Event("pointerdown"));
    });

    expect(document.getElementById("gtm-js")).not.toBeNull();
  });

  it("does nothing when gtmId is unset", () => {
    render(<DeferredThirdParties />);

    act(() => {
      jest.advanceTimersByTime(5_000);
      window.dispatchEvent(new Event("pointerdown"));
    });

    expect(document.getElementById("gtm-js")).toBeNull();
  });
});
