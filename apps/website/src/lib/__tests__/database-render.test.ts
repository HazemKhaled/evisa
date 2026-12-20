/**
 * @jest-environment node
 */
import { unstable_noStore } from "next/cache";

import {
  requireDatabaseBackedRender,
  rethrowIfDatabaseConfigured,
} from "../database-render";

const globalWithDb = globalThis as { DB?: unknown };

describe("database render guards", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    delete globalWithDb.DB;
  });

  afterAll(() => {
    delete globalWithDb.DB;
  });

  describe("requireDatabaseBackedRender", () => {
    it("opts the page out of static rendering when there is no D1 binding", () => {
      requireDatabaseBackedRender();

      expect(unstable_noStore).toHaveBeenCalledTimes(1);
    });

    it("leaves the page prerenderable when the binding exists", () => {
      globalWithDb.DB = {};

      requireDatabaseBackedRender();

      expect(unstable_noStore).not.toHaveBeenCalled();
    });
  });

  describe("rethrowIfDatabaseConfigured", () => {
    it("surfaces the query error when the database is configured", () => {
      globalWithDb.DB = {};
      const error = new Error("catalog query failed");

      expect(() => rethrowIfDatabaseConfigured(error)).toThrow(error);
    });

    it("lets the caller fall back to its empty state without a binding", () => {
      expect(() =>
        rethrowIfDatabaseConfigured(new Error("no D1 binding"))
      ).not.toThrow();
    });
  });
});
