/**
 * Warnings about content that was written in a form we cannot translate for the
 * author. These never block or alter a write: the MCP server stores what the
 * caller sent and records what it noticed, so the next run of that caller is
 * visible in the audit log instead of being guessed at later.
 */

/**
 * English section headings that an external publisher writes into every locale.
 * Found in the live blog content on the Arabic, German, Spanish, French,
 * Italian, Portuguese and Russian articles, where they read as English headings
 * in the middle of a translated page. The strings appear nowhere in this
 * repository, so they arrive inside the caller's `content` payload.
 */
export const ENGLISH_SECTION_HEADINGS = [
  "Quick Summary",
  "Reader Fit",
  "Planning Checklist",
  "Main Guide",
  "Common Mistakes to Avoid",
  "FAQ",
  "Sources",
] as const;

const NORMALISED_HEADINGS = new Map(
  ENGLISH_SECTION_HEADINGS.map(heading => [heading.toLowerCase(), heading])
);

/**
 * Headings from {@link ENGLISH_SECTION_HEADINGS} that appear as a section title
 * in `content`. A section title is a markdown heading line or a line that is
 * just the heading, optionally with a trailing colon. English content is
 * skipped: the headings are correct there.
 */
export function findEnglishSectionHeadings(
  content: string,
  locale: string
): string[] {
  if (locale === "en" || !content) return [];

  const found = new Set<string>();
  for (const line of content.split(/\r?\n/)) {
    const title = line
      .trim()
      .replace(/^#{1,6}\s*/, "")
      .replace(/:\s*$/, "")
      .trim();
    if (!title) continue;
    const match = NORMALISED_HEADINGS.get(title.toLowerCase());
    if (match) found.add(match);
  }
  return [...found];
}

export interface EnglishSectionHeadingsWarning {
  actor: string;
  tool: string;
  postId: number;
  locale: string;
  headings: string[];
}

/**
 * Records one `mcp_audit` line naming the tool, the post, the locale and the
 * headings found. The write itself is unaffected.
 */
export function logEnglishSectionHeadings(
  warning: EnglishSectionHeadingsWarning
): void {
  console.info(
    JSON.stringify({
      type: "mcp_audit",
      ts: new Date().toISOString(),
      actor: warning.actor,
      tool: warning.tool,
      entity: "blog_post_locale",
      id: warning.postId,
      result: "ok",
      warning: "english_section_headings_in_non_english_locale",
      postId: warning.postId,
      locale: warning.locale,
      headings: warning.headings,
    })
  );
}

/**
 * Editorial-rule findings for one write, as reported back to the caller.
 * Blocking findings stop a publish; the rest travel with the write so the agent
 * that wrote the copy can fix it before the article goes live.
 */
export interface ContentViolationReport {
  locale: string;
  id: string;
  severity: "block" | "warn";
  count: number;
  message: string;
  examples: string[];
}

/**
 * Records one `mcp_audit` line per write that carried findings. Like the heading
 * warning, this never alters the write; publish_blog_post is where a blocking
 * finding refuses the change.
 */
export function logContentViolations(input: {
  actor: string;
  tool: string;
  postId: number | null;
  violations: ContentViolationReport[];
}): void {
  if (input.violations.length === 0) return;
  console.info(
    JSON.stringify({
      type: "mcp_audit",
      ts: new Date().toISOString(),
      actor: input.actor,
      tool: input.tool,
      entity: "blog_post_locale",
      id: input.postId,
      result: "ok",
      warning: "editorial_rules",
      postId: input.postId,
      blocking: input.violations.filter(v => v.severity === "block").length,
      violations: input.violations.map(v => ({
        locale: v.locale,
        rule: v.id,
        severity: v.severity,
        count: v.count,
      })),
    })
  );
}
