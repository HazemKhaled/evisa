/**
 * @jest-environment node
 */
import { GET } from "../route";

describe("ads.txt route", () => {
  it("returns 200 text/plain with the exact AdSense publisher line", async () => {
    const response = GET();
    const body = await response.text();

    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toBe(
      "text/plain; charset=utf-8"
    );
    expect(body).toBe(
      "google.com, pub-0775499495751821, DIRECT, f08c47fec0942fa0\n"
    );
    expect(response.headers.get("Cache-Control")).toMatch(/public/);
  });
});
