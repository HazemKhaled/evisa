import { sourceAnswersForDestination } from "../visa-service";

describe("sourceAnswersForDestination", () => {
  it("accepts a government page", () => {
    expect(sourceAnswersForDestination("https://www.mofa.go.jp/x", "JP")).toBe(
      true
    );
    expect(sourceAnswersForDestination("https://www.gov.uk/x", "GB")).toBe(
      true
    );
  });

  it("rejects the aggregator datasets", () => {
    for (const url of [
      "https://www.passportindex.org/x",
      "https://travelnow.info/x",
      "https://riedel-david.github.io/x",
      "https://github.com/riedel-david/x",
    ]) {
      expect(sourceAnswersForDestination(url, "TH")).toBe(false);
    }
  });

  it("accepts the German MFA page for Germany only", () => {
    const url = "https://www.auswaertiges-amt.de/en/visa-service/x";
    expect(sourceAnswersForDestination(url, "DE")).toBe(true);
    expect(sourceAnswersForDestination(url, "ES")).toBe(false);
    expect(sourceAnswersForDestination(url, "FR")).toBe(false);
    expect(sourceAnswersForDestination(url, "IT")).toBe(false);
  });

  it("rejects a string that is not a URL", () => {
    expect(sourceAnswersForDestination("not a url", "DE")).toBe(false);
  });
});
