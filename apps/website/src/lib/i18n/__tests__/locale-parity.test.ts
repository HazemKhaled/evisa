import fs from "fs";
import path from "path";

import { languages } from "@/app/i18n/settings";

/**
 * The guard for the whole i18n sweep: every namespace must carry the same keys
 * in every shipped locale. A key added to one file and forgotten in the others
 * fails here, which is how the error screens, the consent banner and the
 * catalog badges ended up shipping English on translated pages.
 *
 * Plural variants are compared by their base key, because which CLDR
 * categories a locale needs is the locale's business: Arabic has a dual form,
 * Russian has few/many, English only needs one/other.
 */

// Resolve from this file, not from the working directory: the root `test:ci`
// runs every project from the repo root, while a single app run starts in
// apps/website, and a cwd-relative path silently points at the wrong tree.
const appRoot = path.resolve(__dirname, "../../../..");
const localesDir = path.resolve(appRoot, "public/locales");

type Catalogue = Record<string, unknown>;

function read(locale: string, namespace: string): Catalogue {
  const file = path.join(localesDir, locale, namespace);
  return JSON.parse(fs.readFileSync(file, "utf8")) as Catalogue;
}

function flatten(node: unknown, prefix = ""): string[] {
  if (node === null || typeof node !== "object" || Array.isArray(node)) {
    return prefix ? [prefix] : [];
  }
  return Object.entries(node as Catalogue).flatMap(([key, value]) =>
    flatten(value, prefix ? `${prefix}.${key}` : key)
  );
}

function baseKey(key: string): string {
  return key.replace(/_(zero|one|two|few|many|other)$/, "");
}

function keySet(locale: string, namespace: string): Set<string> {
  return new Set(flatten(read(locale, namespace)).map(baseKey));
}

const namespaces = fs
  .readdirSync(path.join(localesDir, "en"))
  .filter(file => file.endsWith(".json"));

describe("locale file parity", () => {
  it("ships the same namespaces for every locale", () => {
    for (const locale of languages) {
      const files = fs
        .readdirSync(path.join(localesDir, locale))
        .filter(file => file.endsWith(".json"))
        .sort();

      expect({ locale, files }).toEqual({
        locale,
        files: [...namespaces].sort(),
      });
    }
  });

  it.each(namespaces)("%s has the same keys in every locale", namespace => {
    const reference = keySet("en", namespace);
    const drift: string[] = [];

    for (const locale of languages) {
      if (locale === "en") continue;
      const keys = keySet(locale, namespace);
      const missing = [...reference].filter(key => !keys.has(key));
      const extra = [...keys].filter(key => !reference.has(key));

      if (missing.length > 0) {
        drift.push(`${locale} missing: ${missing.sort().join(", ")}`);
      }
      if (extra.length > 0) {
        drift.push(`${locale} extra: ${extra.sort().join(", ")}`);
      }
    }

    expect(drift).toEqual([]);
  });
});
