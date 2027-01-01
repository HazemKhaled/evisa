/**
 * Typed entry point for the editorial rules.
 *
 * The evaluator itself is plain ESM (check.mjs) so that scripts/content-audit.mjs
 * can import it with no build step. This file is the boundary the app imports,
 * so the admin worker and the audit tool run the same code.
 */

export interface ContentViolation {
  id: string;
  severity: "block" | "warn";
  weight: number;
  message: string;
  count: number;
  rate?: number;
  examples: string[];
  source: string;
}

export interface CheckResult {
  ok: boolean;
  score: number;
  words: number;
  violations: ContentViolation[];
  stats: { hasFaq: boolean; hasSources: boolean; headings: number };
}

export interface ContentInput {
  locale?: string;
  title?: string;
  description?: string;
  content?: string;
  metaKeywords?: string;
}

// The evaluator is ESM so scripts/content-audit.mjs can run it without a build.
import { checkContent as evaluate, countWords as count } from "./check.mjs";

export const checkContent = evaluate as (input: ContentInput) => CheckResult;
export const countWords = count as (text: string) => number;
