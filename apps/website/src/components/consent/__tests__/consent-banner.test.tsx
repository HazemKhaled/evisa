import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";

import { ConsentBanner } from "../consent-banner";

const mockPush = jest.fn();
const mockFetch = jest.fn();

jest.mock("next/navigation", () => ({
  useRouter: () => ({ push: mockPush }),
}));

const mockTranslations: Record<string, string> = {
  "banner.message": "We use cookies to show personalized content and ads.",
  "banner.accept": "Accept",
  "banner.reject": "Reject",
  "banner.policyLink": "Cookie Policy",
};

jest.mock("../../../app/i18n/client", () => ({
  useTranslation: jest.fn(() => ({
    t: (key: string) => mockTranslations[key] || key,
  })),
}));

describe("ConsentBanner", () => {
  beforeEach(() => {
    mockFetch.mockReset();
    mockFetch.mockResolvedValue({ ok: true, json: () => Promise.resolve({}) });
    globalThis.fetch = mockFetch as unknown as typeof globalThis.fetch;
  });

  afterEach(() => {
    cleanup();
    mockPush.mockClear();
  });

  it("renders nothing when consent already recorded (granted)", () => {
    render(
      <ConsentBanner
        locale="en"
        privacyHref="/en/privacy"
        consentRecord={{ decision: "granted", timestamp: 1, cmpVersion: "v1" }}
      />
    );
    expect(
      screen.queryByText("We use cookies to show personalized content and ads.")
    ).not.toBeInTheDocument();
  });

  it("renders nothing when consent already recorded (rejected)", () => {
    render(
      <ConsentBanner
        locale="en"
        privacyHref="/en/privacy"
        consentRecord={{ decision: "rejected", timestamp: 1, cmpVersion: "v1" }}
      />
    );
    expect(
      screen.queryByText("We use cookies to show personalized content and ads.")
    ).not.toBeInTheDocument();
  });

  it("shows banner for a visitor with no decision", () => {
    render(
      <ConsentBanner
        locale="en"
        privacyHref="/en/privacy"
        consentRecord={null}
      />
    );
    // Banner appears with translate-y-0 after useEffect runs
    expect(
      screen.getByText("We use cookies to show personalized content and ads.")
    ).toBeInTheDocument();
  });

  it("renders accept and reject buttons", () => {
    render(
      <ConsentBanner
        locale="en"
        privacyHref="/en/privacy"
        consentRecord={null}
      />
    );
    expect(screen.getByText("Reject")).toBeInTheDocument();
    expect(screen.getByText("Accept")).toBeInTheDocument();
    expect(screen.getByText("Cookie Policy")).toBeInTheDocument();
  });

  it("dismisses banner and writes cookie when accept clicked", async () => {
    const writeSpy = jest
      .spyOn(document, "cookie", "set")
      .mockImplementation(() => undefined)
      .mockReturnValue(undefined as never);
    render(
      <ConsentBanner
        locale="en"
        privacyHref="/en/privacy"
        consentRecord={null}
      />
    );

    fireEvent.click(screen.getByText("Accept"));

    await waitFor(() => {
      expect(writeSpy).toHaveBeenCalled();
      const call = writeSpy.mock.calls[writeSpy.mock.calls.length - 1];
      expect((call[0] as string) ?? "").toContain("gtv_consent=granted|");
    });

    writeSpy.mockRestore();
  });

  it("dismisses banner and writes cookie when reject clicked", async () => {
    const writeSpy = jest
      .spyOn(document, "cookie", "set")
      .mockImplementation(() => undefined)
      .mockReturnValue(undefined as never);
    render(
      <ConsentBanner
        locale="en"
        privacyHref="/en/privacy"
        consentRecord={null}
      />
    );

    fireEvent.click(screen.getByText("Reject"));

    await waitFor(() => {
      expect(writeSpy).toHaveBeenCalled();
      const call = writeSpy.mock.calls[writeSpy.mock.calls.length - 1];
      expect((call[0] as string) ?? "").toContain("gtv_consent=rejected|");
    });

    writeSpy.mockRestore();
  });

  it("records the decision server-side when accept clicked", async () => {
    const writeSpy = jest
      .spyOn(document, "cookie", "set")
      .mockImplementation(() => undefined)
      .mockReturnValue(undefined as never);
    render(
      <ConsentBanner
        locale="en"
        privacyHref="/en/privacy"
        consentRecord={null}
      />
    );

    fireEvent.click(screen.getByText("Accept"));

    await waitFor(() => {
      expect(mockFetch).toHaveBeenCalledWith(
        "/api/consent",
        expect.objectContaining({
          method: "POST",
          body: JSON.stringify({ decision: "granted" }),
        })
      );
    });

    writeSpy.mockRestore();
  });

  it("records the decision server-side when reject clicked", async () => {
    const writeSpy = jest
      .spyOn(document, "cookie", "set")
      .mockImplementation(() => undefined)
      .mockReturnValue(undefined as never);
    render(
      <ConsentBanner
        locale="en"
        privacyHref="/en/privacy"
        consentRecord={null}
      />
    );

    fireEvent.click(screen.getByText("Reject"));

    await waitFor(() => {
      expect(mockFetch).toHaveBeenCalledWith(
        "/api/consent",
        expect.objectContaining({
          method: "POST",
          body: JSON.stringify({ decision: "rejected" }),
        })
      );
    });

    writeSpy.mockRestore();
  });

  it("renders a link to the privacy page", () => {
    render(
      <ConsentBanner
        locale="en"
        privacyHref="/en/privacy"
        consentRecord={null}
      />
    );
    const privacyLink = screen.getByText("Cookie Policy");
    expect(privacyLink).toHaveAttribute("href", "/en/privacy");
  });
});
