/**
 * The zero-amount guard for visa_types.
 *
 * `duration`, `processing_time` and `fee` are nullable, and null is the only honest
 * way to say "we do not know". A zero is a number, and a zero fee is read by the site
 * as "free" the moment the row also carries a source and the free flag, which is
 * exactly how a placeholder becomes a claim.
 *
 * So no migration may write fee = 0 unless the same statement marks the row as free.
 * This module reads the migration chain and reports every statement that breaks that
 * rule; the test next to it fails on the report. It is deliberately a read of the SQL
 * rather than a query against a database, so it catches the mistake at review time,
 * before anything is applied.
 */

const fs = require("node:fs");
const path = require("node:path");

const MIGRATION_FILE = /^\d{4}[a-z]?_.*\.sql$/;

/** Drop -- line comments and block comments so they cannot trip the patterns. */
function stripComments(sql) {
  return sql
    .replace(/\/\*[\s\S]*?\*\//g, " ")
    .replace(/--[^\n]*/g, " ");
}

function statementsOf(sql) {
  return stripComments(sql)
    .split(";")
    .map(statement => statement.replace(/\s+/g, " ").trim())
    .filter(Boolean);
}

function migrationFiles(migrationsDir) {
  return fs
    .readdirSync(migrationsDir)
    .filter(name => MIGRATION_FILE.test(name))
    .sort();
}

/** Column list of an INSERT INTO visa_types (...) statement, lowercased. */
function parseColumns(statement) {
  const match = /INSERT\s+INTO\s+visa_types\s*\(([^)]*)\)/i.exec(statement);
  if (!match) return null;
  return match[1]
    .split(",")
    .map(column => column.trim().replace(/[`"[\]]/g, "").toLowerCase());
}

/** One value per column, or null when the statement is not a plain VALUES insert. */
function parseValues(statement, columnCount) {
  const match = /VALUES\s*\(([\s\S]*?)\)\s*(?:ON\s+CONFLICT|$)/i.exec(statement);
  if (!match) return null;
  const values = [];
  let current = "";
  let depth = 0;
  let quote = null;
  for (const char of match[1]) {
    if (quote) {
      current += char;
      if (char === quote) quote = null;
      continue;
    }
    if (char === "'" || char === '"') {
      quote = char;
      current += char;
      continue;
    }
    if (char === "(") depth += 1;
    if (char === ")") depth -= 1;
    if (char === "," && depth === 0) {
      values.push(current.trim());
      current = "";
      continue;
    }
    current += char;
  }
  if (current.trim().length > 0) values.push(current.trim());
  if (values.length !== columnCount) return null;
  return values;
}

function isNumericZero(value) {
  return /^0(?:\.0+)?$/.test(value.replace(/[()]/g, "").trim());
}

function isTruthyFlag(value) {
  const cleaned = value.replace(/[()]/g, "").trim().toLowerCase();
  return cleaned === "1" || cleaned === "true";
}

/** The part of an UPDATE between SET and WHERE, where assignments live. */
function setClause(statement) {
  const match = /\bSET\b([\s\S]*?)(?:\bWHERE\b|$)/i.exec(statement);
  return match ? match[1] : "";
}

function whereClause(statement) {
  const match = /\bWHERE\b([\s\S]*)$/i.exec(statement);
  return match ? match[1] : "";
}

/**
 * Every statement that writes a zero fee without saying the row is free.
 * Returns { file, statement, reason }.
 */
function findZeroFeeWrites(migrationsDir) {
  const problems = [];

  for (const file of migrationFiles(migrationsDir)) {
    const sql = fs.readFileSync(path.join(migrationsDir, file), "utf8");
    for (const statement of statementsOf(sql)) {
      if (/INSERT\s+INTO\s+visa_types\s*\(/i.test(statement)) {
        const columns = parseColumns(statement);
        const values = columns ? parseValues(statement, columns.length) : null;
        if (!columns || !values) continue;
        const feeIndex = columns.indexOf("fee");
        if (feeIndex === -1 || !isNumericZero(values[feeIndex])) continue;
        const freeIndex = columns.indexOf("is_free");
        const isFree = freeIndex === -1 ? false : isTruthyFlag(values[freeIndex]);
        if (!isFree) {
          problems.push({
            file,
            statement: statement.slice(0, 160),
            reason: "inserts a visa type with fee = 0 and no is_free flag",
          });
        }
      }

      if (/UPDATE\s+visa_types\b/i.test(statement)) {
        const assignments = setClause(statement);
        if (!/\bfee\s*=\s*0(?:\.0+)?\b/i.test(assignments)) continue;
        if (/\bis_free\s*=\s*(1|true)\b/i.test(assignments)) continue;
        problems.push({
          file,
          statement: statement.slice(0, 160),
          reason: "sets fee = 0 on a visa type without marking it free",
        });
      }
    }
  }

  return problems;
}

/**
 * The migration that turns placeholder zero fees into nulls. Its guard is the whole
 * point: a zero fee with no free flag and no source is a placeholder, not a price.
 */
function findZeroFeeCleanup(migrationsDir) {
  for (const file of migrationFiles(migrationsDir)) {
    const sql = fs.readFileSync(path.join(migrationsDir, file), "utf8");
    for (const statement of statementsOf(sql)) {
      if (!/UPDATE\s+visa_types\b/i.test(statement)) continue;
      if (!/\bfee\s*=\s*NULL\b/i.test(setClause(statement))) continue;
      const guard = whereClause(statement);
      if (/\bfee\s*=\s*0(?:\.0+)?\b/i.test(guard) && /\bis_free\s*=\s*0\b/i.test(guard)) {
        return { file, statement };
      }
    }
  }
  return null;
}

module.exports = {
  findZeroFeeWrites,
  findZeroFeeCleanup,
  parseColumns,
  parseValues,
  stripComments,
};
