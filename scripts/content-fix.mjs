#!/usr/bin/env node
/**
 * Repairs a published blog post.
 *
 *   # Prove the repair without touching production (reads the live pages):
 *   node scripts/content-fix.mjs --slug <slug> --out content-fix
 *
 *   # Apply it through the admin MCP (needs a Clerk OAuth access token):
 *   GTV_MCP_TOKEN=... node scripts/content-fix.mjs --slug <slug> --apply
 *
 * The live-read mode patches the *rendered* page, which is a reading view: it
 * proves the repairs land and that the rules then pass, and it is what a human
 * reviews. --apply patches the *stored* markdown fetched over the MCP, so the
 * published copy keeps its links and formatting.
 */

import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

import { checkContent } from "../apps/admin/src/lib/content-rules/check.mjs";
import { fixBlogLocale } from "./lib/blog-locale-fixes.mjs";
import {
  blogSitemaps,
  get,
  parsePage,
  shingleOverlap,
} from "./lib/site-page.mjs";

const BASE = process.env.GTV_BASE_URL ?? "https://gettravelvisa.com";
const MCP_URL =
  process.env.GTV_MCP_URL ?? "https://admin.gettravelvisa.com/api/mcp";

const args = process.argv.slice(2);
const flag = (name, fallback) => {
  const index = args.indexOf(`--${name}`);
  return index === -1 ? fallback : (args[index + 1] ?? fallback);
};
const has = name => args.includes(`--${name}`);

const slug = flag("slug", null);
const outDir = path.resolve(flag("out", "content-fix"));
const apply = has("apply");
const token = process.env.GTV_MCP_TOKEN ?? "";

if (!slug) {
  process.stderr.write("--slug is required\n");
  process.exit(2);
}
if (apply && !token) {
  process.stderr.write(
    "--apply needs GTV_MCP_TOKEN (Clerk OAuth access token for the admin MCP)\n"
  );
  process.exit(2);
}

async function descriptionOverrides() {
  const file = flag("descriptions", null);
  if (!file) return {};
  return JSON.parse(await readFile(file, "utf8"));
}

/**
 * Article-specific replacements a human has approved, as [{ locale, find, replace }].
 * Used for leftovers a generic rule cannot judge, such as a word the translator
 * dropped into the middle of an Arabic sentence.
 */
async function manualPatches() {
  const file = flag("patches", null);
  if (!file) return new Map();
  const patches = JSON.parse(await readFile(file, "utf8"));
  const byLocale = new Map();
  for (const patch of patches) {
    if (!byLocale.has(patch.locale)) byLocale.set(patch.locale, []);
    byLocale.get(patch.locale).push(patch);
  }
  return byLocale;
}

function applyManualPatches(locale, fields, patches) {
  const list = patches.get(locale) ?? [];
  const changes = [];
  const next = { ...fields };
  for (const patch of list) {
    for (const key of ["content", "description", "title"]) {
      if (typeof next[key] === "string" && next[key].includes(patch.find)) {
        next[key] = next[key].split(patch.find).join(patch.replace);
        changes.push(`replaced "${patch.find}" in ${key}`);
      }
    }
  }
  return { fields: next, changes };
}

/** Streamable HTTP JSON-RPC, tolerating an SSE-framed reply. */
async function mcpTool(name, toolArgs) {
  const response = await fetch(MCP_URL, {
    method: "POST",
    headers: {
      authorization: `Bearer ${token}`,
      "content-type": "application/json",
      accept: "application/json, text/event-stream",
    },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: 1,
      method: "tools/call",
      params: { name, arguments: toolArgs },
    }),
  });
  const raw = await response.text();
  if (!response.ok) throw new Error(`${response.status} ${raw.slice(0, 300)}`);
  const payload = raw.trimStart().startsWith("event:")
    ? raw
        .split("\n")
        .filter(line => line.startsWith("data:"))
        .map(line => line.slice(5).trim())
        .join("")
    : raw;
  const body = JSON.parse(payload);
  if (body.error) throw new Error(JSON.stringify(body.error));
  const content = body.result?.content?.[0]?.text;
  const parsed = content ? JSON.parse(content) : body.result;
  // The MCP answers 200 with {ok:false, error} for a refused call; treating that
  // as success is how a write silently never happens.
  if (parsed && parsed.ok === false) {
    throw new Error(`${name} refused: ${parsed.error}`);
  }
  return parsed;
}

async function liveLocales() {
  const groups = await blogSitemaps(BASE);
  const rows = [];
  for (const group of groups) {
    const url = group.urls.find(candidate => candidate.endsWith(`/${slug}`));
    if (!url) continue;
    const page = parsePage(await get(url));
    rows.push({ locale: group.locale, url, ...page });
  }
  return rows;
}

async function storedLocales() {
  const result = await mcpTool("get_blog_post", { slug });
  const payload = result.data ?? result;
  const post = payload.post ?? payload;
  const i18n = payload.i18n ?? post.i18n ?? [];
  if (!Array.isArray(i18n) || i18n.length === 0) {
    throw new Error(
      `get_blog_post returned no i18n rows: ${JSON.stringify(payload).slice(0, 300)}`
    );
  }
  if (!post.id) {
    throw new Error(
      `get_blog_post returned no post id: ${JSON.stringify(payload).slice(0, 200)}`
    );
  }
  return i18n.map(row => ({
    locale: row.locale,
    title: row.title ?? "",
    description: row.description ?? "",
    content: row.content ?? "",
    metaKeywords: row.metaKeywords ?? "",
    postId: post.id,
  }));
}

async function main() {
  const overrides = await descriptionOverrides();
  const patches = await manualPatches();
  const rows =
    apply || has("stored") ? await storedLocales() : await liveLocales();
  const postId = rows[0]?.postId ?? null;

  const english = rows.find(row => row.locale === "en");
  const report = [];
  for (const row of rows) {
    const before = checkContent(row);
    if (
      english &&
      row.locale !== "en" &&
      shingleOverlap(row.content, english.content) >= 0.6
    ) {
      report.push({
        locale: row.locale,
        before: {
          ok: before.ok,
          score: before.score,
          blocking: before.violations
            .filter(v => v.severity === "block")
            .map(v => v.id),
        },
        after: {
          ok: false,
          score: before.score,
          blocking: ["untranslated-locale"],
        },
        changes: [
          "NEEDS TRANSLATION: this locale publishes the English article; not patching it",
        ],
      });
      continue;
    }
    const patched = applyManualPatches(row.locale, row, patches);
    const fixed = fixBlogLocale(patched.fields, {
      descriptionOverride: overrides,
    });
    fixed.changes.push(...patched.changes);
    const after = checkContent(fixed);
    const remaining = after.violations.filter(
      violation => violation.severity === "block"
    );

    report.push({
      locale: row.locale,
      before: {
        ok: before.ok,
        score: before.score,
        blocking: before.violations
          .filter(v => v.severity === "block")
          .map(v => v.id),
      },
      after: {
        ok: after.ok,
        score: after.score,
        blocking: remaining.map(v => v.id),
        needsHumanEdit: remaining.flatMap(v =>
          v.examples.slice(0, 2).map(example => `${v.id}: ${example}`)
        ),
      },
      changes: fixed.changes,
    });

    if (apply) {
      if (remaining.length > 0) {
        report[report.length - 1].applied = false;
        report[report.length - 1].skipped =
          "blocking violations remain; not writing";
        continue;
      }
      await mcpTool("upsert_blog_post_locale", {
        postId: postId ?? row.postId,
        locale: fixed.locale,
        title: fixed.title,
        description: fixed.description,
        content: fixed.content,
        metaKeywords: fixed.metaKeywords,
      });
      report[report.length - 1].applied = true;
    } else {
      await mkdir(path.join(outDir, fixed.locale), { recursive: true });
      await writeFile(
        path.join(outDir, fixed.locale, "fixed.md"),
        `---\ntitle: ${fixed.title}\ndescription: ${fixed.description}\nmetaKeywords: ${fixed.metaKeywords}\n---\n\n${fixed.content}\n`
      );
      await writeFile(
        path.join(outDir, fixed.locale, "before.md"),
        row.content
      );
    }
  }

  if (apply && postId) {
    // The upsert already invalidates that locale's URL. A full purge needs a
    // token that carries revalidate_paths; a Publisher token does not, and that
    // is not a reason to fail a write that already landed.
    try {
      await mcpTool("revalidate_paths", { postId });
    } catch (error) {
      process.stderr.write(`cache purge skipped: ${error.message}\n`);
    }
  }

  await mkdir(outDir, { recursive: true });
  await writeFile(
    path.join(outDir, "report.json"),
    JSON.stringify(
      {
        slug,
        mode: apply ? "apply" : has("stored") ? "stored-dry-run" : "dry-run",
        report,
      },
      null,
      2
    )
  );

  const lines = [
    `# Fix report: ${slug}`,
    "",
    apply
      ? "Mode: **applied through the MCP**"
      : has("stored")
        ? "Mode: **dry run against the stored content fetched over the MCP**"
        : "Mode: **dry run** (live pages patched in memory)",
    "",
  ];
  lines.push(
    "| locale | blocking before | blocking after | score before -> after | changes |"
  );
  lines.push("| --- | --- | --- | --- | --- |");
  for (const entry of report) {
    lines.push(
      `| ${entry.locale} | ${entry.before.blocking.join(", ") || "none"} | ${entry.after.blocking.join(", ") || "none"} | ${entry.before.score} -> ${entry.after.score} | ${entry.changes.join("; ")} |`
    );
  }
  const handEdits = report.filter(entry => entry.after.needsHumanEdit?.length);
  if (handEdits.length > 0) {
    lines.push("", "## Still needs a human edit", "");
    for (const entry of handEdits) {
      lines.push(`**${entry.locale}**`);
      for (const item of entry.after.needsHumanEdit) lines.push(`- ${item}`);
      lines.push("");
    }
  }
  await writeFile(path.join(outDir, "report.md"), `${lines.join("\n")}\n`);
  process.stdout.write(`${lines.join("\n")}\n`);
}

main().catch(error => {
  process.stderr.write(`${error.stack ?? error}\n`);
  process.exitCode = 1;
});
