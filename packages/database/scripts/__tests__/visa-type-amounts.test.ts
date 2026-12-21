/**
 * @jest-environment node
 */
/* eslint-disable @typescript-eslint/no-require-imports -- the detector is a CommonJS module so a reviewer can run it without the test runner */
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const { findZeroFeeWrites } = require("../visa-type-amounts.cjs") as {
  findZeroFeeWrites: (dir: string) => {
    file: string;
    statement: string;
    reason: string;
  }[];
};

const MIGRATIONS_DIR = path.join(__dirname, "..", "..", "drizzle");

function withMigration(sql: string, run: (dir: string) => void) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "visa-type-amounts-"));
  fs.writeFileSync(path.join(dir, "0033_fixture.sql"), sql);
  try {
    run(dir);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

describe("visa type amounts", () => {
  it("keeps every migration free of a zero fee that is not a free visa", () => {
    expect(findZeroFeeWrites(MIGRATIONS_DIR)).toEqual([]);
  });


  it("catches an insert that writes a zero fee without the free flag", () => {
    withMigration(
      `INSERT INTO visa_types (destination_code, type, duration, processing_time, fee, currency)
VALUES ('GB', 'tourist', 180, 15, 0, 'GBP');`,
      dir => {
        const problems = findZeroFeeWrites(dir);
        expect(problems).toHaveLength(1);
        expect(problems[0].reason).toMatch(/no is_free flag/);
      }
    );
  });

  it("catches an update that writes a zero fee onto an existing type", () => {
    withMigration(
      `UPDATE visa_types SET duration = 90, fee = 0 WHERE destination_code = 'AE' AND type = 'tourist';`,
      dir => {
        expect(findZeroFeeWrites(dir)).toHaveLength(1);
      }
    );
  });

  it("allows a zero fee when the row is explicitly free", () => {
    withMigration(
      `INSERT INTO visa_types (destination_code, type, duration, processing_time, fee, currency, is_free, source_url)
VALUES ('GB', 'tourist', 180, 15, 0, 'GBP', 1, 'https://www.gov.uk/');`,
      dir => {
        expect(findZeroFeeWrites(dir)).toEqual([]);
      }
    );
  });

  it("does not mistake a guarded zero in a WHERE clause for a write", () => {
    withMigration(
      `UPDATE visa_types SET fee = NULL WHERE fee = 0 AND is_free = 0 AND source_url IS NULL;`,
      dir => {
        expect(findZeroFeeWrites(dir)).toEqual([]);
      }
    );
  });

  it("ignores a zero mentioned in a comment", () => {
    withMigration(
      `-- fee = 0 used to be the placeholder here
UPDATE visa_types SET fee = 30 WHERE destination_code = 'KE' AND type = 'eta';`,
      dir => {
        expect(findZeroFeeWrites(dir)).toEqual([]);
      }
    );
  });
});
