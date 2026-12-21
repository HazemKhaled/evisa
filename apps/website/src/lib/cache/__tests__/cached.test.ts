/**
 * Covers single-flight around `unstable_cache`.
 *
 * `unstable_cache` dedupes inside one request and not across concurrent ones, so
 * a cold entry runs its loader once per request until the first result lands.
 * These tests pin the wrapper that stops that: one run per key while a run is in
 * flight, separate keys and separate arguments stay separate, and the slot is
 * freed on both outcomes so a failure is not remembered and a settled load is
 * not treated as a cache.
 *
 * `next/cache` is mocked to pass the loader through, which is how every service
 * test in this app already runs. What is under test here is the in-flight map,
 * not Next's cache.
 */
import { unstable_cache } from "next/cache";

import { cached } from "../cached";

jest.mock("next/cache", () => ({
  unstable_cache: jest.fn((fn: unknown) => fn),
}));

const unstableCacheMock = unstable_cache as jest.MockedFunction<
  typeof unstable_cache
>;

interface Deferred<T> {
  promise: Promise<T>;
  resolve: (value: T) => void;
  reject: (reason?: unknown) => void;
}

function deferred<T>(): Deferred<T> {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

const options = { tags: ["visas"], revalidate: 604800 };

beforeEach(() => {
  unstableCacheMock.mockClear();
});

describe("cached", () => {
  it("runs the loader once for concurrent misses of the same entry", async () => {
    const gate = deferred<string>();
    const load = jest.fn(() => gate.promise);
    const read = cached(load, ["single-flight-same-entry"], options);

    const first = read();
    const second = read();
    const third = read();

    expect(load).toHaveBeenCalledTimes(1);

    gate.resolve("stats");
    await expect(Promise.all([first, second, third])).resolves.toEqual([
      "stats",
      "stats",
      "stats",
    ]);
  });

  it("keeps different entries apart", async () => {
    const gate = deferred<string>();
    const firstLoad = jest.fn(() => gate.promise);
    const secondLoad = jest.fn(() => gate.promise);

    const first = cached(firstLoad, ["single-flight-entry-a"], options)();
    const second = cached(secondLoad, ["single-flight-entry-b"], options)();

    expect(firstLoad).toHaveBeenCalledTimes(1);
    expect(secondLoad).toHaveBeenCalledTimes(1);

    gate.resolve("value");
    await Promise.all([first, second]);
  });

  it("keeps arguments apart when the key parts do not carry them", async () => {
    // getActiveCountryNames is keyed without its locale and takes one as an
    // argument, so the flight key has to include the arguments or two locales
    // would share one run.
    const gate = deferred<string>();
    const load = jest.fn((locale: string) => gate.promise.then(() => locale));
    const read = cached(load, ["single-flight-arguments"], options);

    const english = read("en");
    const arabic = read("ar");
    const englishAgain = read("en");

    expect(load).toHaveBeenCalledTimes(2);

    gate.resolve("ignored");
    await expect(Promise.all([english, arabic, englishAgain])).resolves.toEqual(
      ["en", "ar", "en"]
    );
  });

  it("frees the slot when a load rejects, so the next call retries", async () => {
    const failure = new Error("D1 unavailable");
    const load = jest
      .fn<Promise<string>, []>()
      .mockRejectedValueOnce(failure)
      .mockResolvedValueOnce("second try");
    const read = cached(load, ["single-flight-rejection"], options);

    await expect(read()).rejects.toThrow("D1 unavailable");
    await expect(read()).resolves.toBe("second try");
    expect(load).toHaveBeenCalledTimes(2);
  });

  it("does not turn a settled load into a cache", async () => {
    const load = jest.fn(() => Promise.resolve("value"));
    const read = cached(load, ["single-flight-not-a-cache"], options);

    await expect(read()).resolves.toBe("value");
    await expect(read()).resolves.toBe("value");
    expect(load).toHaveBeenCalledTimes(2);
  });

  it("passes the key parts and options to unstable_cache unchanged", () => {
    const load = jest.fn(() => Promise.resolve("value"));
    const keyParts = ["visa-eligibility", "tr", "DE", "en"];

    cached(load, keyParts, options);

    expect(unstableCacheMock).toHaveBeenCalledWith(
      expect.any(Function),
      keyParts,
      options
    );
  });
});
