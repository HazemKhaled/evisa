import fs from "fs";
import path from "path";

/**
 * Guards the class of bug that started this sweep: user-visible copy typed
 * straight into a component instead of read from the locale files.
 *
 * The scan is deliberately narrow. It looks at the attributes that render to
 * the user or to a screen reader (aria-label, alt, placeholder, title) and at
 * JSX text nodes with more than one English word. Class names, ids, keys, URLs
 * and single identifiers are ignored.
 */

// Resolve from this file, not from the working directory: the root `test:ci`
// runs every project from the repo root, while a single app run starts in
// apps/website.
const appRoot = path.resolve(__dirname, "../../../..");

const roots = ["src/components", "src/app"].map(dir =>
  path.resolve(appRoot, dir)
);

/**
 * Copy that is intentionally not translated. Keep this list short and say why
 * each entry is here.
 */
const ALLOWED: { file: string; text: string; reason: string }[] = [
  {
    file: "src/app/[locale]/not-found.tsx",
    text: "Not Found",
    reason:
      "metadata title on the route-level 404; the visible copy is localized",
  },
  {
    file: "src/app/robots.ts",
    text: "StartupHub.ai-AgentReadinessBot",
    reason: "crawler token, not copy",
  },
];

const ATTRIBUTE = /\b(aria-label|alt|placeholder|title)="([^"]{3,})"/g;
const JSX_TEXT = />([^<>{}]{3,})</g;

function walk(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      return entry.name === "__tests__" ? [] : walk(full);
    }
    return entry.name.endsWith(".tsx") ? [full] : [];
  });
}

function isCopy(text: string): boolean {
  const value = text.trim();
  if (!/^[A-Za-z]/.test(value)) return false;
  // Two or more words, and at least one word of three letters or more.
  if (!/[A-Za-z]{3,}/.test(value)) return false;
  return /\s/.test(value);
}

function allowed(file: string, text: string): boolean {
  return ALLOWED.some(
    entry =>
      file.endsWith(entry.file) && text.trim().includes(entry.text.trim())
  );
}

describe("no hardcoded user-visible copy", () => {
  const files = roots.flatMap(walk);

  it("finds the component tree", () => {
    expect(files.length).toBeGreaterThan(20);
  });

  it("keeps aria-label, alt, placeholder and title out of the source", () => {
    const offenders: string[] = [];

    for (const file of files) {
      const source = fs.readFileSync(file, "utf8");
      const relative = path.relative(appRoot, file);

      for (const match of source.matchAll(ATTRIBUTE)) {
        const [, attribute, value] = match;
        if (!isCopy(value) || allowed(relative, value)) continue;
        offenders.push(`${relative}: ${attribute}="${value}"`);
      }
    }

    expect(offenders).toEqual([]);
  });

  it("keeps JSX text nodes out of the source", () => {
    const offenders: string[] = [];

    for (const file of files) {
      const source = fs.readFileSync(file, "utf8");
      const relative = path.relative(appRoot, file);

      for (const match of source.matchAll(JSX_TEXT)) {
        const value = match[1].replace(/\s+/g, " ").trim();
        // Skip code that happens to sit between angle brackets.
        if (/[;=()]|^let |^const |^return /.test(value)) continue;
        if (!isCopy(value) || allowed(relative, value)) continue;
        offenders.push(`${relative}: ${value}`);
      }
    }

    expect(offenders).toEqual([]);
  });
});
