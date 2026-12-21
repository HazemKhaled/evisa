import { render, screen, waitFor } from "@testing-library/react";

import { DestinationHeroBadge } from "../destination-hero-badge";

jest.mock("@/app/i18n/client", () => ({
  useTranslation: () => ({
    t: (key: string, options?: { days?: number }) =>
      options?.days != null ? `${key}:${options.days}` : key,
  }),
}));

describe("DestinationHeroBadge", () => {
  const fetchMock = jest.fn();

  beforeEach(() => {
    fetchMock.mockReset();
    global.fetch = fetchMock;
    window.localStorage.clear();
    document.cookie =
      "gtv_passport=; expires=Thu, 01 Jan 1970 00:00:00 UTC; path=/;";
    window.history.pushState({}, "", "/en/d/AG");
  });

  it("renders nothing when no passport is stored", async () => {
    render(<DestinationHeroBadge destinationCode="AG" locale="en" />);

    await waitFor(() => {
      expect(fetchMock).not.toHaveBeenCalled();
    });
    expect(screen.queryByText("visaFreeStatus")).not.toBeInTheDocument();
  });

  it("prefers the URL passport, persists it, and shows the eligibility badge", async () => {
    window.history.pushState({}, "", "/en/d/AG?passport=sa");
    document.cookie = "gtv_passport=US; path=/";
    fetchMock.mockResolvedValue({
      ok: true,
      json: async () => ({
        passportName: "Saudi Arabia",
        eligibilityStatus: "visa_free",
        maxStayDays: 90,
      }),
    });

    render(<DestinationHeroBadge destinationCode="AG" locale="en" />);

    expect(await screen.findByText("visaFreeStatus")).toBeInTheDocument();
    expect(screen.getByText(/Saudi Arabia/)).toBeInTheDocument();
    expect(screen.getByText(/maxStayDays:90/)).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/eligibility?passport=SA&destination=AG&locale=en"
    );
    expect(window.localStorage.getItem("gtv_passport")).toBe("SA");
    expect(document.cookie).toContain("gtv_passport=SA");
  });

  it("falls back to the sticky cookie when the URL has no passport", async () => {
    document.cookie = "gtv_passport=GB; path=/";
    fetchMock.mockResolvedValue({
      ok: true,
      json: async () => ({
        passportName: "United Kingdom",
        eligibilityStatus: "on_arrival",
      }),
    });

    render(<DestinationHeroBadge destinationCode="BO" locale="ar" />);

    expect(await screen.findByText("visaOnArrivalStatus")).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/eligibility?passport=GB&destination=BO&locale=ar"
    );
  });

  it("does not print a stay beside a status that grants none", async () => {
    window.history.pushState({}, "", "/en/d/AG?passport=sa");
    fetchMock.mockResolvedValue({
      ok: true,
      json: async () => ({
        passportName: "Saudi Arabia",
        eligibilityStatus: "required",
        maxStayDays: 30,
      }),
    });

    render(<DestinationHeroBadge destinationCode="AG" locale="en" />);

    expect(await screen.findByText("visaRequiredStatus")).toBeInTheDocument();
    expect(screen.queryByText(/maxStayDays/)).not.toBeInTheDocument();
  });

  it("uses the raw eligibility status when the API omits a known label and name", async () => {
    window.history.pushState({}, "", "/en/d/AG?passport=us");
    fetchMock.mockResolvedValue({
      ok: true,
      json: async () => ({
        eligibilityStatus: "special_permit",
      }),
    });

    render(<DestinationHeroBadge destinationCode="AG" locale="en" />);

    expect(await screen.findByText("special_permit")).toBeInTheDocument();
    expect(screen.getByText(/US/)).toBeInTheDocument();
  });

  it("ignores a successful payload that has no eligibility status", async () => {
    window.localStorage.setItem("gtv_passport", "US");
    fetchMock.mockResolvedValue({
      ok: true,
      json: async () => ({ passportName: "United States" }),
    });

    render(<DestinationHeroBadge destinationCode="AG" locale="en" />);

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalled();
    });
    expect(screen.queryByText("United States")).not.toBeInTheDocument();
  });

  it("ignores a blocked localStorage read", async () => {
    jest.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("storage blocked");
    });

    render(<DestinationHeroBadge destinationCode="AG" locale="en" />);

    await waitFor(() => {
      expect(fetchMock).not.toHaveBeenCalled();
    });
    jest.restoreAllMocks();
  });

  it("reads a malformed passport cookie without throwing", async () => {
    document.cookie = "gtv_passport=%E0%A4%A; path=/";
    fetchMock.mockResolvedValue({
      ok: true,
      json: async () => ({
        passportName: "France",
        eligibilityStatus: "required",
      }),
    });

    render(<DestinationHeroBadge destinationCode="AG" locale="en" />);

    await waitFor(() => {
      expect(fetchMock).not.toHaveBeenCalled();
    });
  });

  it("hides the badge when storage and the eligibility request both fail", async () => {
    window.history.pushState({}, "", "/en/d/AG?passport=us");
    jest.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("storage blocked");
    });
    jest.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("storage blocked");
    });
    fetchMock.mockRejectedValue(new Error("network down"));
    const errorSpy = jest
      .spyOn(console, "error")
      .mockImplementation(() => undefined);

    render(<DestinationHeroBadge destinationCode="AG" locale="en" />);

    await waitFor(() => {
      expect(errorSpy).toHaveBeenCalled();
    });
    expect(screen.queryByText("visaRequiredStatus")).not.toBeInTheDocument();
    errorSpy.mockRestore();
    jest.restoreAllMocks();
  });

  it("hides the badge when the eligibility request fails", async () => {
    window.localStorage.setItem("gtv_passport", "US");
    fetchMock.mockResolvedValue({
      ok: false,
      status: 500,
      json: async () => ({}),
    });

    render(<DestinationHeroBadge destinationCode="AG" locale="en" />);

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalled();
    });
    expect(screen.queryByText("United States")).not.toBeInTheDocument();
  });
});
