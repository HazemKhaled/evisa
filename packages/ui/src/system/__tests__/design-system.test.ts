import fs from "node:fs";
import path from "node:path";

/**
 * The design system only holds if the next agent cannot quietly step around it.
 * These are the four ways a UI drifts: a hex instead of a role, a size off the
 * scale, a third typeface, a shadow or radius nobody agreed to.
 *
 * Scanned rather than rendered: milliseconds, no build, and it fails on the
 * file that introduces the problem.
 */
// This file sits at packages/ui/src/system/__tests__, so the repo root is
// five levels up: __tests__ -> system -> src -> ui -> packages -> repo.
const ROOT = path.resolve(__dirname, "../../../../..");
const DIRS = [
  path.join(ROOT, "packages/ui/src/system"),
  path.join(ROOT, "apps/website/src/components/system"),
];

const CHECKS: { name: string; pattern: RegExp; why: string }[] = [
  {
    name: "raw colour",
    pattern: /#[0-9a-fA-F]{3,8}\b/,
    why: "use a token (text-ink, bg-surface, border-line, bg-action) — values live in tokens.css",
  },
  {
    name: "arbitrary colour utility",
    pattern: /(bg|text|border|ring|fill|stroke)-\[[^\]]*\]/,
    why: "an arbitrary colour is a hex with extra steps",
  },
  {
    name: "font size off the scale",
    pattern: /text-\[\d+(\.\d+)?(px|rem)\]/,
    why: "use the role (text-micro/small/body/lead/h4/h3/h2/h1/display)",
  },
  {
    name: "third typeface",
    pattern: /font-family|fontFamily/,
    why: "two faces only: Cairo and Geist Mono (the .tnum utility)",
  },
  {
    name: "shadow outside the set",
    pattern: /shadow-\[(?!.*var\(--elev)/,
    why: "two elevations: shadow-elev-1 and shadow-elev-2",
  },
  {
    name: "radius outside the set",
    pattern: /rounded-\[(?!.*var\(--radius)/,
    why: "three radii: rounded-control, rounded-panel, rounded-token",
  },
];

function files(dir: string): string[] {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      return entry.name === "__tests__" ? [] : files(full);
    }
    return /\.(tsx?|jsx?)$/.test(entry.name) ? [full] : [];
  });
}

describe("design system", () => {
  const scanned = DIRS.flatMap(files);

  it("finds the components it is meant to guard", () => {
    expect(scanned.length).toBeGreaterThanOrEqual(9);
  });

  for (const check of CHECKS) {
    it(`has no ${check.name}`, () => {
      const offenders = scanned.flatMap(file => {
        const lines = fs.readFileSync(file, "utf8").split("\n");
        return lines
          .map((line, index) => ({ line, index }))
          .filter(({ line }) => check.pattern.test(line))
          .map(
            ({ line, index }) =>
              `${path.relative(ROOT, file)}:${index + 1}  ${line.trim()}\n    ${check.why}`
          );
      });
      expect(offenders).toEqual([]);
    });
  }
});
