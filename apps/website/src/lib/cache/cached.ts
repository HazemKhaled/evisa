/**
 * `unstable_cache` with single-flight.
 *
 * `unstable_cache` dedupes inside one request. It does not dedupe across the
 * requests a Worker handles at the same time: when an entry is cold, every
 * concurrent miss runs the loader, so a cold entry costs one query per request
 * until the first one lands. Entries here live for a week, which makes that
 * cheap on a warm cache and expensive exactly when it is cold, and every deploy
 * makes every entry cold.
 *
 * That is measurable, not theoretical: `passportIndexStats` has a week-long TTL
 * and ran 14 times in two hours on 21 December, 79,897 rows a run. The tag cache
 * shows one revalidation in that window, so the runs were cold entries being
 * recomputed by concurrent traffic, not purges.
 *
 * This wrapper adds one thing to `unstable_cache`: a loader call for a key that
 * is already running returns the running promise instead of starting a second
 * one. Keys, tags, revalidate and the catch inside each loader are untouched,
 * so a hit is still a hit and a purge still purges. It is not a cache: the slot
 * is freed as soon as the loader settles, whichever way it settles, so a failed
 * load is retried by the next caller rather than remembered.
 */

import { unstable_cache } from "next/cache";

import type { CacheEntryOptions } from "./keys";

type AsyncLoader<Args extends unknown[], Result> = (
  ...args: Args
) => Promise<Result>;

/**
 * Loaders running right now, by cache key. Bounded by concurrency: an entry is
 * removed as soon as its promise settles.
 */
const inFlight = new Map<string, Promise<unknown>>();

/**
 * The in-flight key. `keyParts` alone is not enough: two entries share key parts
 * and differ only by the argument `unstable_cache` appends to its own key
 * (`getActiveCountryNames` is keyed without its locale, for example), so the
 * arguments have to be part of the flight key too.
 */
function flightKey(
  keyParts: readonly string[],
  args: readonly unknown[]
): string {
  return JSON.stringify([keyParts, args]);
}

/** Run `load` once for `key` while a call for that key is in flight. */
function singleFlight<Result>(
  key: string,
  load: () => Promise<Result>
): Promise<Result> {
  const running = inFlight.get(key);
  if (running !== undefined) {
    return running as Promise<Result>;
  }

  const promise = load();
  inFlight.set(key, promise);

  const settle = () => {
    if (inFlight.get(key) === promise) {
      inFlight.delete(key);
    }
  };
  promise.then(settle, settle);

  return promise;
}

/**
 * `unstable_cache(fn, keyParts, options)`, with concurrent misses for the same
 * entry sharing one run of `fn`.
 *
 * Call it exactly where `unstable_cache` was called:
 * `cached(fn, ...cacheEntry.<name>(args))`.
 */
export function cached<Args extends unknown[], Result>(
  load: AsyncLoader<Args, Result>,
  keyParts: string[],
  options: CacheEntryOptions
): AsyncLoader<Args, Result> {
  return unstable_cache(
    (...args: Args): Promise<Result> =>
      singleFlight(flightKey(keyParts, args), () => load(...args)),
    keyParts,
    options
  );
}
