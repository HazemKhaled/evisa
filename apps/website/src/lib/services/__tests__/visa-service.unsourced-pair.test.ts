import { getDb } from "@repo/database";

import { checkVisaEligibility } from "../visa-service";

const select = jest.fn();
const mockGetDb = getDb as jest.MockedFunction<typeof getDb>;

beforeAll(() => {
  mockGetDb.mockReturnValue({ select } as unknown as ReturnType<typeof getDb>);
});

/**
 * `checkVisaEligibility` issues three queries: the destination, the passport,
 * then the eligibility rows for the pair. Each one is awaited, so a thenable
 * with the drizzle chain attached is enough to stand in for the builder.
 */
function queueResults(results: unknown[][]) {
  const queue = [...results];
  select.mockImplementation(() => {
    const rows = queue.shift() ?? [];
    const query = Promise.resolve(rows);
    return Object.assign(query, {
      from: jest.fn().mockReturnThis(),
      leftJoin: jest.fn().mockReturnThis(),
      innerJoin: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      limit: jest.fn().mockReturnThis(),
      orderBy: jest.fn().mockReturnThis(),
      groupBy: jest.fn().mockReturnThis(),
    });
  });
}

describe("checkVisaEligibility without a sourced row", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("returns null when the pair has no active eligibility row", async () => {
    queueResults([
      [{ code: "FR", name: "France" }], // destination
      [{ code: "EG", name: "Egypt" }], // passport
      [], // no eligibility row for EG -> FR
    ]);

    await expect(checkVisaEligibility("EG", "FR", "en")).resolves.toBeNull();
  });

  it("still returns the record when the pair is sourced", async () => {
    queueResults([
      [{ code: "FR", name: "France" }],
      [{ code: "EG", name: "Egypt" }],
      [
        {
          eligibilityStatus: "visa_required",
          maxStayDays: 90,
          notes: null,
          visaTypeId: null,
        },
      ],
    ]);

    const result = await checkVisaEligibility("EG", "FR", "en");

    expect(result).not.toBeNull();
    expect(result?.passportCode).toBe("EG");
    expect(result?.destinationCode).toBe("FR");
  });
});
