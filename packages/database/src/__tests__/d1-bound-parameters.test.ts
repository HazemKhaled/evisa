import { and, eq, inArray, isNull } from "drizzle-orm";
import { QueryBuilder } from "drizzle-orm/sqlite-core";

import {
  chunkForD1,
  D1_MAX_BOUND_PARAMETERS,
  D1_SAFE_IN_CHUNK_SIZE,
  forEachChunk,
  rowsPerD1Statement,
  selectInChunks,
} from "../d1-bound-parameters";
import { countries, countriesI18n } from "../schema/countries";
import { visaEligibility } from "../schema/visa-eligibility";
import { visaTypes } from "../schema/visa-types";

function countryCode(index: number): string {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
  const first = alphabet.charAt(Math.floor(index / 26));
  const second = alphabet.charAt(index % 26);
  return first + second;
}

describe("D1 bound-parameter chunking", () => {
  const qb = new QueryBuilder();

  it("uses a chunk size that leaves room under the D1 cap", () => {
    expect(D1_MAX_BOUND_PARAMETERS).toBe(100);
    expect(D1_SAFE_IN_CHUNK_SIZE).toBeLessThanOrEqual(D1_MAX_BOUND_PARAMETERS);
    expect(D1_SAFE_IN_CHUNK_SIZE).toBe(80);
  });

  it("returns no chunks and does not query when the list is empty", async () => {
    const query = jest.fn(async () => [{ code: "AA" }]);
    await expect(selectInChunks([], query)).resolves.toEqual([]);
    expect(query).not.toHaveBeenCalled();
  });

  it("chunks 200 country codes into statements of at most 100 bound parameters and merges every row", async () => {
    const codes = Array.from({ length: 200 }, (_, index) => countryCode(index));
    const compiledParamCounts: number[] = [];

    const rows = await selectInChunks(codes, async chunk => {
      const compiled = qb
        .select({
          code: countries.code,
          name: countriesI18n.name,
        })
        .from(countries)
        .leftJoin(
          countriesI18n,
          and(
            eq(countries.code, countriesI18n.countryCode),
            eq(countriesI18n.locale, "en")
          )
        )
        .where(and(inArray(countries.code, chunk), isNull(countries.deletedAt)))
        .toSQL();

      compiledParamCounts.push(compiled.params.length);
      expect(compiled.params.length).toBeLessThanOrEqual(
        D1_MAX_BOUND_PARAMETERS
      );
      expect(chunk.length).toBeLessThanOrEqual(D1_SAFE_IN_CHUNK_SIZE);

      return chunk.map(code => ({ code, name: `Name ${code}` }));
    });

    expect(compiledParamCounts).toEqual([81, 81, 41]);
    expect(rows).toHaveLength(200);
    expect(rows.map(row => row.code)).toEqual(codes);
    expect(new Set(rows.map(row => row.code)).size).toBe(200);
  });

  it("keeps visa stat filters inside the cap when 200 destinations are chunked", async () => {
    const codes = Array.from({ length: 200 }, (_, index) => countryCode(index));
    const visaTypeCounts: number[] = [];
    const eligibilityCounts: number[] = [];

    await selectInChunks(codes, async chunk => {
      const visaTypeSql = qb
        .select({ destinationCode: visaTypes.destinationCode })
        .from(visaTypes)
        .where(
          and(
            inArray(visaTypes.destinationCode, chunk),
            eq(visaTypes.isActive, true),
            isNull(visaTypes.deletedAt)
          )
        )
        .toSQL();
      const eligibilitySql = qb
        .select({ destinationCode: visaEligibility.destinationCode })
        .from(visaEligibility)
        .where(
          and(
            inArray(visaEligibility.destinationCode, chunk),
            inArray(visaEligibility.eligibilityStatus, [
              "visa_free",
              "on_arrival",
            ]),
            eq(visaEligibility.isActive, true),
            isNull(visaEligibility.deletedAt)
          )
        )
        .toSQL();

      visaTypeCounts.push(visaTypeSql.params.length);
      eligibilityCounts.push(eligibilitySql.params.length);
      expect(visaTypeSql.params.length).toBeLessThanOrEqual(
        D1_MAX_BOUND_PARAMETERS
      );
      expect(eligibilitySql.params.length).toBeLessThanOrEqual(
        D1_MAX_BOUND_PARAMETERS
      );
      return [];
    });

    // IN list + isActive. Eligibility also binds the two status values.
    expect(visaTypeCounts).toEqual([81, 81, 41]);
    expect(eligibilityCounts).toEqual([83, 83, 43]);
  });

  it("rejects chunk sizes that cannot be a legal D1 statement", () => {
    expect(() => chunkForD1(["AA"], 0)).toThrow(/chunk size/i);
    expect(() => chunkForD1(["AA"], 1.5)).toThrow(/chunk size/i);
    expect(() => chunkForD1(["AA"], D1_MAX_BOUND_PARAMETERS + 1)).toThrow(
      /chunk size/i
    );
    expect(rowsPerD1Statement(6)).toBe(13);
    expect(rowsPerD1Statement(6) * 6).toBeLessThanOrEqual(
      D1_SAFE_IN_CHUNK_SIZE
    );
  });

  it("rejects row widths that cannot fit in one safe statement", () => {
    expect(() => rowsPerD1Statement(0)).toThrow(/positive integer/i);
    expect(() => rowsPerD1Statement(1.5)).toThrow(/positive integer/i);
    expect(() => rowsPerD1Statement(D1_SAFE_IN_CHUNK_SIZE + 1)).toThrow(
      /safe D1 budget/i
    );
  });

  it("runs one task per chunk and skips an empty list", async () => {
    const task = jest.fn(async () => undefined);
    await forEachChunk([], task);
    expect(task).not.toHaveBeenCalled();

    const seen: string[][] = [];
    await forEachChunk(
      ["a", "b", "c", "d"],
      async chunk => {
        seen.push(chunk);
      },
      3
    );
    expect(seen).toEqual([["a", "b", "c"], ["d"]]);
  });
});
